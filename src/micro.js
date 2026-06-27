// ============================================================
// MICRO engine — daily session generator.
//
// Turns the macro's per-day brief (intensity, effort/RIR, phase regime, per-muscle
// target + ceiling) plus the exercise library into an actual session: an ordered
// list of (exercise, sets). See docs/micro-engine-handoff.md.
//
// Selection is a FIXED-CHARGE KNAPSACK solved greedily by marginal value density
// (value per minute). The four design criteria — multi-muscle spread, setup sunk
// cost, volume-when-light, time optimisation — all EMERGE from one objective; they
// are not hand-coded rules (which would conflict). The objective:
//
//   V = Σ_m C_m(d_m)  −  setupCharge·(#exercises)  −  Σ stalenessPenalty(e)
//
// where C_m is a CONCAVE per-muscle coverage (steep below target, penalised above)
// so spreading stimulus beats piling it on one muscle, and each new exercise must
// out-earn its setup charge before a fresh movement is opened.
//
// Selection is a THREE-PHASE build (docs/micro-selection-coverage-handoff.md):
//   Phase 0 ANCHOR — force-include the day's primary lift (highest-emphasis required
//                    pattern), flagged isAnchor so the ordering layer leads with it.
//   Phase 1 COVER  — one exercise per still-uncovered required movement pattern, with
//                    a same-pattern near-dup guard and a compound preference (§F1/§F2).
//   Phase 2 FILL   — open accessories on the REMAINING budget, valued by how UNDER-target
//                    the muscles they hit are (deficit-weighted, §F3), never echoing a
//                    selected movement (§F1). Coverage gives the session a balanced
//                    movement skeleton (a chosen main lift + one-per-pattern) the ordering
//                    layer can actually arrange — the upstream fix for grab-bag sessions.
//
// This is a PURE, DETERMINISTIC module — no I/O, no Date.now; its only imports are
// the pure ordering primitives (the directional redundancy() diversity penalty +
// patternOf/tierOf for coverage). Same brief -> identical session (the determinism
// test). Variety comes from `recency` (days-since-last-performed) feeding a staleness
// penalty — not from randomness.
// ============================================================
import { redundancy, patternOf, tierOf, domMuscle, isCompound, isUnilateral, ORDER_THRESHOLDS } from './orderingSeeds'

// Canonical muscle list (must match engine.MUSCLES). At runtime the brief passes
// `muscles` so there is one source of truth; this is the node-test fallback.
export const MUSCLE_LIST = [
  'pecs', 'shoulders', 'triceps', 'lats', 'traps', 'biceps', 'lower_back',
  'glutes', 'hamstrings', 'quads', 'calves', 'tibialis', 'abs',
]

