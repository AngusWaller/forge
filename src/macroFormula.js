// ============================================================
// MACRO MASTER FORMULA — the new template-based program engine.
//
// Replaces program.js's forward fitness–fatigue SIMULATION as the source of the
// PRESCRIPTION (program.js is demoted to a chart "observer"; see
// docs/macro-rewrite-resolved-handoff-v2.md). The inversion:
//
//   • VOLUME is a first-class AUTHORED quantity — a template shape L(phase,t) ∈ [0,1]
//     interpolating each muscle between its MEV and a fatigue-compressed MRV. It has
//     exactly two inbound edges: the template and F_slow (via MRV_eff). Nothing else.
//   • EFFORT is authored too (reps + RIR wave). INTENSITY (%1RM) is DERIVED from
//     reps+RIR via Brzycki — decision C3.b (effort-primary). This makes RIR valid by
//     construction (no negative-RIR), yields physiologically calibrated weights
//     (4 reps @ RIR 0 → ~92% = a real 4RM), and keeps volume⊥intensity so the
//     cross-block correlation flip is emergent, never enforced.
//
// Volume and intensity are SIBLINGS on a shared phase clock — neither reads the
// other. That independence is what reproduces the Juggernaut signature: the same
// rises-then-dips intensity wave yields +corr against an ascending volume block and
// ~0/− against a descending one.
//
// Validated (scratchpad/validate.mjs → master-formula §9): volume R² 0.99/1.00/0.99/
// 0.99; correlation-flip signs Bridge − / Hyp + / Strength ≈0 / Peak +; flat-on-hyp
// negative control R² ≈ 0.
//
// Pure + deterministic. F_slow defaults to 0 (pure preset template); wire the
// observer's slow trace in later to bend MRV_eff under accumulated fatigue.
// ============================================================

const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x))

// ─── volume template shape library (the central abstraction) ───
// Each returns L ∈ [0,1] for week `t` within an N-week phase. 0 = sit at MEV, 1 = push
// to (fatigue-compressed) MRV. Coefficients are in normalised L-space.
export function evalVolume(s, t, N) {
  switch (s.kind) {
    case 'lerp': {                                   // gentle monotone glide, N-week holds
      const hold = s.hold || 1
      const steps = Math.floor(t / hold)
      const tot = Math.ceil(N / hold) - 1
      return s.L0 + (s.L1 - s.L0) * steps / Math.max(tot, 1)
    }
    case 'asc_sawtooth': {                           // ramp up over build weeks, crash at deload
      const p = s.build_len + 1
      const w = Math.floor(t / p), j = t % p
      return j < s.build_len
        ? clamp(s.L_floor + (s.L_top - s.L_floor) * j / (s.build_len - 1) + (s.wave_gain || 0) * w, 0, 1)
        : s.deload_L
    }
    case 'desc_sawtooth': {                          // each wave starts high, descends to a trough
      const w = Math.floor(t / s.wave_len), j = t % s.wave_len
      return clamp((s.L_top - (s.peak_drift || 0) * w) - s.descent * j, 0, 1)
    }
    case 'taper':                                    // linear shed (peaking)
      return s.L0 + (s.L1 - s.L0) * t / Math.max(N - 1, 1)
    default:
      throw new Error(`macroFormula: unknown volume kind '${s.kind}'`)
  }
}

// Wave clock: where week t sits within its wave + whether it is a deload week. Used to
// time the EFFORT wave (deload bumps RIR up). asc_sawtooth has an explicit deload week;
// desc_sawtooth's trough (last week of the wave) is the deload; lerp/taper are wave-less.
export function wavePosition(s, t) {
  switch (s.kind) {
    case 'asc_sawtooth': {
      const p = s.build_len + 1, j = t % p
      return { w: Math.floor(t / p), j, isDeload: j >= s.build_len, buildLen: s.build_len }
    }
    case 'desc_sawtooth': {
      const j = t % s.wave_len
      return { w: Math.floor(t / s.wave_len), j, isDeload: j === s.wave_len - 1, buildLen: s.wave_len - 1 }
    }
    default:
      return { w: 0, j: t, isDeload: false, buildLen: null }
  }
}

