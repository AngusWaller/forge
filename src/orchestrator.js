// ============================================================
// Macro → Micro orchestration — closes the loop.
//
// The macro (program.js) hands the micro (engine.js) today's brief:
//   • phase  -> rep/rest REGIME            (intensity character)
//   • load   -> session volume budget       (how much work today; deloads shrink it)
//   • plan weights -> per-muscle targets     (the user's emphasis)
// The micro then selects the actual exercises under today's readiness.
//
// So the program graph (macro load curve) and the daily session are now driven
// by one coherent plan.
// ============================================================
import { DEFAULT_CONFIG, MUSCLES } from './engine'
import { buildMicroSession, buildConditioning } from './micro'
import { orderSession } from './ordering'
import { formulaHandoff } from './macroAdapter'
import { splitForDay } from './split'
import { defaultWeight } from './rpe'

// 5-group readiness check-in -> 13-muscle fatigue the engine expects.
const GROUP_MUSCLES = [
  ['pecs', 'shoulders', 'triceps'],   // g0  Pecs / Shoulders / Triceps
  ['lats', 'traps', 'biceps'],        // g1  Lats / Traps / Biceps
  ['lower_back'],                     // g2  Lower Back
  ['glutes', 'hamstrings'],           // g3  Glutes / Hamstrings
  ['quads'],                          // g4  Quads
]
const clamp01 = (x) => Math.max(0, Math.min(1, x))

// muscles[g] is 0..4 on the readiness scale (4 = freshest). fatigue = inverse.
// The 5 check-in groups cover 10 of the 13 engine muscles directly; the other 3
// inherit their nearest rated region (so leg fatigue propagates to the lower leg
// instead of being washed out by an upper-body average): calves + tibialis follow
// the quads/legs rating, abs follows lower back. mood + recovery flow through to
// the systemic readiness layer (energy systems + expressible strength).
export function checkinToReadiness({ ciTime, ciSleep, ciMood, ciRecovery, muscles }) {
  const fatigue = {}
  GROUP_MUSCLES.forEach((slugs, g) => {
    const val = muscles && muscles[g] != null ? muscles[g] : 2
    const f = ((4 - val) / 4) * 100
    slugs.forEach((s) => { fatigue[s] = f })
  })
  fatigue.calves = fatigue.quads          // lower leg tracks the legs (quads group)
  fatigue.tibialis = fatigue.quads
  fatigue.abs = fatigue.lower_back        // trunk tracks lower back
  return {
    timeMin: ciTime != null ? ciTime : 90,
    sleepH: ciSleep != null ? ciSleep : 7,
    mood: ciMood != null ? ciMood : 2,        // 0..4, default Average
    recovery: ciRecovery != null ? ciRecovery : 2,
    fatigue,
  }
}

// Systemic readiness (0..1) from the whole-body signals — sleep, self-rated
// recovery, and mood-to-train. Recovery dominates, then sleep, then mood. This is
// the cardiovascular/CNS "how fresh am I overall" scalar that gates conditioning
// (per energy system) and nudges expressible strength.
export function systemicReadiness(readiness) {
  const sleepH = readiness && readiness.sleepH != null ? readiness.sleepH : 7
  const mood = readiness && readiness.mood != null ? readiness.mood : 2
  const rec = readiness && readiness.recovery != null ? readiness.recovery : 2
  const sleepN = clamp01((sleepH - 5) / 4)   // 5h → 0, 9h → 1
  return clamp01(0.45 * (rec / 4) + 0.35 * sleepN + 0.2 * (mood / 4))
}

// Per-energy-system readiness (0..1). Each system blends the systemic scalar with
// the freshness of the muscles it actually taxes: anaerobic conditioning is
// leg/power heavy so it leans on lower-body freshness; aerobic + NEAT are mostly
// systemic. Freshness = 1 − fatigue, so it shares the smarter per-muscle
// inheritance above (a leg-trashed day suppresses anaerobic, not aerobic/NEAT).
export function energySystemReadiness(readiness) {
  const fatigue = (readiness && readiness.fatigue) || {}
  const fresh = (m) => 1 - (fatigue[m] || 0) / 100
  const sys = systemicReadiness(readiness)
  const leg = (fresh('glutes') + fresh('hamstrings') + fresh('quads')) / 3
  const full = MUSCLES.reduce((a, m) => a + fresh(m), 0) / MUSCLES.length
  return {
    anaerobic: clamp01(0.55 * sys + 0.45 * leg),
    aerobic: clamp01(0.8 * sys + 0.2 * full),
    neat: clamp01(0.9 * sys + 0.1 * full),
  }
}