// Within-session tuning. Timing fields mirror engine.DEFAULT_CONFIG; the rest are
// the new objective knobs. Fit from logged sessions later — these are sane starts
// tuned against the scenario tests, not guesses to trust blindly.
export const MICRO_CFG = {
  // ── timing model (mirrors engine.js) ──
  reps_by_regime: { hypertrophy: 10, bridge: 6, strength: 4, peaking: 2 },
  rest_mult_by_regime: { hypertrophy: 0.8, bridge: 1.0, strength: 1.2, peaking: 1.35 },
  sec_per_rep: 3.0,
  min_time_left_s: 25,        // stop once less than this remains

  // ── per-set stimulus kernels ──
  rir_ref: 2.0,               // neutral effort; below -> more stimulus/set, above -> less
  effort_gain: 0.09,          // effortFactor slope in (rir_ref − RIR)
  effort_lo: 0.75, effort_hi: 1.25,
  // phase intensity curve: stimulus = a + b·I  (hypertrophy flat/volume-driven;
  // strength/peaking reward intensity). Keyed by regime.
  phase_curve: {
    hypertrophy: { a: 1.0, b: 0.0 },
    bridge: { a: 0.8, b: 0.3 },
    strength: { a: 0.6, b: 0.6 },
    peaking: { a: 0.5, b: 0.7 },
  },
  // soft loadability: a movement that can't carry today's intensity loses stimulus
  // credit (heavy days -> compounds; light days -> isolations fully competitive).
  load_shortfall_k: 2.5, load_floor: 0.3,

  // ── phase fit (the macro's advisory: e.phase[regime], 0..100) ──
  // Scales the value of stimulus by how appropriate the movement is for today's
  // phase, so a strength day favours the competition lifts and a hypertrophy day
  // favours accessories — without it, pure coverage-density picks cheap oddities.
  // Range is wide + mildly convex so a phase staple (e.g. squat strength 90)
  // decisively out-earns a generic high-coverage movement despite its setup/rest
  // time cost — the marquee lift is the point of the day, not the most efficient.
  emph_lo: 0.2, emph_hi: 2.8, emph_pow: 1.3, emph_ref: 50,

  // ── commonality (how mainstream a movement is, 0..10; neutral 5) ──
  // Biases selection toward common lifts and away from niche/odd-implement work —
  // a soft multiplier on value (5 -> 1.0; 0 -> common_lo; 10 -> common_hi). Floor
  // stays positive so an uncommon lift is deprioritised, not banned.
  common_lo: 0.4, common_hi: 1.6, common_ref: 5,

  // ── intensity practice ("skill") value ──
  // On a heavy day the POINT is to do the loadable competition lift at intensity,
  // not to chase muscle coverage — and strength-phase volume targets are tiny, so
  // coverage alone can't tell a squat from a cheap DB movement (both saturate the
  // small target in one set). This term gives a loadable, phase-appropriate lift a
  // per-set value that survives coverage saturation. Gated by intensity: zero below
  // skill_i_lo, so light/hypertrophy days (where coverage works well) are untouched.
  skill_w: 9.0, skill_i_lo: 0.7,

  // ── coverage + charges (in summed muscle-fraction units, like engine accrual) ──
  // Below target: steep concave value (the essential volume — get every muscle to
  // its target first). PAST target: a small positive BONUS per unit (diminished vs
  // below-target), so once targets are met the optimiser keeps adding productive
  // volume to USE THE AVAILABLE TIME, climbing toward each muscle's hard MRV ceiling
  // rather than stopping early and under-loading. Time (or the ceiling) is the bound.
  bonus_slope: 0.8,           // marginal value per unit past target (vs up to 2 below) —
                              //  higher favours a few more sets per movement before spreading
  setup_charge: 0.6,          // small fixed sunk-cost a new exercise's first set must out-earn
  max_sets: 6,                // per-exercise set cap
  // ── role-first set allocation (coverage handoff §7) ──
  // Base working sets per ROLE (anchor / tier-1 compound / tier-2 secondary / isolation
  // / power), scaled by the macro session-volume scalar (from L) and made monotonic so a
  // compound always floors ≥ an isolation. Replaces the per-muscle allocation that
  // starved compounds (deadlift 2 sets, curls 4). Reference = a normal accumulation
  // session; tune. iso_sets_max also clamps ≤ the (scaled) compound floor.
  reference_floors: { anchor: 5, compound: 3, secondary: 3, iso: 2, power: 2 },
  iso_sets_max: 3,

  // ── selection-quality guards (selection-fixes handoff §F1/§F3/§F5) ──
  // dup_thresh: a HARD near-duplicate guard — two movements with redundancy() (now a
  //   symmetric COSINE, fixes r2 §R1) over this are forbidden in fill and avoided in
  //   coverage (a forced cover is logged, never silent). FLAT 0.95 on the cosine scale:
  //   clones ≈1.0 fire, complements like row↔pulldown ≈0.91 don't — no pattern-scoping
  //   needed (the round-1 0.80 + same-pattern workaround is retired).
  // fill_deficit_gap: the §F3 fill-skew test threshold (a fill pick shouldn't feed a
  //   muscle already ≥ target while a required muscle is this far under). Diagnostic;
  //   the engine itself biases fill by per-muscle deficit weight.
  // unilateral_time_mult: a unilateral movement performs BOTH sides, so each set costs
  //   ~this × a bilateral set's time. Stimulus is NOT doubled (per-side parity, §F5).
  dup_thresh: ORDER_THRESHOLDS.DUP_THRESH,   // 0.90, cosine scale (fixes r2 §R1)
  fill_deficit_gap: 0.25,
  unilateral_time_mult: 2.0,

  // ── intra-session diversity (ordering handoff §9) ──
  // Opening a movement that closely mirrors one already chosen (deadlift after sumo,
  // RDL after deadlift) pays a first-set penalty proportional to its muscle-profile
  // overlap with the already-selected set — so the selector spreads across movement
  // patterns instead of stacking near-duplicates. Only overlap ABOVE diversity_free
  // is charged (complementary movements that merely share a muscle aren't punished);
  // diversity_w is the charge at full overlap. The ordering layer separates whatever
  // still slips through. 0 disables.
  diversity_w: 1.2, diversity_free: 0.5,

  // ── exercise-count counter-weight (anti-sprawl) ──
  // We optimise for time + muscle coverage, NOT exercise count: ~12 movements is
  // sub-ideal. A LOG penalty on the running count discourages opening too many: free
  // below `count_free`, then count_k·ln(1+(N−count_free)) — gentle at first, growing
  // with N. count_free is the "starts kicking in" threshold (plan-tunable).
  count_free: 6, count_k: 0.5,

  // ── changeover (teardown/setup) time between exercises ──
  // Each new barbell/machine movement costs a realistic rig setup+teardown
  // (changeover_min, default 5 min); FREE movements (not barbell/machine) are exempt.
  // This is the real reason a time-optimal session does fewer, DEEPER barbell lifts
  // (amortise the setup over more sets) and sprinkles cheap free movements. Replaces
  // the old fixed per-equipment setup seconds. Plan-tunable.
  changeover_min: 5, free_setup_s: 0,
  setup_amort: 3,             // amortise changeover over ~this many sets when DECIDING to
                              //  open a movement (greedy else under-invests in barbell lifts)

  // ── variety ──
  staleness_k: 1.0,           // max first-set penalty for a just-performed exercise
  recency_window: 10,         // days; beyond this an exercise is fully "fresh"

  // ── conditioning (the spare-time energy-system finisher; see buildConditioning) ──
  // Each system draws the SHARED per-muscle MRV at a reduced rate (lower tension than a
  // heavy compound) so conditioning can't pile onto muscles the resistance block maxed,
  // and is bounded by its own per-session fatigue cap (GI·min units).
  energy_fatigue_mult: { anaerobic: 0.6, aerobic: 0.1, neat: 0.05 },
  energy_fatigue_cap: { anaerobic: 18, aerobic: 30, neat: 60 },  // ×phaseMult ×readiness; tapers in peak/deload
  energy_rdy_lo: 0.5,         // cap × this when the system reads fully wrecked (readiness 0)
  energy_rdy_hi: 1.4,         // cap × this when fully fresh (readiness 1); ~1.0 at the 'Average' default
  energy_rest_mult: { anaerobic: 1.0, aerobic: 1.0, neat: 0.5 },
  energy_max_block_min: { anaerobic: 12, aerobic: 30, neat: 20 },
  energy_min_block_min: 5,    // don't emit a cardio block shorter than this
  cardio_ref_min: 10,         // a cardio block this long draws 1× its muscle profile (× mult)
  cond_max_sets: 5,           // per-exercise set cap for set-based conditioning (carries/reps)
}

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v))
function roundTo(x, n) { const f = Math.pow(10, n); return Math.round(x * f) / f }

// Energy system of a record (defensive — mirrors db.energySystemOf so micro is
// correct even if a record arrives un-tagged): carries → anaerobic conditioning,
// mobility → neat/recovery, everything else (incl. bodyweight strength) → resistance.
export function energyOf(e) {
  if (e.energy_system) return e.energy_system
  if (e.set_type === 'carry') return 'anaerobic'
  if (e.set_type === 'mobility') return 'neat'
  return 'resistance'
}

