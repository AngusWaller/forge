// ============================================================
// Daily (MICRO) workout selector — the tactical engine.
// Faithful JS port of workout_engine.py.
//
// Pure function over the exercise records + today's inputs (sleep,
// per-muscle fatigue, time, regime, the macro's advisory brief). No I/O
// in the hot path. Time and per-muscle exhaustion are HARD constraints
// and take priority over the macro's emphasis (see the design handoff §5).
// ============================================================

export const MUSCLES = [
  'pecs', 'shoulders', 'triceps', 'lats', 'traps', 'biceps', 'lower_back',
  'glutes', 'hamstrings', 'quads', 'calves', 'tibialis', 'abs',
]

// User preference scale: 0 (avoid) .. 10 (favourite); 5 is neutral (no effect).
export const NEUTRAL_PREFERENCE = 5

// Within-session tuning knobs (mirror Config in workout_engine.py).
// Fit these from logged sessions later — don't guess now.
export const DEFAULT_CONFIG = {
  target_sleep_h: 8.0,
  sleep_floor: 0.5,        // worst-case systemic multiplier
  gamma: 1.6,              // >1 => tired groups fall off fast (convex)
  volume_k: 4.0,           // session stress-budget multiplier per group
  w_emphasis: 1.0,         // weight on macro emphasis (advisory)
  w_fit: 1.4,              // weight on (freshness x unmet volume)
  max_sets: 5,
  // rep/rest REGIME drives set timing only (the macro picks the regime).
  reps_by_regime: { hypertrophy: 10, bridge: 6, strength: 4, peaking: 2 },
  rest_mult_by_regime: { hypertrophy: 0.8, bridge: 1.0, strength: 1.2, peaking: 1.35 },
  sec_per_rep: 3.0,
  neutral_preference: NEUTRAL_PREFERENCE,   // preference value that leaves selection unchanged
}

// round() to n decimals, half-away-from-zero (matches Python round closely
// enough for these display values; selection never depends on it).
function roundTo(x, n) {
  const f = Math.pow(10, n)
  return Math.round(x * f) / f
}

// ---------- timing model (derived, not stored) ----------
function setupS(e) {
  if (e.barbell) return 90
  if (e.machine) return 45
  const n = e.name.toLowerCase()
  if (n.includes('db ') || n.includes('dumbbell') || n.includes('kb ') || n.includes('kettlebell')) return 30
  return 15
}

function workS(e, regime, cfg) {
  if (e.set_type === 'rep') return cfg.reps_by_regime[regime] * cfg.sec_per_rep
  return e.unit_duration || 35
}

function restS(e, regime, cfg) {
  let base = 40 + (e.general_intensity / 100) * 260      // 40s..300s by systemic intensity
  if (e.set_type === 'hold' || e.set_type === 'carry') base *= 0.6
  if (e.set_type === 'mobility') return 15.0
  return base * cfg.rest_mult_by_regime[regime]
}

function setTimeS(e, regime, cfg) {                       // one set, excluding first-time setup
  return workS(e, regime, cfg) + restS(e, regime, cfg)
}

// ---------- per-muscle readiness ----------
function readinessVector(fatigue, sleepH, cfg) {
  // Sleep is the systemic multiplier; fatigue is per-group.
  const sf = Math.max(cfg.sleep_floor, Math.min(1.0, sleepH / cfg.target_sleep_h))
  const readiness = {}
  const tolerance = {}
  for (const m of MUSCLES) {
    const r = Math.pow(1 - (fatigue[m] || 0) / 100.0, cfg.gamma) * sf
    readiness[m] = r
    tolerance[m] = 100.0 * r
  }
  return { readiness, tolerance }
}

function stress(e, m) {
  // heavier lifts cost a group more
  return e.muscles[m] * (0.5 + 0.5 * e.general_intensity / 100.0)
}