// ─── effort + derived intensity (C3.b) ───
// Effort wave: RIR glides rirStart→rirEnd as f goes 0→1. BUILD phases fall (3→0, harder
// as the block matures); the PEAKING realization RISES (1→5: heavy but submaximal openers
// into the meet), which is what tapers derived intensity down to opener level.
export function blockRIR(rirStart, rirEnd, f) { return rirStart - (rirStart - rirEnd) * f }

// Intensity DERIVED from reps + RIR via Brzycki: n = reps to failure = reps + RIR;
// %1RM = (37 − n)/36 ≡ 1.0278 − 0.02778·n. Clamped [0,1]. This is the ONLY source of
// `intensity` — it is never authored, so it can never read volume.
export function deriveIntensity(reps, rir) { return clamp((37 - (reps + rir)) / 36, 0, 1) }

// Per-week RIR honouring the wave clock: build weeks glide rirStart→rirEnd across the
// wave; deload weeks bump effort up (rirStart+1); wave-less phases glide across the phase.
export function weekRIR(phase, t, N) {
  const { rirStart, rirEnd } = phase
  const wp = wavePosition(phase.volume, t)
  if (wp.buildLen != null) {
    if (wp.isDeload) return rirStart + 1
    const f = wp.buildLen > 1 ? wp.j / (wp.buildLen - 1) : 0
    return blockRIR(rirStart, rirEnd, f)
  }
  return blockRIR(rirStart, rirEnd, N > 1 ? t / (N - 1) : 0)
}

// ─── F_slow coupling — the one dynamic edge into volume ───
//   MRV_eff = MRV·(1 − k_f·F_slow);  V = MEV + L·(MRV_eff − MEV)
// k_f = 0 ⇒ pure preset template. F_slow is the observer's slow trace ∈ [0,1] (stubbed 0).
export function mrvEff(MRV, kF, fSlow) { return MRV * (1 - kF * clamp(fSlow, 0, 1)) }
export function volumeSets(MEV, MRVeff, L) { return MEV + L * Math.max(MRVeff - MEV, 0) }

// ─── reference template config (the new tunable program shape) ───
// One volume shape + effort band per phase, on a shared clock. Phase `name`s map to the
// micro engine's fixed regime enum (lowercased). NOTE peaking: rirStart < rirEnd — the
// realization taper. (Validated reference; intensity bands from the master doc are kept
// only as an authoring sanity reference, not prescribed — see handoff3 N1.)
export const DEFAULT_PHASES = [
  { name: 'Bridge', weeks: 8, reps: 6, rirStart: 4, rirEnd: 3,
    volume: { kind: 'lerp', L0: 0.18, L1: 0.09, hold: 2 } },
  { name: 'Hypertrophy', weeks: 8, reps: 10, rirStart: 3, rirEnd: 1,
    volume: { kind: 'asc_sawtooth', build_len: 3, waves: 2, L_floor: 0.33, L_top: 0.95, wave_gain: 0.04, deload_L: 0.04 } },
  { name: 'Strength', weeks: 16, reps: 4, rirStart: 2, rirEnd: 0,
    volume: { kind: 'desc_sawtooth', wave_len: 4, waves: 4, L_top: 0.84, descent: 0.268, peak_drift: 0.029 } },
  { name: 'Peaking', weeks: 4, reps: 2, rirStart: 1, rirEnd: 5,
    volume: { kind: 'taper', L0: 0.65, L1: 0.0 } },
]

// Per-muscle BASE landmarks (weekly sets, intermediate athlete). Scaled by experience,
// recovery_capacity and the user's plan weight (decision D1: plan weight is a multiplier
// on landmarks, not a separate distribution layer). Tunable later.
export const BASE_LANDMARKS = {
  pecs: { MEV: 8, MRV: 22 }, shoulders: { MEV: 8, MRV: 22 }, triceps: { MEV: 6, MRV: 18 },
  lats: { MEV: 10, MRV: 22 }, traps: { MEV: 6, MRV: 20 }, biceps: { MEV: 8, MRV: 20 },
  lower_back: { MEV: 6, MRV: 16 }, glutes: { MEV: 6, MRV: 16 }, hamstrings: { MEV: 6, MRV: 16 },
  quads: { MEV: 8, MRV: 20 }, calves: { MEV: 8, MRV: 18 }, tibialis: { MEV: 4, MRV: 12 },
  abs: { MEV: 6, MRV: 25 },
}

