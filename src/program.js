// ============================================================
// MACRO (program) engine — week-by-week forward SIMULATION.
//
// "Intensity" is THREE distinct variables that used to be conflated into one
// ever-climbing line (which is why it ran past 100%). They are separated here:
//
//   1. RELATIVE INTENSITY (%1RM) — the prescription. BOUNDED [0,1] and CYCLICAL:
//      it waves within each block and resets (hyp ~66–80%, str ~80–92%, peak
//      ~90–100%). Never a ramp. This is `intensity` / `relInt`.
//   2. EFFORT (RIR / reps-in-reserve) — also bounded; progresses 3→0 within a
//      block, resets. This is `rir`.
//   3. ABSOLUTE LOAD (the kg that actually trends up) = relInt × expressible-1RM.
//      It rises WITH DECELERATION because the 1RM does — not because relInt does.
//
// Diminishing returns live in the STRENGTH STATE, not the prescription, via a
// fitness–fatigue decomposition (Banister-style), which also UNIFIES the old
// ad-hoc `capDrift` + `debt`:
//   • strength potential P — slow, saturating toward a genetic ceiling C
//     (logistic; C scales with recoverability). Fast early gains, flattening.
//   • fatigue F — a fast-decaying trace of recent load.
//   • expressible 1RM  E = P − fatMask·F  → dips under accumulated fatigue
//     (overreaching) and REBOUNDS when a taper clears F (supercompensation), so
//     E peaks at the meet. capacity = base·(1 + capFitGain·P̂); usable = capacity
//     − fatWeight·F (the MRV sawtooth). accommodation decays the stimulus the
//     longer a phase persists (reset on phase change).
//
// Training LOAD (recoverable fatigue spent / week) is still the headline chart
// currency; sets = load / cost(relInt) (cost rises exponentially with %1RM).
//
// Structure = stacked ~4-week MESOCYCLE BLOCKS (3 build + 1 deload); block COUNT
// per phase is emergent from recoverability. Bridge under-fills; peak tapers.
//
// Pure + deterministic. AI only at the edges (readiness perturbs E at runtime).
// (See docs/macro-volume-model.md.)
// ============================================================

const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x))
const lerp = (a, b, t) => a + (b - a) * t
const DAYS_PER_WEEK = 7

// Per-phase-TYPE display meta (colour + short label).
export const PHASE_TYPES = {
  Hypertrophy: { short: 'Hyp', color: '#4b8fe0' },
  Bridge: { short: 'Bridge', color: '#2dd4bf' },
  Strength: { short: 'Str', color: '#f59e0b' },
  Peaking: { short: 'Peak', color: '#f43f5e' },
}

// Phase ROLES. riLo/riHi are the FEASIBLE relative-intensity band (%1RM) the block
// optimiser may pick within — not a prescription. `g` is the GOAL emphasis 0..1 that
// blends the optimiser's two targets (0 = efficiency/hypertrophy, 1 = specificity/peak);
// it creeps up by `gCreep` per block so successive blocks intensify on their own.
// rirStart/rirEnd are the EFFORT (reps-in-reserve) band the block waves through.
// buildLo/buildHi (hypertrophy & strength) are the WITHIN-BLOCK volume budget ramp across the
// build weeks (× usable load): lo<hi accumulates UP (hypertrophy), lo>hi tapers DOWN (strength
// intensification — week 1 highest, receding as intensity climbs). Bridge/peak have their own
// volume shapes (bridgeFrac fade / peakHi→peakLo taper) and don't use this.
const PHASE_PLAN = {
  bridge: { type: 'Bridge', kind: 'bridge', riLo: 0.10, riHi: 0.74, g: 0.12, gCreep: 0.00, rirStart: 4, rirEnd: 3 },
  hypertrophy: { type: 'Hypertrophy', kind: 'accumulation', riLo: 0.10, riHi: 0.86, g: 0.30, gCreep: 0.08, rirStart: 3, rirEnd: 1, buildLo: 0.62, buildHi: 1.00 },
  strength: { type: 'Strength', kind: 'intensification', riLo: 0.10, riHi: 0.96, g: 0.80, gCreep: 0.05, rirStart: 2, rirEnd: 0, buildLo: 1.00, buildHi: 0.80 },
  peak: { type: 'Peaking', kind: 'peak', riLo: 0.10, riHi: 1.00, g: 1.00, gCreep: 0.00, rirStart: 1, rirEnd: 0 },
}

// The week runs Mon→Sun. Training schedule is an explicit 7-day pattern the user
// selects (1 = train, 0 = off); off days let MRV respire.
export const WEEKDAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
export const DEFAULT_WEEKDAYS = [1, 0, 1, 0, 1, 0, 0] // Mon/Wed/Fri

// User-facing program config.
//   recoverability — athlete recovery headroom 0..1 (↑ = beginner-ish, longer
//     accumulation; ↓ = advanced/volume-resistant, hits systemic MRV faster).
//   volumeModel — which currency the chart shows.
export const DEFAULT_PERIODIZATION = {
  bridgeEnabled: true, bridgeWeeks: 3, weekdays: [...DEFAULT_WEEKDAYS],
  volumeModel: 'hypertrophy', recoverability: 0.5,   // 'hypertrophy' = the Sets view (default headline)
}
export const VOLUME_MODELS = [
  { id: 'load', label: 'Load', sub: 'weekly fatigue' },
  { id: 'hypertrophy', label: 'Sets', sub: 'sets / muscle' },
  { id: 'exposures', label: 'Heavy', sub: 'top sets / lift' },
]