// ---------- timing kernels (derived, not stored) ----------
// Changeover (teardown + setup) time for starting a new movement: barbell/machine
// pay the full rig changeover; free movements (bodyweight/dumbbell) are exempt.
function setupS(e, cfg) {
  return (e.barbell || e.machine) ? cfg.changeover_min * 60 : cfg.free_setup_s
}

function workS(e, regime, cfg) {
  if (e.set_type === 'rep') return (cfg.reps_by_regime[regime] || 6) * cfg.sec_per_rep
  return e.unit_duration || 35
}

// Rest grows with the exercise's own systemic intensity (general_intensity) AND
// with TODAY'S relative intensity I — near-limit days need fuller recovery.
function restS(e, I, regime, cfg) {
  let base = 40 + (e.general_intensity / 100) * 260       // 40s..300s by systemic intensity
  if (e.set_type === 'hold' || e.set_type === 'carry') base *= 0.6
  if (e.set_type === 'mobility') return 15.0
  return base * (cfg.rest_mult_by_regime[regime] || 1.0) * (0.85 + 0.3 * I)
}

function perSetTime(e, I, regime, cfg) {        // one set, excluding first-time setup
  const t = workS(e, regime, cfg) + restS(e, I, regime, cfg)
  // §F5: a unilateral movement performs both sides, so a "set" costs ~2× the time of a
  // bilateral lift. Per-side stimulus (perSetStimulus) is NOT doubled — per-side parity.
  return isUnilateral(e) ? t * (cfg.unilateral_time_mult || 2) : t
}

// ---------- per-set stimulus (intensity + effort shaped) ----------
// How well a movement carries heavy intensity for strength expression: the
// barbell is where you express max strength, machines a step down, everything
// else (dumbbells, odd implements, bodyweight) lower still even when systemically
// hard. Used as a SOFT credit term (intensity factor) and — squared — as the
// strength-suitability weight in the skill value, so a barbell lift decisively
// out-earns a high-coverage dumbbell movement on a heavy day.
function loadability(e) {
  if (e.barbell) return 1.0
  if (e.machine) return 0.85
  return 0.55 + 0.3 * ((e.general_intensity || 0) / 100)
}

function phaseIntensityFactor(e, I, regime, cfg) {
  const pc = cfg.phase_curve[regime] || cfg.phase_curve.hypertrophy
  const phaseBase = pc.a + pc.b * I
  const shortfall = Math.max(0, I - loadability(e))
  const loadCoupling = clamp(1 - shortfall * cfg.load_shortfall_k, cfg.load_floor, 1)
  return phaseBase * loadCoupling
}

function effortFactor(rir, cfg) {
  return clamp(1 + (cfg.rir_ref - rir) * cfg.effort_gain, cfg.effort_lo, cfg.effort_hi)
}

// Stimulus delivered to muscle m by one set of e at today's intensity/effort.
// sfr (stimulus-to-fatigue ratio) is stubbed to 1 — the library has no sfrByMuscle
// yet, so smart substitution degrades gracefully (see handoff §6).
function perSetStimulus(e, m, I, rir, regime, cfg) {
  const base = (e.muscles[m] || 0) / 100
  if (base <= 0) return 0
  return base * phaseIntensityFactor(e, I, regime, cfg) * effortFactor(rir, cfg) * 1
}

// ---------- per-muscle coverage ----------
// Below target: concave (marginal 2 at d=0 → 0 at target) — high value for the
// essential volume, so deficits are filled first. Past target: a small positive
// BONUS (marginal = bonus_slope) so spare time is spent on productive extra volume
// up to the hard MRV ceiling, instead of stopping at target and under-loading.
function coverage(d, target, cfg) {
  if (target <= 0) return 0
  const x = d / target
  if (x <= 1) return target * (2 * x - x * x)
  return target + cfg.bonus_slope * (d - target)
}

// ---------- staleness ----------
// Recently-performed exercises are down-weighted on their FIRST set (paired with
// the setup charge). recency[name] = days since last performed; absent => never
// performed => fully fresh (no penalty).
function stalenessPenalty(name, recency, cfg) {
  const days = recency && recency[name] != null ? recency[name] : Infinity
  if (!isFinite(days)) return 0
  return cfg.staleness_k * clamp(1 - days / cfg.recency_window, 0, 1)
}