export const REFERENCE_WEIGHT = 5     // plan weight at which a muscle gets its base landmarks

export const DEFAULT_FORMULA = {
  experience_factor: 1.0,             // 0.75 / 1.0 / 1.25 (novice/int/adv)
  recovery_capacity: 1.0,             // 0.7 .. 1.3 — scales the MRV ceiling (re-homed `recoverability`)
  k_f: 0.35,                          // fatigue→ceiling compression; 0 ⇒ pure preset
  landmarks: BASE_LANDMARKS,
  phases: DEFAULT_PHASES,
}

// Per-muscle landmark scaling (D1). plan weight 0 ⇒ muscle not trained; weight scales both
// MEV and MRV equally, so the MRV/MEV ratio (hence MRV_eff > MEV) is preserved.
export function scaleLandmarks(formula, planWeights = {}) {
  const { experience_factor: ef = 1, recovery_capacity: rc = 1, landmarks = BASE_LANDMARKS } = formula
  const out = {}
  Object.keys(landmarks).forEach((m) => {
    const w = planWeights[m] != null ? planWeights[m] : REFERENCE_WEIGHT
    const mult = w / REFERENCE_WEIGHT
    out[m] = { MEV: landmarks[m].MEV * ef * mult, MRV: landmarks[m].MRV * ef * rc * mult }
  })
  return out
}

// ─── generation ───
// Per-week series for one phase: L, reps, RIR, derived intensity, deload flag.
export function generatePhase(phase) {
  const N = phase.weeks
  const out = []
  for (let t = 0; t < N; t++) {
    const L = evalVolume(phase.volume, t, N)
    const rir = weekRIR(phase, t, N)
    out.push({ t, L, reps: phase.reps, rir, intensity: deriveIntensity(phase.reps, rir), deload: wavePosition(phase.volume, t).isDeload })
  }
  return out
}

// ─── observer constants (fitness–fatigue, fed by the formula's OWN volume/intensity) ───
// The prescription is volume+intensity; these only track the strength STATE for the chart
// + the daily expressible-1RM readout, and the slow trace that compresses MRV. Calibrated
// to the legacy sim's scale (load is a primary-mover proxy, not whole-body, to match it).
const OBS = {
  base1RM: 100, ceilingGainMax: 0.32, neuralFrac: 0.35, tissueRate: 0.020, strRate: 0.22, refStim: 6,
  costK: 5.0, costRef: 0.50, hypPeak: 0.70, hypWidth: 0.20, strThresh: 0.45, strExp: 1.7,
  tauFast: 12, tauSlow: 16, slowThresh: 0.70, slowFracMax: 0.55, slowExp: 1.5,
  fastMaskW: 1.0, slowMaskW: 1.20, fatToLoad: 1 - Math.exp(-7 / 12), fatMask: 0.42,
  loadScale: 0.5,                     // brings primary-mover load into the legacy sim's fatigue range
  fNorm: 130,                         // slow-trace → [0,1] normaliser (FslowNorm = clamp(Fslow/fNorm)); peaks ~0.32
}
const PRIMARY_MOVERS = ['pecs', 'lats', 'quads', 'hamstrings', 'glutes', 'lower_back', 'shoulders']
const costAt = (I) => Math.exp(OBS.costK * (I - OBS.costRef))
const stimHyp = (I) => { const z = (I - OBS.hypPeak) / OBS.hypWidth; return Math.exp(-z * z) }
const stimStr = (I) => Math.pow(clamp((I - OBS.strThresh) / (1 - OBS.strThresh), 0, 1), OBS.strExp)
const slowFracAt = (I) => OBS.slowFracMax * Math.pow(clamp((I - OBS.slowThresh) / (1 - OBS.slowThresh), 0, 1), OBS.slowExp)