// Tuning constants for the simulation.
export const DEFAULT_PROGRAM = {
  weekdays: [...DEFAULT_WEEKDAYS],
  // per-phase relative-intensity (%1RM) + effort (RIR) bands — part of the tunable
  // config so the debug screen / DB can adjust them (clone before mutating).
  phasePlan: PHASE_PLAN,
  // base weekly recoverable LOAD (fatigue units) at respiration 1.
  recoverableFatigue: 62,
  // per-set fatigue cost rises EXPONENTIALLY with relative intensity (%1RM):
  //   cost(I) = exp(costK·(I − costRef)). This is the COUPLING: a fixed fatigue budget
  //   buys many cheap moderate-%1RM sets or few expensive heavy ones (sets = load/cost).
  costK: 5.0, costRef: 0.50,
  // ── per-set STIMULUS (goal-dependent adaptive return), the other half of the link ──
  //   efficiency  = stimHyp(I)/cost(I)        — broad/flat over a moderate band (hypertrophy's target)
  //   specificity = stimStr(I)/cost(I)^α      — steep, proximity to the competition load (peaking's target)
  hypPeak: 0.70, hypWidth: 0.20,   // hypertrophy stimulus: broad bump centred on a moderate %1RM
  strThresh: 0.45, strExp: 1.7,    // strength stimulus: specificity ramps in above ~0.45, steepens toward 1RM
  specAlpha: 0.70,                 // how much specificity discounts fatigue (→ its optimum sits ~94%)
  // ── adaptive STATE (two channels + fitness–fatigue) ──
  base1RM: 100,            // reference = current 1RM (100%); strength is relative to this
  ceilingGainMax: 0.32,    // genetic/cycle ceiling Cmax = base·(1 + ceilingGainMax·recoverability)
  neuralFrac: 0.35,        // share of the ceiling reachable from skill alone (tissue=0)
  tissueRate: 0.020,       // TISSUE H (volume-led) gain — raises the ceiling + work capacity
  strRate: 0.22,           // strength potential P → ceiling, logistic (diminishing returns)
  refStim: 6,              // stimulus normaliser (≈ a heavy strength week of effective sets)
  // detraining: when the week's SPECIFIC strength stimulus falls below maintenance for
  // sustained weeks (an over-long taper), P sheds back toward base1RM. Tuned to bite only in
  // the DEEP taper, so it gives taper length an interior optimum without taxing deloads/build.
  detrainMaintStim: 0.23,  // weekly Sstr/refStim that maintains P; below it, P detrains
  detrainRate: 1.4,        // how fast the sub-maintenance deficit sheds (P − base1RM)
  detrainExemptI: 0.85,    // heavy specific work (≥ this %1RM) maintains P at any volume — exempt
  // ── fatigue: TWO traces (fast metabolic/systemic + slow neural/connective) ──
  // The SAME weekly `load` is split by intensity into the two traces (currency conserved):
  // hypertrophy work is ~all fast; heavy work routes a growing fraction into the slow trace.
  fatTauFast: 12,          // fast trace time constant (days) — metabolic/systemic, clears in ~1–2 wk
  // NOTE (calibration): fatTauSlow is only modestly > fatTauFast. A genuinely weeks-lingering slow
  // trace can't clear in a realistic 3–5 wk taper, which kills the rc=0.5 meet PR. So the fast/slow
  // distinction is carried mostly by the heavier mask/cap WEIGHTING on high-%1RM work, not a long
  // timescale. Calibrated to: optimal taper PRs (~+1%), 3-wk taper ≈ break-even, never a regression.
  fatTauSlow: 16,          // slow trace — neural/connective; ~1.3× the fast half-life
  slowThresh: 0.70,        // slow fatigue begins accruing above ~70% 1RM
  slowFracMax: 0.55,       // near 1RM, ~55% of a week's fatigue becomes the slow type
  slowExp: 1.5,            // convex ramp of slowFrac in intensity
  fastMaskW: 1.00, slowMaskW: 1.20,  // per-trace weights on EXPRESSION masking (neural masks more)
  fastCapW: 1.00, slowCapW: 1.00,    // per-trace weights on CAPACITY erosion (equal — see note above)
  fatToLoad: 1 - Math.exp(-7 / 12),  // trace → weekly-load-unit conversion (surfaced; was derived)
  fatMask: 0.42,           // current fatigue MASKS expressible 1RM (overreaching dip)
  fatWeight: 0.42,         // current fatigue erodes usable load (the MRV sawtooth)
  capFitGain: 0.30,        // work capacity grows up to +30% as tissue accrues
  // ── recovery coupling: recovery quality stretches trace CLEARANCE (not deposit) ──
  tauStretch: 0.5,         // worst-case (recovery_q=0) clearance is (1+tauStretch)× slower
  depStressGain: 0.0,      // OPTIONAL acute-stress deposit multiplier; DISABLED (breaks currency)
  recovery_q: 1.0,         // weekly recovery quality 0..1 (scalar or per-week array); 1 = neutral
  stress_acute: 0.0,       // optional acute-stress input (scalar or per-week array); 0 = none
  // accommodation (repeated-bout): stimulus loses potency the longer a phase
  // persists; resets when the phase (stimulus) changes. Coarse macro proxy —
  // full exercise-level habituation lives in the micro engine / variety.
  accomDecay: 0.05, accomFloor: 0.6,
  // a maintenance load floor so usable capacity never collapses to zero.
  maintFrac: 0.20,
  // volume landmarks (sets / muscle / wk) — display floors for the sets view.
  mev: 10, mv: 6,
  // mesocycle block = `blockBuild` build weeks + 1 deload week.
  blockBuild: 3, peakWeeks: 3,
  // BUDGET waves — how much of the recoverable load to spend each week (the periodization
  // overlay). Volume itself is NOT set here; it falls out of budget ÷ cost(optimal I). The
  // within-block build ramp is PER-PHASE (phasePlan.{hyp,str}.buildLo/buildHi — accumulate vs taper).
  deloadFrac: 0.34,               // deload week
  bridgeFrac: 0.34,               // bridge on-ramp: a LOW-volume acclimation budget that fades
  peakHi: 0.58, peakLo: 0.10,     // peaking taper (shed load → fatigue clears → E peaks at the meet)
  // ── weekly INTENSITY wave + realization (decorates the block's solved I*, doesn't replace it) ──
  // Build weeks oscillate ±waveAmp around I* (lighter→heavier), so block-mean intensity stays ≈ I*;
  // amplitude grows toward peaking. A programmed ceiling caps the line below a true max, and the
  // final `realizationWeeks` descend toward opener-level (realizationFloor) — the taper INTO the meet.
  waveAmpBridge: 0.015, waveAmpHyp: 0.020, waveAmpStrength: 0.035, waveAmpPeaking: 0.040,
  waveShape: 'ramp',              // 'ramp' (linear lighter→heavier) | 'cosine' (rounded humps)
  intensityCap: 0.96,             // programmed weekly %1RM ceiling (the meet attempt itself is exempt)
  deloadIntensityDrop: 0.06,      // deload trough below I* (deepened from 0.04 so it renders)
  realizationWeeks: 2,            // final weeks that DESCEND into the meet (the back-off taper)
  realizationFloor: 0.82,         // opener-level %1RM at the meet week (below the peak band, by design)
  // per-phase VOLUME dial — scales that phase's fatigue budget (→ sets), with the surplus
  // feeding fatigue so the goal-dependent payoff shows in the strength state. Default values
  // shape the LOAD bars into the periodization inverse arc: bridge on-ramp → hypertrophy volume
  // PEAK → strength step-down → peaking trough (not purely cosmetic — hyp volume also banks tissue).
  volMult: { bridge: 1, hypertrophy: 1.15, strength: 0.78, peak: 0.65 },
  // Emergent block COUNT per phase = round(base + span · recoverability), clamped
  // to [1..max]/[2..max]. Recoverability sets how many mesocycles you can
  // productively accumulate before the phase must turn over.
  hypBlocksBase: 0.7, hypBlocksSpan: 3.2, maxHypBlocks: 4,
  strBlocksBase: 1.6, strBlocksSpan: 3.4, maxStrBlocks: 5,
  // heavy-exposures currency (top sets / lift / wk)
  expThreshold: 0.55, expMax: 9,
}