// Display + engine helper: the readiness card's two sections, straight from the
// raw check-in (single source of truth). Muscle groups show your self-rating
// (1 − fatigue); energy systems show the derived per-system readiness. Used by the
// session screen; the same energy values gate the conditioning engine.
export function readinessBreakdown(checkin) {
  const r = checkinToReadiness(checkin)
  const groups = GROUP_MUSCLES.map((slugs, g) => ({ g, score: 1 - (r.fatigue[slugs[0]] || 0) / 100 }))
  return { groups, energy: energySystemReadiness(r), systemic: systemicReadiness(r) }
}

// ── Muscle-exhaustion trend (home dashboard) ────────────────────────────────
// A per-muscle fatigue trace built from logged history: each set deposits load to
// the muscles it works (involvement × effort), and fatigue decays exponentially
// with rest. Aggregated across muscles → a whole-body exhaustion % per day, so the
// home screen can chart the rise-and-recover rhythm over the last ~2 weeks. Pure:
// `nowTs` + the set history are passed in (no Date.now here).
const MS_DAY = 86400000
export const EXHAUSTION_CFG = {
  days: 14,         // points returned (window ending today)
  warmupDays: 12,   // extra lookback before the window so the trace is pre-seeded
  tauDays: 2.8,     // fatigue decay time-constant (≈ halves every ~1.9 days)
  kF: 3.2,          // saturation: per-muscle exhaustion% = 100·(1 − e^(−F/kF))
  effLo: 0.6, effHi: 1.0,  // RPE→effort weight on each set's deposit
  aggTopN: 5,       // overall % = mean of the N most-exhausted muscles (a body-wide
                    // mean dilutes — a hard leg day should read "worked", not ~18%)
}
export function buildExhaustionTrend(library, setHistory, { days, nowTs, cfg } = {}) {
  const C = { ...EXHAUSTION_CFG, ...(cfg || {}) }
  const D = days || C.days
  const now = nowTs || 0
  const span = D + C.warmupDays
  const byName = {}
  ;(library || []).forEach((e) => { byName[e.name] = e })
  // bucket each logged set by age in days (0 = today); deposit per-muscle load.
  // `samples` counts sets that actually landed muscle load inside the window — the
  // "do we have enough to chart?" signal (0 ⇒ the home card shows an empty state).
  const deposits = Array.from({ length: span }, () => ({}))
  let samples = 0
  ;(setHistory || []).forEach((s) => {
    const age = Math.floor((now - s.performed_at) / MS_DAY)
    if (age < 0 || age >= span) return
    const rec = byName[s.name]
    if (!rec || !rec.muscles) return
    const eff = Math.max(C.effLo, Math.min(C.effHi, C.effLo + ((s.rpe != null ? s.rpe : 7) - 6) * 0.08))
    const bucket = deposits[age]
    let landed = false
    MUSCLES.forEach((m) => { const inv = (rec.muscles[m] || 0) / 100; if (inv > 0) { bucket[m] = (bucket[m] || 0) + inv * eff; landed = true } })
    if (landed) samples += 1
  })
  // simulate oldest → today, decaying each day; emit the last D days
  const decay = Math.exp(-1 / C.tauDays)
  const F = {}; MUSCLES.forEach((m) => { F[m] = 0 })
  const series = []
  for (let age = span - 1; age >= 0; age--) {
    MUSCLES.forEach((m) => { F[m] = F[m] * decay + (deposits[age][m] || 0) })
    if (age < D) {
      const byMuscle = {}; const vals = []
      MUSCLES.forEach((m) => { const e = 100 * (1 - Math.exp(-F[m] / C.kF)); byMuscle[m] = e; vals.push(e) })
      // overall = mean of the top-N most-exhausted muscles (your most-worked regions)
      const topN = vals.sort((a, b) => b - a).slice(0, C.aggTopN)
      const overall = topN.reduce((a, b) => a + b, 0) / topN.length
      series.push({ ts: now - age * MS_DAY, exhaustion: overall, byMuscle })
    }
  }
  const current = series.length ? series[series.length - 1].exhaustion : 0
  const peak = series.reduce((a, p) => Math.max(a, p.exhaustion), 0)
  return { series, current, peak, days: D, samples }
}