// Full program: ONE forward pass producing both the PRESCRIPTION (per-muscle weekly V_m
// from the template L over MEV→MRV_eff) and the OBSERVER strength state. The slow-fatigue
// trace is computed self-consistently and forward-causal: week t's MRV_eff uses F_slow
// accumulated from weeks 0..t-1 (the only dynamic edge into volume), then this week's load
// is deposited for the next. `fSlow` override (g)→[0,1] forces preset mode (k_f testing).
export function generateProgram(formula = DEFAULT_FORMULA, { planWeights = {}, fSlow = null } = {}) {
  const lm = scaleLandmarks(formula, planWeights)
  const kF = formula.k_f != null ? formula.k_f : 0
  const recov = clamp(formula.recovery_capacity != null ? formula.recovery_capacity : 1, 0.5, 1.5)
  const Cmax = OBS.base1RM * (1 + OBS.ceilingGainMax * (recov - 0.5))   // genetic ceiling at full tissue
  const weeks = []
  let g = 0
  let Fslow = 0, Ffast = 0, P = OBS.base1RM, H = 0   // observer state

  for (let pi = 0; pi < formula.phases.length; pi++) {
    const phase = formula.phases[pi]
    const series = generatePhase(phase)
    for (const wk of series) {
      // F_slow carried IN gates this week's volume (pre-deposit), normalised to [0,1].
      const fsNorm = fSlow ? clamp(fSlow(g), 0, 1) : clamp(Fslow / OBS.fNorm, 0, 1)
      const perMuscle = {}
      Object.keys(lm).forEach((m) => {
        const eff = mrvEff(lm[m].MRV, kF, fsNorm)
        perMuscle[m] = { sets: volumeSets(lm[m].MEV, eff, wk.L), mev: lm[m].MEV, mrvEff: eff, mrv: lm[m].MRV }
      })

      // ── observer: systemic load = primary-mover mean sets × cost(I); update F/H/P/E ──
      const I = wk.intensity
      const refSets = PRIMARY_MOVERS.reduce((a, m) => a + (perMuscle[m] ? perMuscle[m].sets : 0), 0) / PRIMARY_MOVERS.length
      const k = costAt(I)
      const load = refSets * k * OBS.loadScale
      const Shyp = refSets * stimHyp(I), Sstr = refSets * stimStr(I)
      H = clamp(H + OBS.tissueRate * (Shyp / OBS.refStim) * (1 - H), 0, 1)
      const ceiling = OBS.base1RM * (1 + OBS.ceilingGainMax * (recov - 0.5) * (OBS.neuralFrac + (1 - OBS.neuralFrac) * H))
      P = P + OBS.strRate * (Sstr / OBS.refStim) * Math.max(0, ceiling - P)
      const slowFrac = slowFracAt(I)
      Ffast = Ffast * Math.exp(-7 / OBS.tauFast) + load * (1 - slowFrac)
      Fslow = Fslow * Math.exp(-7 / OBS.tauSlow) + load * slowFrac
      const Fexpr = OBS.fatToLoad * (OBS.fastMaskW * Ffast + OBS.slowMaskW * Fslow)
      const E = P - OBS.fatMask * Fexpr

      weeks.push({
        globalWeek: g, phaseIndex: pi, phase: phase.name, regime: phase.name.toLowerCase(),
        weekInPhase: wk.t, phaseWeeks: phase.weeks,
        L: wk.L, reps: wk.reps, rir: wk.rir, intensity: I, deload: wk.deload, fSlow: fsNorm,
        perMuscle,
        // observer readouts (chart + daily expressible-1RM); not on the prescription path
        load, refSets, potential: P, strength: E, tissue: H, ceiling, fatigueFast: Ffast, fatigueSlow: Fslow,
      })
      g += 1
    }
  }
  return { weeks, totalWeeks: g, totalDays: g * 7, ceiling: Cmax }
}