// ─── small helpers ───
export function trainingCount(weekdays) {
  return (weekdays || DEFAULT_WEEKDAYS).reduce((a, d) => a + (d ? 1 : 0), 0)
}
const WEEK_PATTERNS = { 2: [1, 0, 0, 1, 0, 0, 0], 3: [1, 1, 0, 1, 0, 0, 0], 4: [1, 1, 0, 1, 1, 0, 0], 5: [1, 1, 0, 1, 1, 1, 0], 6: [1, 1, 1, 0, 1, 1, 1] }
export function weekPattern(trainingDays) {
  const n = clamp(Math.round(trainingDays), 1, 7)
  return WEEK_PATTERNS[n] || Array.from({ length: 7 }, (_, i) => (i < n ? 1 : 0))
}
// More rest → higher recoverable-volume ceiling.
export function respirationScale(offDays) { return clamp(0.82 + 0.06 * offDays, 0.82, 1.12) }
// Heavy exposures (top sets / lift / wk) from intensity.
export function heavyExposures(I, cfg = DEFAULT_PROGRAM) {
  return clamp((I - cfg.expThreshold) / (1 - cfg.expThreshold), 0, 1) * cfg.expMax
}

// ─── stimulus / cost / the per-block intensity optimiser ───
// Per-set fatigue cost (convex in %1RM) and the two per-set stimulus channels.
const costAt = (cfg, I) => Math.exp(cfg.costK * (I - cfg.costRef))
const stimHyp = (cfg, I) => { const z = (I - cfg.hypPeak) / cfg.hypWidth; return Math.exp(-z * z) }
const stimStr = (cfg, I) => Math.pow(clamp((I - cfg.strThresh) / (1 - cfg.strThresh), 0, 1), cfg.strExp)
// The two optimiser targets: efficiency (stimulus per unit fatigue — peaks at a moderate
// %1RM, what hypertrophy wants) and specificity (proximity to the competition load with
// fatigue discounted — peaks near 1RM, what peaking demands).
const effObj = (cfg, I) => stimHyp(cfg, I) / costAt(cfg, I)
const specObj = (cfg, I) => stimStr(cfg, I) / Math.pow(costAt(cfg, I), cfg.specAlpha)
// Block intensity = argmax over the feasible band [lo,hi] of the goal-blended objective.
// Each target is normalised over the band so the blend is scale-free; as the goal g rises
// the single optimum slides smoothly from moderate (efficiency) to maximal (specificity).
function optimalIntensity(cfg, g, lo, hi) {
  let me = 1e-9, ms = 1e-9
  for (let I = lo; I <= hi + 1e-9; I += 0.005) { me = Math.max(me, effObj(cfg, I)); ms = Math.max(ms, specObj(cfg, I)) }
  let bestI = lo, best = -Infinity
  for (let I = lo; I <= hi + 1e-9; I += 0.005) {
    const o = (1 - g) * (effObj(cfg, I) / me) + g * (specObj(cfg, I) / ms)
    if (o > best) { best = o; bestI = I }
  }
  return bestI
}

// ─── weekly intensity wave ───
// Decorates the block's solved intensity `Ib` with a within-block oscillation (so the line
// undulates instead of stepping flat per block) without moving the block mean. Precedence:
// realization taper > deload trough > normal build-week ramp. `weeksUntilMeet` counts down to 0
// on the meet week; `Infinity` for non-terminal weeks. Programmed work is capped at intensityCap.
const WAVE_AMP = { bridge: 'waveAmpBridge', hypertrophy: 'waveAmpHyp', strength: 'waveAmpStrength', peak: 'waveAmpPeaking' }
function weeklyIntensity(cfg, { Ib, role, weekInBlock, buildWeeks, isDeload, weeksUntilMeet, riLo, riHi }) {
  const cap = Math.min(riHi, cfg.intensityCap != null ? cfg.intensityCap : 1)
  const rzw = Math.round(cfg.realizationWeeks || 0)
  if (rzw > 0 && weeksUntilMeet < rzw) {
    const k = weeksUntilMeet / rzw                       // 1 at taper start → 0 at the meet week
    // descend from Ib toward opener-level; allowed BELOW riLo (openers sit under the working band)
    return clamp(cfg.realizationFloor + (Ib - cfg.realizationFloor) * k, 0, cap)
  }
  if (isDeload) return clamp(Ib - (cfg.deloadIntensityDrop || 0), riLo, cap)
  const amp = cfg[WAVE_AMP[role]] || 0
  const rampPos = buildWeeks > 1 ? weekInBlock / (buildWeeks - 1) : 0.5    // 0..1 across the block
  const offset = cfg.waveShape === 'cosine' ? amp * -Math.cos(Math.PI * rampPos) : amp * (2 * rampPos - 1)
  return clamp(Ib + offset, riLo, cap)
}