// Turn the macro's PER-MUSCLE weekly volume (V_m = MEV→MRV_eff by the template L,
// already scaled by the user's plan-weight multiplier in the adapter — decision D1)
// into per-muscle PER-SESSION set targets + a hard recoverable cap. `accrued` in the
// engine is in fractional-set units, so these are directly comparable. `planWeights`
// is no longer used for distribution (folded into landmarks); kept for call-site compat.
// With a split, weekly volume lands on the days that actually train each muscle:
// target = weeklyTarget / (days/week that train m), and off-split muscles get a 0
// target today (generous ceiling so an in-split compound grazing them isn't rejected).
// Without a split (or full-body, where every muscle is in scope every day and freq=spw)
// this is exactly the old even ÷spw landing — backward compatible.
export function sessionVolume(macro, split) {
  const targets = {}
  const mrvCap = {}
  const spw = macro.sessionsPerWeek || 4
  const pm = macro.perMuscle || {}
  const freq = split && split.frequency
  const inScope = split && split.muscles
  MUSCLES.forEach((m) => {
    const w = pm[m] || { weeklyTarget: 0, mrvCap: 0.01 }
    if (inScope && !inScope.has(m)) {
      targets[m] = 0
      mrvCap[m] = Math.max(0.01, w.mrvCap)
    } else {
      const f = freq && freq[m] ? freq[m] : spw
      targets[m] = w.weeklyTarget / f
      mrvCap[m] = Math.max(0.01, w.mrvCap / f)
    }
  })
  return { targets, mrvCap }
}

// Readiness perturbs the EXPRESSIBLE 1RM at runtime — not the prescription. The
// planned relative intensity (%1RM) and effort (RIR) stand; what floats day to
// day is the achievable bar weight = relInt × (expressible 1RM × readiness).
//
// The recovery signal is split to avoid double-counting (see fatigue-model rework §2):
// the SLOW weekly trend feeds the macro's trace decay via `recovery_q` (it already moves
// `usable`/E in the projection), so here we consume only the FAST DAILY RESIDUAL — today's
// sleep relative to the week's baseline (`sleepBaseline`), not the absolute level. With no
// baseline supplied it defaults to neutral (7h) ⇒ identical to the pre-rework behavior; when
// weekly `recovery_q` becomes log-derived, pass the week's typical sleep so neither layer
// counts the trend twice. Per-muscle soreness stays here (it is itself a daily signal).
export function readinessFactor(readiness) {
  const fat = readiness && readiness.fatigue ? Object.values(readiness.fatigue) : []
  const avgFat = fat.length ? fat.reduce((a, b) => a + b, 0) / fat.length : 35
  const sleepH = readiness && readiness.sleepH != null ? readiness.sleepH : 7
  const sleepBaseline = readiness && readiness.sleepBaseline != null ? readiness.sleepBaseline : 7
  // self-rated recovery + mood gently float the expressible 1RM (neutral at the
  // default 'Average' = 2, so this is backward-compatible with briefs that omit them).
  const mood = readiness && readiness.mood != null ? readiness.mood : 2
  const rec = readiness && readiness.recovery != null ? readiness.recovery : 2
  return Math.max(0.85, Math.min(1.06,
    1 + (sleepH - sleepBaseline) * 0.012 + (40 - avgFat) / 40 * 0.05
    + (rec - 2) / 2 * 0.02 + (mood - 2) / 2 * 0.01))
}

// Per-muscle readiness today (0..1): sleep is the systemic multiplier, per-group
// fatigue is convex (gamma>1 -> tired groups fall off fast). Mirrors the formula
// the legacy engine used; here it scales each muscle's recoverable ceiling.
function perMuscleReadiness(readiness, cfg) {
  const fatigue = (readiness && readiness.fatigue) || {}
  const sleepH = readiness && readiness.sleepH != null ? readiness.sleepH : cfg.target_sleep_h
  const sf = Math.max(cfg.sleep_floor, Math.min(1.0, sleepH / cfg.target_sleep_h))
  const out = {}
  MUSCLES.forEach((m) => { out[m] = Math.pow(1 - (fatigue[m] || 0) / 100, cfg.gamma) * sf })
  return out
}