// ---------- the micro engine ----------
// exercises : array of engine records (see exercises.json / db.getExerciseLibrary)
// brief     : { emphasis:{name->0..100}, targets:{muscle->volume}, repRegime,
//               timeMin, sleepH, fatigue:{muscle->0..100}, availableEquipment?:Set, cfg? }
export function buildPlan(exercises, {
  emphasis, targets, repRegime, timeMin, sleepH, fatigue,
  availableEquipment = null, mrvCap = null, cfg = DEFAULT_CONFIG,
}) {
  const { readiness, tolerance } = readinessVector(fatigue, sleepH, cfg)

  const equipmentOk = (e) => {
    if (availableEquipment == null) return true
    if (e.barbell && !availableEquipment.has('barbell')) return false
    if (e.machine && !availableEquipment.has('machine')) return false
    return true
  }

  // admissibility: no group is loaded beyond its tolerance today (primary OR stabiliser)
  const admissible = (e) => equipmentOk(e) && MUSCLES.every((m) => stress(e, m) <= tolerance[m])

  const cand = exercises.filter((e) =>
    admissible(e) && e.set_type !== 'mobility' && MUSCLES.some((m) => e.muscles[m] > 0))

  const budget = {}                                       // depletable daily stress budget
  const accrued = {}
  const sets = {}
  for (const m of MUSCLES) { budget[m] = cfg.volume_k * tolerance[m]; accrued[m] = 0.0 }
  for (const e of cand) sets[e.name] = 0
  const planOrder = []
  let timeLeft = timeMin * 60.0

  const marginalValue = (e) => {
    let v = cfg.w_emphasis * (emphasis[e.name] || 0) / 100.0    // macro emphasis (advisory)
    let fit = 0.0
    for (const m of MUSCLES) {
      const stim = e.muscles[m] / 100.0
      if (stim <= 0) continue
      const tgt = targets[m] || 1e-9
      const remaining = Math.max(0.0, tgt - accrued[m]) / tgt   // diminishing returns toward target
      fit += stim * remaining * readiness[m]                    // bias toward FRESH, under-trained groups
    }
    // User preference scales the whole value (advisory, like emphasis): a favourite
    // wins value-per-minute and earns more sets; 0 drops it from the pool entirely.
    // Neutral (== cfg.neutral_preference) or absent leaves selection unchanged.
    const pref = e.preference == null ? cfg.neutral_preference : e.preference
    return (v + cfg.w_fit * fit) * (pref / cfg.neutral_preference)
  }

  const marginalTime = (e) => {
    const first = sets[e.name] === 0 ? setupS(e) : 0.0
    return first + setTimeS(e, repRegime, cfg)
  }

  while (timeLeft > 25 && cand.length) {
    let best = null
    let bestDensity = 0.0
    let bestDt = 0.0
    for (const e of cand) {
      if (sets[e.name] >= cfg.max_sets) continue
      const dt = marginalTime(e)
      if (dt > timeLeft) continue
      if (MUSCLES.some((m) => e.muscles[m] > 0 && stress(e, m) > budget[m])) continue
      // Hard MRV cap: never program a set that pushes a muscle past its
      // maximum recoverable volume (in fractional-set / stimulus units).
      if (mrvCap && MUSCLES.some((m) => e.muscles[m] > 0 && accrued[m] + e.muscles[m] / 100 > mrvCap[m])) continue
      const dv = marginalValue(e)
      if (dv <= 0.01) continue
      const density = dv / (dt / 60.0)                          // VALUE PER MINUTE
      if (density > bestDensity) { best = e; bestDensity = density; bestDt = dt }
    }
    if (best === null) break
    const nm = best.name
    sets[nm] += 1
    timeLeft -= bestDt
    for (const m of MUSCLES) {
      if (best.muscles[m] > 0) { accrued[m] += best.muscles[m] / 100.0; budget[m] -= stress(best, m) }
    }
    if (!planOrder.includes(nm)) planOrder.push(nm)
  }

  const byName = {}
  for (const e of cand) byName[e.name] = e
  const plan = []
  for (const nm of planOrder) {
    const e = byName[nm]
    const s = sets[nm]
    const t = setupS(e) + s * setTimeS(e, repRegime, cfg)
    const topMuscles = MUSCLES
      .filter((m) => e.muscles[m] >= 40)
      .map((m) => [m, e.muscles[m]])
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
    plan.push({
      exercise: nm, sets: s, set_type: e.set_type,
      est_min: roundTo(t / 60, 1), top_muscles: topMuscles,
    })
  }

  const usedMin = roundTo((timeMin * 60 - timeLeft) / 60, 1)
  const readinessOut = {}
  const accruedOut = {}
  for (const m of MUSCLES) { readinessOut[m] = roundTo(readiness[m], 2); accruedOut[m] = roundTo(accrued[m], 1) }
  return {
    plan, used_min: usedMin, budget_min: timeMin,
    readiness: readinessOut, accrued: accruedOut,   // <-- basis for macro feedback
  }
}