// ─── the simulation ───
// Each BLOCK solves for the working intensity that best serves its GOAL; volume is not a
// free knob — it falls out of the shared fatigue budget at that intensity (sets =
// load / cost(I)). So intensity and volume are two readouts of one budget, and the goal
// slides the program along the volume↔intensity frontier. Stimulus feeds two states:
// tissue H (volume-led) raises the ceiling + capacity; potential P (intensity-led) climbs
// toward it; fatigue F masks E and erodes usable load. (See docs/macro-volume-model.md.)
export function simulateProgram(cfg = DEFAULT_PROGRAM) {
  const recov = clamp(cfg.recoverability != null ? cfg.recoverability : 0.5, 0, 1)
  const pp = cfg.phasePlan || PHASE_PLAN
  const offDays = 7 - Math.max(1, trainingCount(cfg.weekdays))
  const respiration = respirationScale(offDays)
  const hypBlocks = clamp(Math.round(cfg.hypBlocksBase + cfg.hypBlocksSpan * recov), 1, cfg.maxHypBlocks)
  const strBlocks = clamp(Math.round(cfg.strBlocksBase + cfg.strBlocksSpan * recov), 2, cfg.maxStrBlocks)
  const fatToLoad = cfg.fatToLoad != null ? cfg.fatToLoad : 1 - Math.exp(-7 / (cfg.fatTauFast || 12))
  const Cmax = cfg.base1RM * (1 + cfg.ceilingGainMax * recov)    // genetic/cycle ceiling (at full tissue)
  const baseCap = cfg.recoverableFatigue * respiration
  const maintLoad = cfg.maintFrac * baseCap
  // Weekly recovery quality / acute stress: scalar (all weeks) or per-week array; defaults inert.
  const perWeek = (v, i, dflt) => (Array.isArray(v) ? (v[Math.min(i, v.length - 1)] ?? dflt) : (v ?? dflt))

  const weeks = []
  let P = cfg.base1RM   // strength POTENTIAL — climbs toward the (tissue-raised) ceiling
  let H = 0             // TISSUE 0..1 — volume-led; raises the ceiling + work capacity
  let Ffast = 0         // FATIGUE — fast trace (metabolic/systemic, clears in ~1–2 wk)
  let Fslow = 0         // FATIGUE — slow trace (neural/connective, lingers for weeks)
  let weekIdx = 0       // simulated-week counter (indexes per-week recovery_q / stress)
  let lastRole = null, samePhase = 0

  // Record one week given the SOLVED intensity `I` and a budget fraction (how much of the
  // recoverable load to spend — the build/deload/taper overlay). Advances the state.
  const pushWeek = (role, I, budgetFrac, rir, deload) => {
    // accommodation: stimulus potency decays within a phase, resets on a new one
    if (role !== lastRole) { samePhase = 0; lastRole = role }
    const r = clamp(1 - cfg.accomDecay * samePhase, cfg.accomFloor, 1)
    samePhase += 1

    const volMult = (cfg.volMult && cfg.volMult[role] != null) ? cfg.volMult[role] : 1
    // tissue raises BOTH the ceiling (neuralFrac is reachable from skill alone) and capacity
    const ceiling = cfg.base1RM * (1 + cfg.ceilingGainMax * recov * (cfg.neuralFrac + (1 - cfg.neuralFrac) * H))
    const capacity = baseCap * (1 + cfg.capFitGain * H)
    // usable (gates load + is the systemic-MRV readout) reflects fatigue CARRIED INTO the week
    // (pre-deposit); the volume dial scales it; overreaching feeds fatigue → suppressed E.
    const FcapPre = fatToLoad * (cfg.fastCapW * Ffast + cfg.slowCapW * Fslow)
    const usableLoad = Math.max(maintLoad, capacity - cfg.fatWeight * FcapPre) * volMult
    const load = clamp(budgetFrac * usableLoad, 0, usableLoad)
    const k = costAt(cfg, I)
    const sets = load / k

    // two-channel stimulus → tissue (saturating) + potential (logistic toward the ceiling)
    const Shyp = sets * stimHyp(cfg, I) * r
    const Sstr = sets * stimStr(cfg, I) * r
    H = clamp(H + cfg.tissueRate * (Shyp / cfg.refStim) * (1 - H), 0, 1)
    const strStim = Sstr / cfg.refStim
    P = P + cfg.strRate * strStim * Math.max(0, ceiling - P)
    // detrain: sub-maintenance specific stimulus (a too-long taper) sheds P toward base1RM.
    // HEAVY work (I ≥ detrainExemptI) is specific strength stimulus that maintains P even at
    // minimal volume (heavy singles hold a 1RM), so it's exempt — only genuinely light/low work
    // detrains. This keeps the realization (heavy openers) from over-shedding P, while a deep or
    // over-long taper (many sub-threshold weeks) still loses fitness → the interior taper optimum.
    const detrainDeficit = I >= (cfg.detrainExemptI != null ? cfg.detrainExemptI : 0.97)
      ? 0 : Math.max(0, (cfg.detrainMaintStim || 0) - strStim)
    P -= (cfg.detrainRate || 0) * detrainDeficit * Math.max(0, P - cfg.base1RM)

    // ── fatigue: split the SAME load into two traces by intensity (currency conserved),
    //    recovery quality stretches clearance (recovery_q=1 → no stretch) ──
    const slowFrac = cfg.slowFracMax * Math.pow(clamp((I - cfg.slowThresh) / (1 - cfg.slowThresh), 0, 1), cfg.slowExp)
    const depMult = 1 + cfg.depStressGain * perWeek(cfg.stress_acute, weekIdx, 0)   // OPTIONAL, off by default
    const stretch = 1 + cfg.tauStretch * (1 - clamp(perWeek(cfg.recovery_q, weekIdx, 1), 0, 1))
    Ffast = Ffast * Math.exp(-7 / (cfg.fatTauFast * stretch)) + load * (1 - slowFrac) * depMult
    Fslow = Fslow * Math.exp(-7 / (cfg.fatTauSlow * stretch)) + load * slowFrac * depMult
    // expression reflects fatigue INCLUDING this week's deposit; neural (slow) masks more
    const Fexpr = fatToLoad * (cfg.fastMaskW * Ffast + cfg.slowMaskW * Fslow)
    const fatigue = Ffast + Fslow                  // raw trace sum (readout; consume steps scale by fatToLoad)
    const E = P - cfg.fatMask * Fexpr              // expressible 1RM (overreaching dip / taper rebound)
    weekIdx += 1
    weeks.push({
      role, type: pp[role].type, intensity: I, rir,
      load, loadCapacity: capacity, loadUsable: usableLoad, fatigue, fatigueFast: Ffast, fatigueSlow: Fslow,
      potential: P, strength: E, ceiling, tissue: H, responsiveness: r,
      volume: sets, baseline: capacity / k, usable: usableLoad / k,
      mev: cfg.mev, mv: cfg.mv,
      exposures: heavyExposures(I, cfg), deload: !!deload,
    })
    return load
  }

  // effort (RIR) waves down through a block; the block's intensity is the solved optimum.
  const blockRIR = (plan, f) => plan.rirStart - (plan.rirStart - plan.rirEnd) * f
  // within-block volume budget ramp, PER PHASE: lo→hi across build weeks (lo<hi accumulates up
  // for hypertrophy; lo>hi tapers down for strength intensification).
  const buildFrac = (plan, b, nb) => lerp(plan.buildLo != null ? plan.buildLo : 0.8, plan.buildHi != null ? plan.buildHi : 1.0, (b + 1) / nb)
  const blockIntensity = (plan, blkInPhase) => {
    const g = clamp((plan.g != null ? plan.g : 0.5) + (plan.gCreep || 0) * blkInPhase, 0, 1)
    return optimalIntensity(cfg, g, plan.riLo, plan.riHi)
  }
  const wI = (Ib, role, plan, weekInBlock, buildWeeks, isDeload, weeksUntilMeet = Infinity) =>
    weeklyIntensity(cfg, { Ib, role, weekInBlock, buildWeeks, isDeload, weeksUntilMeet, riLo: plan.riLo, riHi: plan.riHi })
  const runBlock = (role, blk) => {
    const plan = pp[role]
    const nb = cfg.blockBuild
    const Ib = blockIntensity(plan, blk)
    // build weeks: intensity waves lighter→heavier around Ib (block mean stays ≈ Ib); volume
    // budget ramps per-phase (hypertrophy accumulates up, strength tapers down)
    for (let b = 0; b < nb; b++) pushWeek(role, wI(Ib, role, plan, b, nb, false), buildFrac(plan, b, nb), blockRIR(plan, (b + 1) / nb), false)
    pushWeek(role, wI(Ib, role, plan, nb - 1, nb, true), cfg.deloadFrac, plan.rirStart + 1, true)  // deload trough
  }

  // 1) BRIDGE — acclimation on-ramp: low volume that fades; intensity eases in gently.
  if (cfg.bridgeEnabled) {
    const plan = pp.bridge
    const bw = clamp(Math.round(cfg.bridgeWeeks), 1, 12)
    for (let w = 0; w < bw; w++) {
      const t = bw > 1 ? w / (bw - 1) : 0.3
      const shape = clamp(1 - Math.pow((t - 0.3) / 0.7, 2) * 0.55, 0.45, 1) // volume peaks ~⅓, fades
      const I = clamp(plan.riLo + (plan.riHi - plan.riLo) * t, 0, 1)
      pushWeek('bridge', I, cfg.bridgeFrac * shape, blockRIR(plan, t), false)
    }
  }

  // 2) HYPERTROPHY — accumulation blocks: high volume at the efficiency-optimal moderate
  //    %1RM; tissue accrues → ceiling + capacity rise (the "bank" for later strength).
  for (let blk = 0; blk < hypBlocks; blk++) runBlock('hypertrophy', blk)

  // 3) STRENGTH — intensification blocks: goal creep climbs the intensity, so cost rises
  //    and volume collapses; P chases the raised ceiling.
  for (let blk = 0; blk < strBlocks; blk++) runBlock('strength', blk)

  // 4) PEAK — taper: a capped intensity hump, then the final `realizationWeeks` DESCEND toward
  //    opener level (the back-off into the meet) while volume sheds. Fatigue clears faster than P
  //    decays → E supercompensates at the meet (the achieved 1RM is E, not the programmed weeklyI).
  {
    const plan = pp.peak
    const Ib = blockIntensity(plan, 0)
    const n = Math.max(1, Math.round(cfg.peakWeeks))
    for (let i = 0; i < n; i++) {
      const f = n > 1 ? i / (n - 1) : 0
      const meet = i === n - 1
      const I = wI(Ib, 'peak', plan, i, n, false, n - 1 - i)   // weeksUntilMeet = n-1-i → realization taper
      pushWeek('peak', I, lerp(cfg.peakHi, cfg.peakLo, f), blockRIR(plan, f), meet)
    }
  }

  // group contiguous same-role weeks into phases + per-week indices
  const phases = []
  let cur = null
  weeks.forEach((wk, gi) => {
    if (!cur || cur.role !== wk.role) {
      const meta = PHASE_TYPES[wk.type] || PHASE_TYPES.Hypertrophy
      cur = { index: phases.length, role: wk.role, type: wk.type, name: wk.type, short: meta.short, color: meta.color, weeks: 0, d0: gi * 7, d1: gi * 7 }
      phases.push(cur)
    }
    wk.phaseIndex = cur.index
    wk.weekInPhase = cur.weeks
    cur.weeks += 1
    cur.d1 = (gi + 1) * 7
  })
  weeks.forEach((wk) => { wk.phaseWeeks = phases[wk.phaseIndex].weeks })

  return { weeks, phases, totalDays: weeks.length * DAYS_PER_WEEK, offDays, trainingDays: 7 - offDays, ceiling: Cmax }
}