// THE LOOP: macro brief for `day` + today's readiness -> generated micro session.
//   phase  -> rep regime + intensity/effort kernels (micro shapes stimulus by I/RIR)
//   MEV→MRV volume (this week) × plan weights -> per-muscle set targets
//   MRV × per-muscle readiness -> per-muscle recoverable ceiling (fatigue-aware)
//   recency -> staleness penalty so selection rotates across sessions
//   readiness -> perturbs expressible 1RM -> today's working bar weight
// Conditioning is tapered by phase so a deload/peak (low strength volume → big
// spare time) doesn't get the MOST conditioning fatigue dumped into its taper.
function conditioningPhaseMult(macro) {
  if (macro && macro.deload) return 0.3
  const ph = (macro && macro.phase ? macro.phase : '').toLowerCase()
  if (ph.includes('peak')) return 0.4
  if (ph.includes('strength')) return 0.7
  return 1.0 // bridge / hypertrophy / base
}

// Energy-system plan weights → the systems map buildConditioning consumes (weight 0
// or absent ⇒ disabled). Today's per-system readiness (0..1) rides along so the
// engine can scale each system's fatigue cap by how fresh that system is.
function energyToSystems(energyWeights, energyReadiness = {}) {
  const out = {}
  ;['anaerobic', 'aerobic', 'neat'].forEach((s) => {
    const w = energyWeights && energyWeights[s] != null ? energyWeights[s] : 0
    out[s] = { enabled: w > 0, weight: w, readiness: energyReadiness[s] }
  })
  return out
}