// ============================================================
// buildMicroSession — the generator.
//
// library : array of engine records { name, barbell, machine, set_type,
//           unit_duration, muscles:{m->0..100}, general_intensity, preference? }
// brief   : { muscles?, emphasis?, targets:{m->sets}, ceilings:{m->sets},
//             intensity, rir, regime, timeMin, recency?, availableEquipment? }
// Returns the plan contract { plan, used_min, budget_min, ... } plus reporting
// (coverage / deficits / slack) for the session-fit read-out.
// ============================================================
export function buildMicroSession(library, brief, cfgArg) {
  // merge partial overrides (e.g. plan-tunable changeover/count knobs) onto defaults
  const cfg = cfgArg && cfgArg !== MICRO_CFG ? { ...MICRO_CFG, ...cfgArg } : MICRO_CFG
  const muscles = brief.muscles || MUSCLE_LIST
  const targets = brief.targets || {}
  const ceilings = brief.ceilings || {}
  const emphasis = brief.emphasis || {}
  const recency = brief.recency || {}
  const I = brief.intensity != null ? brief.intensity : 0.7
  const rir = brief.rir != null ? brief.rir : cfg.rir_ref
  const regime = brief.regime || 'hypertrophy'
  const timeBudget = (brief.timeMin != null ? brief.timeMin : 90) * 60.0
  const avail = brief.availableEquipment || null
  const mp = brief.musclePriority || {}                       // muscle emphasis (planWeights) — anchor/cover scoring
  const reqSlots = (brief.requiredPatterns || []).map((s) => (Array.isArray(s) ? s.slice() : [s]))
  const scalar = brief.sessionVolumeScalar != null ? brief.sessionVolumeScalar : 1   // macro L → role-floor scale (§7)

  const equipmentOk = (e) => {
    if (avail == null) return true
    if (e.barbell && !avail.has('barbell')) return false
    if (e.machine && !avail.has('machine')) return false
    return true
  }

  // muscles in scope this session = those carrying a positive target (orchestrator
  // zeroes off-split muscles). `splitPatterns` is the compound patterns the split
  // allows. Together they restrict MOVEMENT choice, not just volume:
  //   • a compound is eligible iff its movement pattern is allowed (a hinge never
  //     lands on an upper day) — robust even when a movement's muscle scores are noisy;
  //   • an isolation / unpatterned movement is eligible iff its dominant muscle is
  //     in scope (a curl on upper/pull, a calf raise on lower).
  // No splitPatterns supplied (full-body / old callers) ⇒ no restriction.
  const inSplit = new Set(muscles.filter((m) => (targets[m] || 0) > 0))
  const splitPatterns = brief.splitPatterns ? (brief.splitPatterns instanceof Set ? brief.splitPatterns : new Set(brief.splitPatterns)) : null
  const eligibleForSplit = (e) => {
    if (!splitPatterns) return true
    const p = patternOf(e)
    if (p && p !== 'isolation_fill') return splitPatterns.has(p)
    return inSplit.has(domMuscle(e))
  }

  // candidates: RESISTANCE movements (the muscle-coverage block) that hit a tracked
  // muscle. Conditioning (anaerobic/aerobic/neat) is handled separately by
  // buildConditioning, so carries/cardio no longer leak into the strength block.
  const cand = library.filter((e) =>
    equipmentOk(e) && energyOf(e) === 'resistance'
    && muscles.some((m) => (e.muscles[m] || 0) > 0)
    && eligibleForSplit(e))
  const candByName = {}
  for (const e of cand) candByName[e.name] = e

  const delivered = {}                          // d_m so far
  const sets = {}
  for (const m of muscles) delivered[m] = 0
  for (const e of cand) sets[e.name] = 0
  const order = []
  let timeLeft = timeBudget

  // precompute per-(exercise,muscle) stimulus — intensity/effort are session-wide
  const stim = {}
  for (const e of cand) {
    const sm = {}
    for (const m of muscles) { const s = perSetStimulus(e, m, I, rir, regime, cfg); if (s > 0) sm[m] = s }
    stim[e.name] = sm
  }

  // phase-fit (emphasis) and user preference scale the BENEFIT of a set — not the
  // fixed setup/staleness charges, which are time-like costs independent of how
  // much we want the movement. emphasis 0->emph_lo, 50->1, 100->emph_hi; pref 5
  // neutral, 0 zeroes the benefit (drops the exercise), 10 doubles it.
  const empRaw = (e) => Math.pow(clamp(emphasis[e.name] != null ? emphasis[e.name] : cfg.emph_ref, 0, 100) / 100, cfg.emph_pow)
  const emphFit = (e) => cfg.emph_lo + (cfg.emph_hi - cfg.emph_lo) * empRaw(e)
  const prefScale = (e) => (e.preference == null ? 1 : e.preference / 5)
  // commonality bias: 5 (or absent) -> neutral 1.0; favours common lifts.
  const commonFit = (e) => {
    const cm = e.commonality != null ? clamp(e.commonality, 0, 10) : cfg.common_ref
    return cfg.common_lo + (cfg.common_hi - cfg.common_lo) * (cm / 10)
  }
  // intensity-practice value (see skill_w): nonzero only on heavy days
  const intensityPractice = clamp((I - cfg.skill_i_lo) / (1 - cfg.skill_i_lo), 0, 1)
  const skillValue = (e) =>
    intensityPractice > 0 ? cfg.skill_w * loadability(e) * loadability(e) * empRaw(e) * intensityPractice : 0

  // anti-sprawl: opening the Nth distinct movement costs a log penalty once N passes
  // count_free (gentle at first, growing with N) — we don't optimise for exercise count.
  const countPenalty = (n) => (n > cfg.count_free ? cfg.count_k * Math.log(1 + (n - cfg.count_free)) : 0)

  // Diversity charge (§9): max muscle-profile overlap of e with the already-selected
  // movements, mapped through diversity_free → diversity_w. Only paid on a first set.
  const diversityPenalty = (e) => {
    if (!cfg.diversity_w) return 0
    let mx = 0
    for (const nm of order) {
      const o = candByName[nm]
      if (o && o !== e) { const ov = redundancy(e, o); if (ov > mx) mx = ov }
    }
    const free = cfg.diversity_free
    return mx > free ? cfg.diversity_w * ((mx - free) / (1 - free)) : 0
  }


  // would this set push any muscle past its hard recoverable ceiling today?
  const exceedsCeiling = (e) => {
    const sm = stim[e.name]
    for (const m in sm) {
      const cap = ceilings[m]
      if (cap != null && delivered[m] + sm[m] > cap) return true
    }
    return false
  }

  // ============================================================
  // PHASES 0–1 — skeleton (anchor + movement-pattern coverage).
  // Only runs when the brief supplies requiredPatterns; otherwise this is a no-op
  // and Phase 2 below is the original single-pass knapsack (backward compatible).
  // ============================================================
  // candidate exercises by movement pattern (coverage doc §2)
  const candPattern = {}
  const byPattern = {}
  for (const e of cand) { const p = patternOf(e); candPattern[e.name] = p; if (p) (byPattern[p] || (byPattern[p] = [])).push(e) }

  // emphasis of a muscle-priority match: stimulus-weighted mean of musclePriority
  // over the muscles the exercise actually trains (1.0 when nothing is emphasised).
  const mpMatch = (e) => {
    let s = 0, w = 0
    for (const m of muscles) { const v = (e.muscles[m] || 0) / 100; if (v > 0) { s += v * (mp[m] != null ? mp[m] : 1); w += v } }
    return w > 0 ? s / w : 1
  }
  // volume a set of e would add toward the session's per-muscle targets (the
  // concave coverage delta — same primitive the knapsack uses).
  const volumeContribution = (e) => {
    let b = 0; const sm = stim[e.name]
    for (const m in sm) { const t = targets[m] || 0; if (t > 0) b += coverage(delivered[m] + sm[m], t, cfg) - coverage(delivered[m], t, cfg) }
    return b
  }
  // max redundancy of e against the already-selected set (symmetric §5 metric).
  const redundancyVsSelected = (e) => {
    let mx = 0
    for (const nm of order) { const o = candByName[nm]; if (o && o !== e) { const r = redundancy(e, o); if (r > mx) mx = r } }
    return mx
  }
  // §F1 HARD near-duplicate guard: is e a near-clone of something already selected?
  // (two reverse-band deadlifts, RDL after deadlift). Flat dup_thresh on the cosine
  // redundancy scale (fixes r2 §R1): clones ≈1.0 fire, complements (row↔pulldown ≈0.75)
  // don't — no pattern-scoping needed. The soft diversity penalty handles moderate overlap.
  const isNearDup = (e) => redundancyVsSelected(e) > cfg.dup_thresh
  // Anchor score: the heaviest, most phase-appropriate compound of a pattern leads.
  // Tier dominates (T0/T1 ≫ T2 ≫ iso), then loadability, then phase emphasis, then
  // muscle priority, then freshness. Tie-break by name (determinism).
  const anchorScore = (e) => {
    const tr = (() => { const t = tierOf(e); return t <= 1 ? 2 : t === 2 ? 1 : 0 })()
    return tr * 100 + loadability(e) * 10 + empRaw(e) * 5 + mpMatch(e) * 3
      + (1 - stalenessPenalty(e.name, recency, cfg) / (cfg.staleness_k || 1))
  }
  // Coverage score: volume contribution × emphasis/commonality/pref, plus a muscle
  // priority nudge, minus redundancy against what's already in and staleness.
  const coverScore = (e) =>
    volumeContribution(e) * emphFit(e) * commonFit(e) * prefScale(e)
    + 0.4 * mpMatch(e)
    - ORDER_THRESHOLDS.DIVERSITY_W * redundancyVsSelected(e)
    - stalenessPenalty(e.name, recency, cfg)

  // best feasible exercise across a slot's patterns (a|b), by scoreFn. Optional filterFn
  // restricts the pool (e.g. bilateral compounds for the anchor, §R2).
  const bestForSlot = (slot, scoreFn, excludeSelected, filterFn) => {
    let best = null, bs = -Infinity
    for (const p of slot) for (const e of (byPattern[p] || [])) {
      if (excludeSelected && sets[e.name] > 0) continue
      if (sets[e.name] >= cfg.max_sets) continue
      if (exceedsCeiling(e)) continue
      if (filterFn && !filterFn(e)) continue
      const sc = scoreFn(e)
      if (sc > bs || (sc === bs && best && e.name < best.name)) { bs = sc; best = e }
    }
    return best ? { e: best, score: bs } : null
  }
  // Cover pick for a required slot, composing the two coverage fixes:
  //   §F1 — prefer the non-near-dup subset; fall back to a near-dup ONLY if nothing
  //         distinct can cover the pattern (flagged forcedNearDup so it's logged).
  //   §F2 — within that pool, prefer a fresh COMPOUND when the pattern has one, so a
  //         press/pull pattern is covered by a bench/row, not an in-pattern isolation
  //         (fly / straight-arm). Falls back to isolation only if no compound is free.
  // Distinctness (F1) is the hard guard, so it dominates the compound preference (F2):
  // pool' = candidates − near-dups, THEN prefer compounds within pool'.
  const coverPick = (slot) => {
    const pool = []
    for (const p of slot) for (const e of (byPattern[p] || [])) {
      if (sets[e.name] > 0 || exceedsCeiling(e)) continue        // distinct from selected, ceiling-ok
      pool.push(e)
    }
    if (!pool.length) return null
    const distinct = pool.filter((e) => !isNearDup(e))
    const forcedNearDup = distinct.length === 0
    const usePool = forcedNearDup ? pool : distinct
    const compounds = usePool.filter((e) => isCompound(e))
    const finalPool = compounds.length ? compounds : usePool
    let best = null, bs = -Infinity
    for (const e of finalPool) { const sc = coverScore(e); if (sc > bs || (sc === bs && best && e.name < best.name)) { bs = sc; best = e } }
    return best ? { e: best, score: bs, forcedNearDup } : null
  }
  // ── role-first set floors (coverage handoff §7) ──
  // Scaled by the macro session-volume scalar, made monotonic so a compound always
  // floors ≥ an isolation, and the isolation ceiling is clamped ≤ the compound floor
  // so an isolation can never out-set a compound — by construction.
  const RF = cfg.reference_floors || { anchor: 5, compound: 3, secondary: 3, iso: 2, power: 2 }
  const scl = (v) => Math.max(1, Math.round(v * scalar))
  const isoFloor = scl(RF.iso)
  const secFloor = Math.max(isoFloor, scl(RF.secondary))
  const cmpFloor = Math.max(secFloor, scl(RF.compound))
  const ancFloor = Math.min(cfg.max_sets, Math.max(cmpFloor, scl(RF.anchor)))
  const powFloor = Math.max(1, Math.min(cfg.max_sets, scl(RF.power)))
  const isoCeil = Math.min(scl(cfg.iso_sets_max || 3), cmpFloor)
  const FLOOR = { anchor: ancFloor, compound: cmpFloor, secondary: secFloor, iso: Math.min(isoFloor, isoCeil), power: powFloor }

  let anchorName = null
  // role of a selected exercise: the anchor flag wins, else by ordering tier.
  const roleOf = (e) => {
    if (e.name === anchorName) return 'anchor'
    const t = tierOf(e)
    return t === 0 ? 'power' : t === 1 ? 'compound' : t === 2 ? 'secondary' : 'iso'
  }
  const floorFor = (e) => FLOOR[roleOf(e)]

  // open a movement and climb it toward `target` sets, bounded by the time budget, the
  // per-muscle ceiling and max_sets. First movement pays no changeover. Returns sets added.
  const openMovement = (e, target) => {
    const cap = Math.min(target, cfg.max_sets)
    let added = 0
    while (sets[e.name] < cap) {
      const first = sets[e.name] === 0
      const dt = (first && order.length > 0 ? setupS(e, cfg) : 0) + perSetTime(e, I, regime, cfg)
      if (dt > timeLeft || exceedsCeiling(e)) break
      sets[e.name] += 1; timeLeft -= dt
      for (const m in stim[e.name]) delivered[m] += stim[e.name][m]
      if (first && !order.includes(e.name)) order.push(e.name)
      added++
    }
    return added
  }
  // add a single set to an already-open movement (muscle refine), same bounds.
  const addSet = (e) => {
    if (sets[e.name] >= cfg.max_sets || exceedsCeiling(e)) return false
    const dt = perSetTime(e, I, regime, cfg)
    if (dt > timeLeft) return false
    sets[e.name] += 1; timeLeft -= dt
    for (const m in stim[e.name]) delivered[m] += stim[e.name][m]
    return true
  }

  const satisfied = new Array(reqSlots.length).fill(false)
  const coveredBy = {}        // slot index -> exercise name (diagnostics)
  const uncovered = []        // dropped required slots (budget / no candidate)
  // bind an exercise to the first uncovered slot its pattern satisfies (distinct
  // exercise per slot — so a 2nd squat doesn't also satisfy the "second leg" slot
  // the same lift already covered).
  const markCovered = (e) => {
    const p = candPattern[e.name]
    if (p == null) return
    for (let si = 0; si < reqSlots.length; si++) {
      if (!satisfied[si] && reqSlots[si].includes(p)) { satisfied[si] = true; coveredBy[si] = e.name; return }
    }
  }

  // ── Phase 0: anchor = the highest-scoring exercise across all required slots, opened
  // straight to its role floor (the main lift carries real working sets). The anchor is
  // the progressive-overload centrepiece, so prefer a loadable BILATERAL compound (§R2):
  // a unilateral lift (balance-limited, 2× time) only anchors if no fresh bilateral
  // compound exists — which also reclaims the budget the unilateral anchor was eating. ──
  if (reqSlots.length) {
    const pickAnchor = (filterFn) => {
      let best = null, bs = -Infinity
      for (const slot of reqSlots) { const b = bestForSlot(slot, anchorScore, false, filterFn); if (b && b.score > bs) { bs = b.score; best = b.e } }
      return best
    }
    const anchor = pickAnchor((e) => isCompound(e) && !isUnilateral(e))   // bilateral compound (preferred)
      || pickAnchor((e) => isCompound(e))                                 // else any compound
      || pickAnchor(null)                                                 // else any candidate
    if (anchor) { anchorName = anchor.name; if (openMovement(anchor, FLOOR.anchor) > 0) markCovered(anchor); else anchorName = null }
  }

  // ── Phase 1: cover each remaining required slot (highest-emphasis first), each
  // opened to its role floor. coverPick applies the §F1 near-dup guard + §F2 compound
  // preference; a forced near-dup cover is logged in nearDuplicate (never silent). ──
  const nearDuplicate = []
  while (reqSlots.length) {
    let bestSlot = -1, bestPick = null, bestSc = -Infinity, bestForced = false
    for (let si = 0; si < reqSlots.length; si++) {
      if (satisfied[si]) continue
      const b = coverPick(reqSlots[si])
      if (b && b.score > bestSc) { bestSc = b.score; bestSlot = si; bestPick = b.e; bestForced = b.forcedNearDup }
    }
    if (bestSlot < 0) break
    if (openMovement(bestPick, floorFor(bestPick)) === 0) { satisfied[bestSlot] = true; uncovered.push({ slot: reqSlots[bestSlot], reason: 'budget' }); continue }
    if (bestForced) nearDuplicate.push({ exercise: bestPick.name, slot: reqSlots[bestSlot], reason: 'only option to cover pattern' })
    markCovered(bestPick)
  }
  for (let si = 0; si < reqSlots.length; si++) if (!satisfied[si]) uncovered.push({ slot: reqSlots[si], reason: 'no_candidate' })

  // ============================================================
  // PHASE 2 — FILL + REFINE (role-first set allocation, §7).
  // First open accessory movements at their role floor by value-density; then top up
  // under-target muscles by adding sets to the HIGHEST-tier exercise training each
  // (compound before isolation), so working volume lands on the lifts that earn it.
  // ============================================================
  // §F3 deficit-weighted fill: a muscle's pull on the fill objective is its remaining
  // shortfall as a fraction of target — 0 once it's at target, so fill stops rewarding
  // already-served muscles and flows to the thin ones (no more Arnold+Cuban delt echo
  // while chest stays on a fly). Re-evaluated each iteration against the live deficit.
  const deficitWeight = (m) => { const t = targets[m] || 0; return t > 0 ? Math.max(0, t - delivered[m]) / t : 0 }
  const fillValue = (e) => {
    let b = 0; const sm = stim[e.name]
    for (const m in sm) { const w = deficitWeight(m); if (w > 0) b += sm[m] * w }
    b = (b * emphFit(e) + skillValue(e)) * prefScale(e) * commonFit(e)
    const firstSet = cfg.setup_charge + stalenessPenalty(e.name, recency, cfg) + countPenalty(order.length + 1) + diversityPenalty(e)
    return b - firstSet
  }
  const servesDeficit = (e) => { for (const m in stim[e.name]) if (deficitWeight(m) > 0) return true; return false }

  const fillOpened = []         // §F3 diagnostics: movements opened in fill + whether each served a real deficit
  let fillGuard = 0
  while (timeLeft > cfg.min_time_left_s && fillGuard++ < 60) {
    let best = null, bestDensity = 0
    for (const e of cand) {
      if (sets[e.name] > 0) continue                          // only OPEN new movements here
      if (isNearDup(e)) continue                              // §F1: never spend a fill slot echoing a selected movement
      // don't open an accessory we could only give a single set — a 1-set fill (its
      // changeover barely amortised) is wasted budget better spent deepening compounds.
      const wantSets = Math.min(2, floorFor(e))
      const minDt = (order.length > 0 ? setupS(e, cfg) : 0) + wantSets * perSetTime(e, I, regime, cfg)
      if (minDt > timeLeft || exceedsCeiling(e)) continue
      const dv = fillValue(e)                                  // §F3 deficit-weighted value, net of setup/diversity/count charges
      if (dv <= 1e-6) continue
      const estTime = (order.length > 0 ? setupS(e, cfg) : 0) + floorFor(e) * perSetTime(e, I, regime, cfg)
      const density = dv / (estTime / 60.0)
      if (density > bestDensity) { best = e; bestDensity = density }
    }
    if (!best) break
    fillOpened.push({ exercise: best.name, servedDeficit: servesDeficit(best) })
    openMovement(best, floorFor(best))
  }

  // muscle refine: add +1 to the highest-tier exercise training an under-target muscle,
  // respecting the per-muscle ceiling, the isolation ceiling and the time budget.
  let refGuard = 0
  while (timeLeft > cfg.min_time_left_s && refGuard++ < 80) {
    let pickE = null, pickTier = 99, pickDef = -1
    for (const m of muscles) {
      const t = targets[m] || 0
      const def = t - delivered[m]
      if (t <= 0 || def <= 0) continue
      for (const nm of order) {
        const e = candByName[nm]
        if (!e || !(stim[nm][m] > 0) || sets[nm] >= cfg.max_sets) continue
        if (roleOf(e) === 'iso' && sets[nm] >= isoCeil) continue
        if (perSetTime(e, I, regime, cfg) > timeLeft || exceedsCeiling(e)) continue
        const tr = tierOf(e)
        if (tr < pickTier || (tr === pickTier && def > pickDef)) { pickE = e; pickTier = tr; pickDef = def }
      }
    }
    if (!pickE) break
    addSet(pickE)
  }

  // ── assemble the plan (same shape as engine.buildPlan) + reporting ──
  const byName = {}
  for (const e of cand) byName[e.name] = e
  const plan = []
  order.forEach((nm, idx) => {
    const e = byName[nm]
    const s = sets[nm]
    // first movement performed pays no changeover (matches the time accounting above)
    const t = (idx === 0 ? 0 : setupS(e, cfg)) + s * perSetTime(e, I, regime, cfg)
    const topMuscles = muscles
      .filter((m) => (e.muscles[m] || 0) >= 40)
      .map((m) => [m, e.muscles[m]])
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
    plan.push({ exercise: nm, sets: s, set_type: e.set_type, est_min: roundTo(t / 60, 1), top_muscles: topMuscles, isAnchor: nm === anchorName, pattern: candPattern[nm] || null })
  })

  const coverageOut = {}
  const deficits = []
  for (const m of muscles) {
    const t = targets[m] || 0
    if (t <= 0) continue
    const d = delivered[m]
    const pct = roundTo(clamp((d / t) * 100, 0, 999), 0)
    coverageOut[m] = { target: roundTo(t, 2), delivered: roundTo(d, 2), pct }
    if (d < t * 0.75) deficits.push({ muscle: m, shortBy: roundTo(t - d, 2) })
  }
  deficits.sort((a, b) => b.shortBy - a.shortBy)

  const accruedOut = {}
  for (const m of muscles) accruedOut[m] = roundTo(delivered[m], 1)
  const usedMin = roundTo((timeBudget - timeLeft) / 60, 1)
  return {
    plan,
    used_min: usedMin,
    used_sec: timeBudget - timeLeft,
    budget_min: brief.timeMin != null ? brief.timeMin : 90,
    slack_min: roundTo(timeLeft / 60, 1),
    slack_sec: timeLeft,
    coverage: coverageOut,
    deficits,
    accrued: accruedOut,
    delivered: { ...delivered },   // raw per-muscle load → carried into the conditioning phase
    // skeleton diagnostics (coverage doc §9): the chosen anchor, which required slot
    // each pick covered, any required slot dropped (budget / no candidate), the
    // volume scalar, and any movement left below its role floor (budget/ceiling-limited).
    selection: {
      anchor: anchorName, requiredPatterns: brief.requiredPatterns || null, coveredBy, uncovered,
      scalar: roundTo(scalar, 2),
      belowFloor: order.filter((nm) => sets[nm] < floorFor(candByName[nm])).map((nm) => ({ exercise: nm, sets: sets[nm], floor: floorFor(candByName[nm]) })),
      nearDuplicate,        // §F1: required slots a near-dup was forced to cover (no distinct option)
      fillOpened,           // §F3: accessories opened in fill + whether each served an under-target muscle
    },
  }
}