// ─── chart/UI view of the simulation ───
// One bar PER WEEK (the macro chart is weekly, not per-session). Each bar
// carries every currency so the chart can switch between them:
//   load (headline) · sets/muscle · top sets/lift, plus the capacity/usable
//   landmark lines in both load and set units.
export function buildProgram(cfg = DEFAULT_PROGRAM) {
  const sim = simulateProgram(cfg)
  const Cmax = sim.ceiling || cfg.base1RM
  let maxMrv = 1, maxLoad = 1
  const bars = sim.weeks.map((wk, gi) => {
    // sets axis scaled off non-bridge weeks (bridge's light work inflates the count)
    if (wk.role !== 'bridge' && wk.baseline > maxMrv) maxMrv = wk.baseline
    if (wk.loadCapacity > maxLoad) maxLoad = wk.loadCapacity
    return {
      phase: wk.type, color: PHASE_TYPES[wk.type].color, day: gi * 7 + 3.5,
      load: wk.load, loadCapacity: wk.loadCapacity, loadUsable: wk.loadUsable,
      fatigue: wk.fatigue, fatigueFast: wk.fatigueFast, fatigueSlow: wk.fatigueSlow,
      sets: wk.volume, exposures: wk.exposures,
      microMRV: wk.baseline, usableMRV: wk.usable, mev: wk.mev, mv: wk.mv,
      // strength state (right %-axis): potential P, expressible E and the tissue-raised
      // ceiling, all as % of the genetic ceiling Cmax — so the climb + rising ceiling show.
      rir: wk.rir, strength: wk.strength, potential: wk.potential, ceiling: wk.ceiling, tissue: wk.tissue,
      strengthPct: clamp((wk.strength / Cmax) * 100, 0, 100),
      potentialPct: clamp((wk.potential / Cmax) * 100, 0, 100),
      ceilingPct: clamp((wk.ceiling / Cmax) * 100, 0, 100),
      tissuePct: clamp((wk.tissue || 0) * 100, 0, 100),
      deload: wk.deload,
    }
  })

  // one relative-intensity sample per week (chart smooths between); 0..1 → %1RM
  const intensity = sim.weeks.map((wk, gi) => ({ day: gi * 7 + 3.5, t: (gi + 0.5) / sim.weeks.length, value: clamp(wk.intensity, 0, 1) }))

  return { ...sim, bars, intensity, maxMrv, maxLoad, maxExposures: cfg.expMax, ceiling: sim.ceiling, config: cfg }
}