export function generateDaily(library, { day, planWeights, readiness, recency = {}, micro = {}, energyWeights = {}, formula, weekdays, cfg = DEFAULT_CONFIG }) {
  // PRESCRIPTION (volume L + derived intensity/effort) AND strength STATE (E/ceiling/
  // potential/tissue, from the formula-fed observer) both come from the template engine
  // via the adapter — one forward pass. `formula` is the resolved (DB-tuned + periodized)
  // formula; the legacy sim is no longer on the daily path.
  const macro = formulaHandoff(formula, day, { planWeights, weekdays })
  // the day's split decides which movement patterns the session is built around and
  // which muscles are in scope (docs/micro-selection-coverage-handoff.md).
  const sp = splitForDay(day, weekdays)
  const { targets, mrvCap } = sessionVolume(macro, sp)
  // role-first set-floor scalar (§7): the macro volume fullness L drives working-set
  // volume so the micro inherits periodisation — accumulation (high L) loads compounds
  // heavier, deload/peak (low L) pulls them down. L≈0.5 ⇒ reference floors (×1.05).
  const volScalar = Math.max(0.5, Math.min(1.6, 0.6 + 0.9 * (macro.load != null ? macro.load : 0.5)))
  const emphasis = {}
  library.forEach((e) => { emphasis[e.name] = e.phase[macro.regime] })
  const rvec = perMuscleReadiness(readiness, cfg)
  const ceilings = {}
  MUSCLES.forEach((m) => { ceilings[m] = (mrvCap[m] || 0) * (rvec[m] != null ? rvec[m] : 1) })
  // plan-tunable micro knobs (changeover time between movements; exercise-count
  // soft-cap threshold) override the engine defaults when supplied.
  const microCfg = {}
  if (micro.changeoverMin != null) microCfg.changeover_min = micro.changeoverMin
  if (micro.exerciseSoftCap != null) microCfg.count_free = micro.exerciseSoftCap
  const microCfgArg = Object.keys(microCfg).length ? microCfg : undefined
  const plan = buildMicroSession(library, {
    muscles: MUSCLES, emphasis, targets, ceilings,
    intensity: macro.intensity, rir: macro.rir, regime: macro.regime,
    timeMin: readiness && readiness.timeMin != null ? readiness.timeMin : 90,
    recency,
    // coverage layer: anchor + one-per-pattern skeleton, gated to the day's split
    musclePriority: planWeights,
    requiredPatterns: sp.requiredPatterns,
    splitPatterns: sp.patterns,
    sessionVolumeScalar: volScalar,        // role-first set floors track the macro volume (§7)
  }, microCfgArg)

  // ── ordering layer: arrange the selected resistance movements (knapsack decided
  // WHAT + how many sets; this decides the ORDER — tier precedence, interference
  // separation, regime-weighted priority). See docs/micro-ordering-layer-handoff.md.
  const recByName = {}
  for (const e of library) recByName[e.name] = e
  const ordered = orderSession(
    plan.plan.map((p) => ({ ...p, rec: recByName[p.exercise] })),
    { regime: macro.regime, musclePriority: planWeights }
  )
  plan.plan = ordered.order.map(({ rec, ...p }) => p)
  plan.ordering = ordered.diagnostics
  plan.split = sp.split        // today's split (upper/lower/push/pull/full_body) for the read-out

  // ── conditioning finisher: fill the spare time with enabled energy systems ──
  // per-system readiness (systemic + the muscles each system taxes) scales each
  // system's fatigue cap — a wrecked day shrinks conditioning, a fresh day grows it.
  const energyReadiness = energySystemReadiness(readiness)
  const cond = buildConditioning(library, {
    muscles: MUSCLES, emphasis, ceilings, delivered: plan.delivered, recency,
    intensity: macro.intensity, regime: macro.regime,
    remainingSec: plan.slack_sec, phaseMult: conditioningPhaseMult(macro),
    systems: energyToSystems(energyWeights, energyReadiness),
  }, microCfgArg)
  // tag both phases by kind, then merge into the single plan list the session build consumes
  plan.plan = [
    ...plan.plan.map((p) => ({ ...p, kind: 'resistance', energy_system: 'resistance' })),
    ...cond.items.map((it) => ({ ...it, kind: 'conditioning' })),
  ]
  plan.conditioning = cond
  plan.used_min = Math.round((plan.used_sec + cond.usedSec) / 6) / 10
  plan.slack_min = Math.max(0, Math.round((plan.slack_sec - cond.usedSec) / 6) / 10)

  // ── expected fatigue/exhaustion: how hard today's planned session (resistance +
  // conditioning) taxes each muscle, relative to its readiness-adjusted recoverable
  // ceiling. cond.delivered carries the COMBINED load; ceilings already fold in
  // readiness, so exhaustion = "fraction of today's available capacity consumed".
  const muscleLoad = {}
  MUSCLES.forEach((m) => {
    const ceiling = ceilings[m] || 0
    const delivered = (cond.delivered && cond.delivered[m]) || 0
    muscleLoad[m] = { delivered, ceiling, exhaustion: ceiling > 0 ? delivered / ceiling : 0 }
  })
  // roll up to the 5 check-in display groups (Σdelivered/Σceiling); `max` is the
  // single most-taxed muscle in the group so an overload doesn't average away.
  const groupLoad = GROUP_MUSCLES.map((slugs, g) => {
    let sd = 0, sc = 0, mx = 0
    slugs.forEach((m) => { const L = muscleLoad[m]; if (L) { sd += L.delivered; sc += L.ceiling; if (L.exhaustion > mx) mx = L.exhaustion } })
    return { g, exhaustion: sc > 0 ? sd / sc : 0, max: mx }
  })
  // per-energy-system load = fatigue used ÷ its (readiness-scaled) cap.
  const energyLoad = {}
  ;['anaerobic', 'aerobic', 'neat'].forEach((s) => {
    const u = cond.systemsUsed && cond.systemsUsed[s]
    energyLoad[s] = u && u.cap > 0 && isFinite(u.cap) ? clamp01(u.fatigueUsed / u.cap) : 0
  })

  const rf = readinessFactor(readiness)
  const expressed = macro.strength * rf                         // today's expressible 1RM
  const expressedPct = Math.max(0, Math.min(100, (expressed / (macro.ceiling || 1)) * 100))
  const barWeight = macro.intensity * expressed                  // working load = %1RM × expressible
  return { macro, plan, readinessFactor: rf, expressed, expressedPct, barWeight, energyReadiness, muscleLoad, groupLoad, energyLoad }
}

// ─── Turn a generated micro plan into a loggable session (buildSession shape) ───

const REPS_RANGE = { hypertrophy: '8–12', bridge: '5–7', strength: '3–5', peaking: '1–3' }

function sectionFor(muscles) {
  const LEGS = ['quads', 'hamstrings', 'glutes', 'calves', 'tibialis']
  const CORE = ['abs', 'lower_back', 'tibialis']
  let top = null, topV = -1
  MUSCLES.forEach((m) => { if ((muscles[m] || 0) > topV) { topV = muscles[m] || 0; top = m } })
  if (LEGS.includes(top)) return 'Legs'
  if (CORE.includes(top)) return 'Core'
  return 'Arms'
}