// ─── tunable-parameter schema (DB-backed; drives the PlanDebugScreen) ───
// Same {group, params:[{key,label,min,max,step,int}]} shape the debug screen already
// renders. Keys are dotted paths into the formula config (getParam/setParam handle the
// phases array + the landmark map). recovery_capacity is NOT here — it's derived from the
// recoverability slider; bridge weeks/enabled come from the periodization stepper/toggle.
const MUSCLE_KEYS = Object.keys(BASE_LANDMARKS)
const phaseGroup = (idx, name, accent, extra) => ({
  group: `Phase — ${name}`, accent, params: [
    { key: `phases.${idx}.reps`, label: 'Reps', min: 1, max: 20, step: 1, int: true },
    { key: `phases.${idx}.rirStart`, label: 'RIR start', min: 0, max: 6, step: 0.5 },
    { key: `phases.${idx}.rirEnd`, label: 'RIR end', min: 0, max: 6, step: 0.5 },
    ...extra,
  ],
})
export const FORMULA_PARAMS = [
  { group: 'Athlete & coupling', params: [
    { key: 'experience_factor', label: 'Experience (landmark scale)', min: 0.5, max: Infinity, step: 0.05 },
    { key: 'k_f', label: 'Fatigue → MRV compression (k_f)', min: 0, max: 0.6, step: 0.01 },
  ] },
  // Bridge weeks come from the periodization stepper, so they're not exposed here.
  phaseGroup(0, 'Bridge', '#2dd4bf', [
    { key: 'phases.0.volume.L0', label: 'Volume start L0', min: 0, max: 1, step: 0.01 },
    { key: 'phases.0.volume.L1', label: 'Volume end L1', min: 0, max: 1, step: 0.01 },
    { key: 'phases.0.volume.hold', label: 'Hold (wks/step)', min: 1, max: 4, step: 1, int: true },
  ]),
  phaseGroup(1, 'Hypertrophy', '#4b8fe0', [
    { key: 'phases.1.weeks', label: 'Weeks', min: 2, max: 16, step: 1, int: true },
    { key: 'phases.1.volume.build_len', label: 'Build wks / wave', min: 2, max: 5, step: 1, int: true },
    { key: 'phases.1.volume.L_floor', label: 'Wave floor', min: 0, max: 1, step: 0.01 },
    { key: 'phases.1.volume.L_top', label: 'Wave top', min: 0, max: 1, step: 0.01 },
    { key: 'phases.1.volume.wave_gain', label: 'Wave-to-wave gain', min: 0, max: 0.2, step: 0.01 },
    { key: 'phases.1.volume.deload_L', label: 'Deload L', min: 0, max: 0.5, step: 0.01 },
  ]),
  phaseGroup(2, 'Strength', '#f59e0b', [
    { key: 'phases.2.weeks', label: 'Weeks', min: 4, max: 24, step: 1, int: true },
    { key: 'phases.2.volume.wave_len', label: 'Wave length (wks)', min: 2, max: 6, step: 1, int: true },
    { key: 'phases.2.volume.L_top', label: 'Wave top', min: 0, max: 1, step: 0.01 },
    { key: 'phases.2.volume.descent', label: 'Descent / wk', min: 0, max: 0.5, step: 0.005 },
    { key: 'phases.2.volume.peak_drift', label: 'Peak drift / wave', min: 0, max: 0.1, step: 0.005 },
  ]),
  phaseGroup(3, 'Peaking', '#f43f5e', [
    { key: 'phases.3.weeks', label: 'Weeks', min: 1, max: 8, step: 1, int: true },
    { key: 'phases.3.volume.L0', label: 'Volume start L0', min: 0, max: 1, step: 0.01 },
    { key: 'phases.3.volume.L1', label: 'Volume end L1 (meet)', min: 0, max: 1, step: 0.01 },
  ]),
  { group: 'Landmarks — MEV (sets/wk)', params: MUSCLE_KEYS.map((m) => ({ key: `landmarks.${m}.MEV`, label: m, min: 0, max: 20, step: 1, int: true })) },
  { group: 'Landmarks — MRV (sets/wk)', params: MUSCLE_KEYS.map((m) => ({ key: `landmarks.${m}.MRV`, label: m, min: 4, max: 35, step: 1, int: true })) },
]

// Deep, mutation-safe clone of the default formula (the DB seed / edit base).
export function cloneFormula() { return JSON.parse(JSON.stringify(DEFAULT_FORMULA)) }