// Macro hand-off for a single day (consumed by the micro engine).
//   intensity = relative intensity (%1RM, bounded) · rir = reps-in-reserve ·
//   strength = expressible 1RM (planned; readiness perturbs it at runtime) ·
//   barWeight = intensity × strength (the absolute working load).
export function dayHandoff(program, day) {
  const gi = clamp(Math.floor(day / DAYS_PER_WEEK), 0, program.weeks.length - 1)
  const wk = program.weeks[gi]
  const ph = program.phases[wk.phaseIndex]
  return {
    phase: wk.type, short: ph.short, color: ph.color, role: wk.role,
    regime: wk.type.toLowerCase(),
    blockIndex: wk.phaseIndex, intensity: wk.intensity, rir: wk.rir,
    load: clamp(wk.load / (wk.loadCapacity || 1), 0, 1), // week fullness vs capacity
    fatigue: wk.fatigue,
    strength: wk.strength, potential: wk.potential, ceiling: wk.ceiling, tissue: wk.tissue,
    strengthPct: clamp((wk.strength / (program.ceiling || wk.ceiling)) * 100, 0, 100),
    barWeight: wk.intensity * wk.strength,             // absolute working load (relInt × E)
    mev: Math.round(wk.mev), mrv: Math.round(wk.usable), weeklySets: wk.volume,
    weekInPhase: wk.weekInPhase, weeks: wk.phaseWeeks,
    deload: wk.deload, model: 'sim',
    sessionsPerWeek: program.trainingDays, trainingDays: program.trainingDays, offDays: program.offDays,
  }
}
export function programForDay(day, cfg = DEFAULT_PROGRAM) { return dayHandoff(buildProgram(cfg), day) }

// The phase a day falls in (from a built program, or by building one).
export function phaseForDay(day, programOrCfg) {
  const program = programOrCfg && programOrCfg.weeks ? programOrCfg : buildProgram(programOrCfg)
  const gi = clamp(Math.floor(day / DAYS_PER_WEEK), 0, program.weeks.length - 1)
  return program.phases[program.weeks[gi].phaseIndex]
}

export function blocksTotalDays(cfg = DEFAULT_PROGRAM) { return simulateProgram(cfg).totalDays }

// Per-lift load modulation (keeps the lift filter on the chart meaningful).
export function liftFactor(lift, i) {
  if (!lift || lift === 'all') return 1
  const seed = lift === 'squat' ? 1.3 : lift === 'bench' ? 2.1 : 0.7
  return Math.max(0.4, Math.min(1.15, 0.78 + 0.32 * Math.sin(i * seed)))
}