// Per-exercise working weight. When a calibration exists, resolve the macro's
// per-day intensity against THIS exercise's estimated 1RM (× today's readiness),
// plate-rounded — so prescribed weights are real kilograms. Uncalibrated lifts
// (and bodyweight/holds, e1rm 0) fall back to the static equipment default.
function calibratedStartW(rec, cal, macro, rf, step) {
  if (!cal || !(cal.e1rm > 0) || !macro) return defaultWeight(rec)
  const intensity = macro.intensity != null ? macro.intensity : 1
  const raw = cal.e1rm * intensity * (rf || 1)
  return Math.round(raw / step) * step
}

const COND_LABEL = { anaerobic: 'Anaerobic', aerobic: 'Aerobic', neat: 'NEAT' }

// Build a session (matching data.js buildSession output) from a generated plan.
// opts threads calibration + the macro signal in so weights resolve per-exercise.
// Branches on set_type: `rep` → weight×reps; `carry`/`hold` → duration sets;
// `cardio` → a single timed block. Each exercise carries kind/energySystem/setType
// so the UI can section it (Resistance vs Conditioning) and render it correctly.
export function buildSessionFromPlan(plan, library, regime, cfg = DEFAULT_CONFIG, opts = {}) {
  const { calibrations = {}, macro = null, readinessFactor = 1, plateStep = 2.5 } = opts
  const byName = {}
  library.forEach((e) => { byName[e.name] = e })
  const reps = (cfg.reps_by_regime && cfg.reps_by_regime[regime]) || 6
  // Default each prescribed set's RPE to today's effort target (RPE = 10 − RIR),
  // so the logger pre-fills with the macro's intended proximity-to-failure.
  const setRpe = macro && macro.rir != null
    ? Math.max(5, Math.min(10, Math.round((10 - macro.rir) * 2) / 2))
    : 8
  const exercises = (plan.plan || []).map((p) => {
    const rec = byName[p.exercise] || { name: p.exercise, muscles: {}, set_type: 'rep', general_intensity: 50 }
    const kind = p.kind || 'resistance'
    const esys = p.energy_system || rec.energy_system || 'resistance'
    const st = p.set_type || rec.set_type || 'rep'
    const rest = Math.round(40 + (rec.general_intensity / 100) * 200)
    const section = kind === 'conditioning' ? (COND_LABEL[esys] || 'Conditioning') : sectionFor(rec.muscles)
    const common = { name: rec.name, section, kind, energySystem: esys, setType: st, last: null, isAnchor: !!p.isAnchor, pattern: p.pattern || null }

    // Cardio: one continuous timed block (logged by duration).
    if (st === 'cardio') {
      const durMin = Math.max(1, Math.round(p.durationMin || p.est_min || 10))
      return {
        ...common, total: durMin + ' min', repsRange: COND_LABEL[esys] || 'cardio', rest: 0,
        top: 0, startW: 0, startR: 0, baseSets: 1, durationMin: durMin,
        sets: [{ durationMin: durMin, done: false, open: false }],
      }
    }

    const startW = calibratedStartW(rec, calibrations[rec.name], macro, readinessFactor, plateStep)
    const baseSets = Math.max(1, p.sets || 1)

    // Carry / hold: duration sets (target seconds, no reps).
    if (st === 'carry' || st === 'hold') {
      const unit = rec.unit_duration || (st === 'hold' ? 35 : 40)
      return {
        ...common, total: baseSets + ' × ' + unit + 's', repsRange: unit + 's ' + (st === 'hold' ? 'hold' : 'carry'), rest,
        top: startW || 0, startW, startR: 0, baseSets, durationSec: unit,
        sets: Array.from({ length: baseSets }, () => ({ weight: startW, durationSec: unit, rpe: setRpe, done: false, open: false })),
      }
    }

    // Default: weight × reps.
    return {
      ...common, total: String(baseSets * reps), repsRange: REPS_RANGE[regime] || '5–8', rest,
      top: startW || 20, startW, startR: reps, baseSets,
      sets: Array.from({ length: baseSets }, () => ({ weight: startW, reps, rpe: setRpe, done: false, open: false })),
    }
  })
  return { active: true, startedAt: 0, exercises }
}