// ============================================================
// buildConditioning — fills spare time after the resistance block with the
// enabled energy systems (Anaerobic / Aerobic / NEAT). Each system gets a time
// slice (by plan weight), filled with its own movements, bounded by its
// per-session fatigue cap AND drawing the SHARED per-muscle MRV at a reduced,
// system-specific rate (so conditioning can't pile onto muscles the resistance
// block already maxed). Pure leaf.
//
// brief: { muscles?, emphasis?, recency?, intensity?, regime?,
//   ceilings,        // per-muscle MRV (same map the resistance block used)
//   delivered,       // per-muscle load already laid down by resistance (carried over)
//   remainingSec,    // session time left after resistance
//   phaseMult?,      // macro phase/deload taper on conditioning (0..1)
//   systems: { anaerobic:{enabled,weight}, aerobic:{...}, neat:{...} } }
// Returns { items:[{exercise, energy_system, set_type, sets?|durationMin?, est_min}], usedSec, delivered }
// ============================================================
export function buildConditioning(library, brief, cfgArg) {
  const cfg = cfgArg && cfgArg !== MICRO_CFG ? { ...MICRO_CFG, ...cfgArg } : MICRO_CFG
  const muscles = brief.muscles || MUSCLE_LIST
  const ceilings = brief.ceilings || {}
  const emphasis = brief.emphasis || {}
  const recency = brief.recency || {}
  const I = brief.intensity != null ? brief.intensity : 0.7
  const regime = brief.regime || 'hypertrophy'
  const phaseMult = brief.phaseMult != null ? brief.phaseMult : 1
  const systems = brief.systems || {}
  const remaining = brief.remainingSec || 0

  const delivered = {}
  for (const m of muscles) delivered[m] = (brief.delivered && brief.delivered[m]) || 0
  const items = []
  if (remaining <= cfg.min_time_left_s) return { items, usedSec: 0, delivered }

  const ESYS = ['anaerobic', 'aerobic', 'neat']
  const active = ESYS.filter((s) => systems[s] && systems[s].enabled !== false && (systems[s].weight || 0) > 0)
  const wsum = active.reduce((a, s) => a + systems[s].weight, 0)
  if (!wsum) return { items, usedSec: 0, delivered }

  // value of a conditioning movement: phase fit × commonality × preference, minus
  // staleness — picks common, phase-appropriate, fresh movements first.
  const emphFit = (e) => { const v = emphasis[e.name] != null ? emphasis[e.name] : cfg.emph_ref; return cfg.emph_lo + (cfg.emph_hi - cfg.emph_lo) * Math.pow(clamp(v, 0, 100) / 100, cfg.emph_pow) }
  const commonFit = (e) => { const c = e.commonality != null ? clamp(e.commonality, 0, 10) : cfg.common_ref; return cfg.common_lo + (cfg.common_hi - cfg.common_lo) * (c / 10) }
  const prefScale = (e) => (e.preference == null ? 1 : e.preference / 5)
  const stale = (e) => { const d = recency[e.name]; return (d != null && isFinite(d)) ? cfg.staleness_k * clamp(1 - d / cfg.recency_window, 0, 1) : 0 }
  const value = (e) => emphFit(e) * commonFit(e) * prefScale(e) - stale(e)

  // would a draw (scale × muscle profile × system mult) push any muscle past its
  // SHARED ceiling (combining resistance + conditioning load)?
  const fits = (e, scale, mult) => muscles.every((m) => {
    const s = (e.muscles[m] || 0) / 100 * mult * scale
    return !(s > 0 && ceilings[m] != null && delivered[m] + s > ceilings[m])
  })
  const applyDraw = (e, scale, mult) => { for (const m of muscles) { const s = (e.muscles[m] || 0) / 100 * mult * scale; if (s > 0) delivered[m] += s } }

  let usedSec = 0
  const systemsUsed = {}
  for (const sys of active) {
    const slice = remaining * (systems[sys].weight / wsum)
    const mult = cfg.energy_fatigue_mult[sys] != null ? cfg.energy_fatigue_mult[sys] : 0.5
    // per-system readiness (0..1) scales the fatigue cap: fresh → bigger cap (more
    // conditioning), wrecked → smaller. Absent ⇒ neutral (×1) so old callers/tests
    // are unaffected. At the 'Average' default readiness lands ≈ the base cap.
    const rdy = systems[sys].readiness
    const rdyMult = rdy != null ? cfg.energy_rdy_lo + (cfg.energy_rdy_hi - cfg.energy_rdy_lo) * clamp(rdy, 0, 1) : 1
    const cap = (cfg.energy_fatigue_cap[sys] != null ? cfg.energy_fatigue_cap[sys] : Infinity) * phaseMult * rdyMult
    const restMult = cfg.energy_rest_mult[sys] != null ? cfg.energy_rest_mult[sys] : 1
    const maxBlock = (cfg.energy_max_block_min[sys] || 30) * 60
    const pool = library.filter((e) => energyOf(e) === sys).sort((a, b) => value(b) - value(a))
    let sliceUsed = 0, fatigueUsed = 0
    for (const e of pool) {
      if (slice - sliceUsed <= cfg.min_time_left_s) break
      if (e.set_type === 'cardio') {
        const blockSec = Math.min(slice - sliceUsed, maxBlock)
        if (blockSec < cfg.energy_min_block_min * 60) continue
        const scale = (blockSec / 60) / cfg.cardio_ref_min          // longer block → more fatigue draw
        const cost = (e.general_intensity / 100) * (blockSec / 60)
        if (fatigueUsed + cost > cap || !fits(e, scale, mult)) continue
        applyDraw(e, scale, mult); fatigueUsed += cost; sliceUsed += blockSec
        items.push({ exercise: e.name, energy_system: sys, set_type: 'cardio', durationMin: Math.round(blockSec / 60), est_min: roundTo(blockSec / 60, 1) })
      } else {
        // set-based (carry / hold / rep conditioning): add sets while they fit
        const setSec = workS(e, regime, cfg) + restS(e, I, regime, cfg) * restMult
        const costPer = (e.general_intensity / 100) * (setSec / 60)
        let n = 0
        while (n < cfg.cond_max_sets && slice - sliceUsed >= setSec && fatigueUsed + costPer <= cap && fits(e, 1, mult)) {
          applyDraw(e, 1, mult); fatigueUsed += costPer; sliceUsed += setSec; n++
        }
        if (n > 0) items.push({ exercise: e.name, energy_system: sys, set_type: e.set_type, sets: n, est_min: roundTo((n * setSec) / 60, 1) })
      }
    }
    usedSec += sliceUsed
    systemsUsed[sys] = { fatigueUsed, cap }   // for the session's expected-load read-out
  }
  return { items, usedSec, delivered, systemsUsed }
}

// exported for unit tests / introspection
export const _internals = {
  setupS, workS, restS, perSetTime, loadability, phaseIntensityFactor,
  effortFactor, perSetStimulus, coverage, stalenessPenalty, energyOf,
}