// ─── Tunable-parameter access (for the DB-backed plan-debug screen) ───
// Dotted-path get/set so scalars, nested dials (`volMult.strength`) and phase
// bands (`phasePlan.bridge.riLo`) are all addressable by one string key.
export function getParam(cfg, key) {
  return key.split('.').reduce((o, k) => (o == null ? undefined : o[k]), cfg)
}
export function setParam(cfg, key, value) {
  const parts = key.split('.'); const last = parts.pop()
  let o = cfg
  for (const k of parts) { if (o[k] == null) o[k] = {}; o = o[k] }
  o[last] = value
  return cfg
}
// A deep, mutation-safe clone of the default config (the DB seed / edit base).
export function cloneDefaultProgram() { return JSON.parse(JSON.stringify(DEFAULT_PROGRAM)) }

// The full set of constants the debug screen exposes, grouped. Every `key` is a
// getParam/setParam path into the program config.
// `omit` drops knobs that are inert for a phase: the BRIDGE uses a hand-rolled
// linear riLo→riHi ramp (no SFR optimiser), so its goal `g`/`gCreep` never apply;
// the PEAK is always a single block, so its per-block `gCreep` can never accrue.
// Each phase card holds EVERY variable specific to that phase — the feasible band +
// RIR, plus its volume dial, budget/build shape and intensity wave (passed as `extra`).
// Cross-phase knobs (deload, global caps, the optimiser/fatigue/capacity models) stay
// in their own global groups above.
const PHASE_BAND = (role, name, omit = [], extra = []) => ({ group: `Phase — ${name}`, accent: (PHASE_TYPES[name] || {}).color, params: [
  { key: `phasePlan.${role}.riLo`, label: 'Feasible %1RM — low', min: 0.1, max: 0.95, step: 0.01 },
  { key: `phasePlan.${role}.riHi`, label: 'Feasible %1RM — high', min: 0.4, max: 1.0, step: 0.01 },
  { key: `phasePlan.${role}.g`, label: 'Goal (0 size · 1 strength)', min: 0, max: 1, step: 0.02 },
  { key: `phasePlan.${role}.gCreep`, label: 'Goal creep / block', min: 0, max: 0.15, step: 0.01 },
  { key: `phasePlan.${role}.rirStart`, label: 'RIR start', min: 0, max: 6, step: 0.5 },
  { key: `phasePlan.${role}.rirEnd`, label: 'RIR end', min: 0, max: 6, step: 0.5 },
].filter((p) => !omit.includes(p.key.split('.').pop())).concat(extra) })
export const PROGRAM_PARAMS = [
  { group: 'Recovery & capacity', params: [
    { key: 'recoverableFatigue', label: 'Recoverable fatigue (base load)', min: 30, max: 100, step: 1, int: true },
    { key: 'maintFrac', label: 'Maintenance floor (× capacity)', min: 0.05, max: 0.5, step: 0.01 },
    { key: 'capFitGain', label: 'Capacity gain from tissue', min: 0, max: 0.6, step: 0.01 },
  ] },
  { group: 'Intensity → sets cost', params: [
    { key: 'costK', label: 'Cost steepness (k)', min: 1, max: 9, step: 0.1 },
    { key: 'costRef', label: 'Cost reference (%1RM)', min: 0.3, max: 0.7, step: 0.01 },
  ] },
  { group: 'Stimulus & goal optimiser', params: [
    { key: 'hypPeak', label: 'Hypertrophy stimulus peak (%1RM)', min: 0.5, max: 0.85, step: 0.01 },
    { key: 'hypWidth', label: 'Hypertrophy band width', min: 0.1, max: 0.4, step: 0.01 },
    { key: 'strThresh', label: 'Strength specificity onset (%1RM)', min: 0.3, max: 0.7, step: 0.01 },
    { key: 'strExp', label: 'Specificity steepness', min: 1, max: 4, step: 0.1 },
    { key: 'specAlpha', label: 'Specificity fatigue discount (α)', min: 0.3, max: 1, step: 0.05 },
  ] },
  { group: 'Strength state (two-channel)', params: [
    { key: 'base1RM', label: 'Base 1RM (reference)', min: 50, max: 200, step: 1, int: true },
    { key: 'ceilingGainMax', label: 'Ceiling gain (max, × recov)', min: 0.05, max: 0.6, step: 0.01 },
    { key: 'neuralFrac', label: 'Ceiling from skill alone', min: 0.1, max: 0.7, step: 0.05 },
    { key: 'tissueRate', label: 'Tissue gain (volume → ceiling)', min: 0.005, max: 0.06, step: 0.005 },
    { key: 'strRate', label: 'Strength gain (intensity → P)', min: 0.05, max: 0.5, step: 0.01 },
    { key: 'refStim', label: 'Stimulus normaliser', min: 3, max: 12, step: 0.5 },
    { key: 'detrainMaintStim', label: 'Detrain: maintenance stimulus', min: 0, max: 0.5, step: 0.01 },
    { key: 'detrainRate', label: 'Detrain: shed rate (long taper)', min: 0, max: 3, step: 0.1 },
    { key: 'detrainExemptI', label: 'Detrain: heavy-work exempt (%1RM)', min: 0.7, max: 1, step: 0.01 },
  ] },
  { group: 'Fatigue (two-trace + recovery)', params: [
    { key: 'fatTauFast', label: 'Fast trace τ (days)', min: 4, max: 24, step: 1, int: true },
    { key: 'fatTauSlow', label: 'Slow trace τ (days)', min: 10, max: 40, step: 1, int: true },
    { key: 'slowThresh', label: 'Slow fatigue onset (%1RM)', min: 0.5, max: 0.9, step: 0.01 },
    { key: 'slowFracMax', label: 'Slow fraction near 1RM', min: 0, max: 0.8, step: 0.05 },
    { key: 'slowExp', label: 'Slow-fraction ramp steepness', min: 1, max: 3, step: 0.1 },
    { key: 'slowMaskW', label: 'Slow masks expression (×)', min: 0.5, max: 2, step: 0.05 },
    { key: 'slowCapW', label: 'Slow erodes capacity (×)', min: 0.5, max: 2, step: 0.05 },
    { key: 'fatToLoad', label: 'Trace → load-unit scale', min: 0.2, max: 0.7, step: 0.01 },
    { key: 'fatMask', label: 'Fatigue masks strength', min: 0, max: 1, step: 0.02 },
    { key: 'fatWeight', label: 'Fatigue erodes usable load', min: 0, max: 1, step: 0.02 },
    { key: 'tauStretch', label: 'Poor-recovery clearance stretch', min: 0, max: 1, step: 0.05 },
  ] },
  { group: 'Accommodation', params: [
    { key: 'accomDecay', label: 'Stimulus decay / week', min: 0, max: 0.2, step: 0.01 },
    { key: 'accomFloor', label: 'Min responsiveness', min: 0.3, max: 1, step: 0.05 },
  ] },
  { group: 'Volume landmarks (sets)', params: [
    { key: 'mev', label: 'MEV', min: 4, max: 20, step: 1, int: true },
    { key: 'mv', label: 'MV', min: 2, max: 12, step: 1, int: true },
  ] },
  { group: 'Mesocycle blocks', params: [
    { key: 'blockBuild', label: 'Build weeks / block', min: 2, max: 5, step: 1, int: true },
    { key: 'peakWeeks', label: 'Peak / taper weeks', min: 1, max: 5, step: 1, int: true },
    { key: 'hypBlocksBase', label: 'Hypertrophy blocks — base', min: 0, max: 3, step: 0.1 },
    { key: 'hypBlocksSpan', label: 'Hypertrophy blocks — span', min: 0, max: 5, step: 0.1 },
    { key: 'maxHypBlocks', label: 'Hypertrophy blocks — max', min: 1, max: 6, step: 1, int: true },
    { key: 'strBlocksBase', label: 'Strength blocks — base', min: 0, max: 4, step: 0.1 },
    { key: 'strBlocksSpan', label: 'Strength blocks — span', min: 0, max: 5, step: 0.1 },
    { key: 'maxStrBlocks', label: 'Strength blocks — max', min: 1, max: 7, step: 1, int: true },
  ] },
  { group: 'Deload & intensity caps', params: [
    { key: 'deloadFrac', label: 'Deload week (× usable load)', min: 0.1, max: 0.6, step: 0.02 },
    { key: 'deloadIntensityDrop', label: 'Deload intensity drop', min: 0, max: 0.12, step: 0.01 },
    { key: 'intensityCap', label: 'Programmed %1RM ceiling', min: 0.85, max: 1.0, step: 0.01 },
  ] },
  // Each phase card carries ALL of that phase's own variables (band/RIR + volume dial,
  // budget/build shape, intensity wave) via `extra`. NOTE the within-block build ramp is
  // capped at 1.0 (load = clamp(buildFrac·usable, 0, usable) flattens buildFrac > 1).
  // Bridge uses a hand-rolled linear riLo→riHi ramp (no SFR goal `g`, no weekly wave).
  PHASE_BAND('bridge', 'Bridge', ['g', 'gCreep'], [
    { key: 'volMult.bridge', label: 'Phase volume (×)', min: 0.4, max: 1.8, step: 0.05 },
    { key: 'bridgeFrac', label: 'On-ramp budget (× usable)', min: 0.1, max: 0.7, step: 0.02 },
  ]),
  PHASE_BAND('hypertrophy', 'Hypertrophy', [], [
    { key: 'volMult.hypertrophy', label: 'Phase volume (×)', min: 0.4, max: 1.8, step: 0.05 },
    { key: 'phasePlan.hypertrophy.buildLo', label: 'Build wk1 (× usable)', min: 0.4, max: 1.0, step: 0.02 },
    { key: 'phasePlan.hypertrophy.buildHi', label: 'Build last wk (× usable)', min: 0.4, max: 1.0, step: 0.02 },
    { key: 'waveAmpHyp', label: 'Intensity wave amplitude', min: 0, max: 0.08, step: 0.005 },
  ]),
  PHASE_BAND('strength', 'Strength', [], [
    { key: 'volMult.strength', label: 'Phase volume (×)', min: 0.4, max: 1.8, step: 0.05 },
    { key: 'phasePlan.strength.buildLo', label: 'Build wk1 (× usable)', min: 0.4, max: 1.0, step: 0.02 },
    { key: 'phasePlan.strength.buildHi', label: 'Build last wk (× usable)', min: 0.4, max: 1.0, step: 0.02 },
    { key: 'waveAmpStrength', label: 'Intensity wave amplitude', min: 0, max: 0.08, step: 0.005 },
  ]),
  PHASE_BAND('peak', 'Peaking', ['gCreep'], [
    { key: 'volMult.peak', label: 'Phase volume (×)', min: 0.4, max: 1.8, step: 0.05 },
    { key: 'peakHi', label: 'Start budget (× usable)', min: 0.3, max: 0.9, step: 0.02 },
    { key: 'peakLo', label: 'Meet-week budget (× usable)', min: 0.05, max: 0.4, step: 0.02 },
    { key: 'waveAmpPeaking', label: 'Intensity wave amplitude', min: 0, max: 0.08, step: 0.005 },
    { key: 'realizationWeeks', label: 'Realization weeks (into meet)', min: 0, max: 4, step: 1, int: true },
    { key: 'realizationFloor', label: 'Realization floor (%1RM)', min: 0.7, max: 0.95, step: 0.01 },
  ]),
  { group: 'Heavy exposures', params: [
    { key: 'expThreshold', label: 'Exposure threshold (%1RM)', min: 0.4, max: 0.8, step: 0.01 },
    { key: 'expMax', label: 'Exposure max (top sets)', min: 4, max: 14, step: 1, int: true },
  ] },
]
