// ============================================================
// MACRO ADAPTER — anti-corruption layer between the new template engine
// (macroFormula.js) and the legacy per-day BRIEF that generateDaily + the micro
// engine consume (the dayHandoff shape, program.js:441).
//
// Migration step 2 (docs/macro-rewrite-resolved-handoff-v2.md §6): populate the
// dayHandoff fields from the template, in PRESET mode (k_f=0). Every former silent
// fallback in the old contract becomes a LOUD invariant here — an authoring/wiring
// mistake throws at the boundary instead of quietly degrading downstream.
//
// What this layer does NOT do yet (later steps):
//   • strength state (E / ceiling / barWeight) — the demoted sim "observer" feeds
//     those back in step 4; omitted here so their absence is obvious, not faked.
//   • per-session split — `perMuscle[m].weeklyTarget` is WEEKLY; sessionVolume
//     (step 3) lands it on a session using the schedule.
//
// Pure + deterministic. Rebuilds the program per call (like the old programForDay);
// cheap and stateless.
// ============================================================
import { generateProgram, DEFAULT_FORMULA } from './macroFormula'
import { trainingCount, DEFAULT_WEEKDAYS, PHASE_TYPES, heavyExposures } from './program'

const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x))
const DAYS_PER_WEEK = 7

// The micro engine keys rep/rest/phase-curve tables off this fixed vocabulary; an
// unknown regime used to silently fall back to reps=6. Now it throws.
export const REGIME_ENUM = ['hypertrophy', 'bridge', 'strength', 'peaking']
export const RIR_CEIL = 6           // sane upper bound for authored effort (realization tops ~5)

// Build the per-day brief from the template formula. Shape-compatible with the old
// dayHandoff for the fields generateDaily/micro read, PLUS `perMuscle` (the new
// per-muscle volume the rewritten sessionVolume will consume in step 3).
//   opts: { planWeights?, weekdays?, fSlow? }
export function formulaHandoff(formula = DEFAULT_FORMULA, day = 0, opts = {}) {
  // fSlow=null ⇒ generateProgram runs its internal forward slow-fatigue trace and the
  // k_f → MRV_eff coupling (the live behaviour). Pass a function to force preset mode.
  const { planWeights = {}, weekdays = DEFAULT_WEEKDAYS, fSlow = null } = opts
  const program = generateProgram(formula, { planWeights, fSlow })
  const gi = clamp(Math.floor(day / DAYS_PER_WEEK), 0, program.weeks.length - 1)
  const wk = program.weeks[gi]

  // ── fail-loud invariants (§6) ──
  const regime = wk.regime
  if (!REGIME_ENUM.includes(regime)) {
    throw new Error(`macroAdapter: phase '${wk.phase}' → unknown regime '${regime}' (expected one of ${REGIME_ENUM.join(', ')})`)
  }
  if (!(wk.intensity >= 0 && wk.intensity <= 1)) {
    throw new Error(`macroAdapter: derived intensity ${wk.intensity} out of [0,1] (week ${gi}, reps ${wk.reps}, rir ${wk.rir})`)
  }
  if (!(wk.rir >= 0 && wk.rir <= RIR_CEIL)) {
    throw new Error(`macroAdapter: rir ${wk.rir} out of [0,${RIR_CEIL}] (week ${gi})`)
  }
  const spw = trainingCount(weekdays)
  if (!(spw >= 1)) throw new Error(`macroAdapter: sessionsPerWeek ${spw} < 1 (weekdays ${weekdays})`)

  // per-muscle WEEKLY volume + the hard recoverable cap (MRV_eff). assert eff > MEV so
  // V = MEV + L·(MRV_eff − MEV) can never dip below MEV for L>0.
  const perMuscle = {}
  Object.keys(wk.perMuscle).forEach((m) => {
    const pm = wk.perMuscle[m]
    if (!(pm.mrvEff > pm.mev)) {
      throw new Error(`macroAdapter: MRV_eff ${pm.mrvEff.toFixed(2)} ≤ MEV ${pm.mev} for ${m} (week ${gi}, F_slow ${wk.fSlow.toFixed(2)})`)
    }
    perMuscle[m] = { weeklyTarget: pm.sets, mrvCap: pm.mrvEff, mev: pm.mev }
  })

  // backward-compat scalar readouts for the daily card (the per-muscle model has no single
  // weeklySets/mev/mrv, so surface whole-body totals); `load` = the template fullness L.
  const names = Object.keys(perMuscle)
  const weeklySets = names.reduce((a, m) => a + perMuscle[m].weeklyTarget, 0)
  const totMev = names.reduce((a, m) => a + perMuscle[m].mev, 0)
  const totMrv = names.reduce((a, m) => a + perMuscle[m].mrvCap, 0)

  const meta = PHASE_TYPES[wk.phase] || PHASE_TYPES.Hypertrophy
  return {
    phase: wk.phase, short: meta.short, color: meta.color, regime,
    blockIndex: wk.phaseIndex, intensity: wk.intensity, rir: wk.rir,
    deload: wk.deload, fSlow: wk.fSlow, load: wk.L,
    weekInPhase: wk.weekInPhase, weeks: wk.phaseWeeks, globalWeek: gi,
    perMuscle,                                   // NEW: per-muscle weekly volume + cap (replaces weeklySets/mrv scalars)
    weeklySets, mev: Math.round(totMev), mrv: Math.round(totMrv),   // whole-body aggregates (display)
    sessionsPerWeek: spw, trainingDays: spw, offDays: DAYS_PER_WEEK - spw,
    // strength state from the FORMULA-FED observer (one forward pass in generateProgram):
    // potential P + ceiling climb sanely; expressible E dips under fatigue & realizes into
    // the meet (global meet-PR still wants a calibration pass — see handoff/memory).
    strength: wk.strength, potential: wk.potential, ceiling: wk.ceiling, tissue: wk.tissue,
    fatigueSlow: wk.fatigueSlow, fatigueFast: wk.fatigueFast,
    strengthPct: clamp((wk.strength / (program.ceiling || wk.ceiling)) * 100, 0, 100),
    cmax: program.ceiling,
    model: 'formula',
  }
}

// ─── chart view (replaces program.js buildProgram) ───
// Maps the formula program into the bar/intensity shape charts.js consumes. Volume is
// shown as the MEAN per-muscle weekly sets (the per-muscle model has no single number);
// the MRV band = mean uncompressed MRV (micro) vs mean F_slow-compressed MRV_eff (systemic),
// so their gap renders the fatigue compression. Load view = those sets × cost(I).
const LOAD_COSTK = 5.0, LOAD_COSTREF = 0.5
const loadCost = (I) => Math.exp(LOAD_COSTK * (I - LOAD_COSTREF))

export function buildFormulaProgram(formula = DEFAULT_FORMULA, opts = {}) {
  const { planWeights = {} } = opts
  const program = generateProgram(formula, { planWeights })
  const Cmax = program.ceiling || 100
  const clampPct = (x) => Math.max(0, Math.min(100, x))

  // group contiguous same-phase weeks (for the phase bands + day mapping)
  const phases = []
  let cur = null
  program.weeks.forEach((wk, gi) => {
    if (!cur || cur.name !== wk.phase) {
      const meta = PHASE_TYPES[wk.phase] || PHASE_TYPES.Hypertrophy
      // `role` keys the read-only phase-intent copy (which uses 'peak', not 'peaking')
      cur = { index: phases.length, role: wk.regime === 'peaking' ? 'peak' : wk.regime, type: wk.phase, name: wk.phase, short: meta.short, color: meta.color, weeks: 0, d0: gi * 7, d1: gi * 7 }
      phases.push(cur)
    }
    wk.phaseIndex = cur.index
    cur.weeks += 1
    cur.d1 = (gi + 1) * 7
  })

  let maxMrv = 1, maxLoad = 1
  const bars = program.weeks.map((wk, gi) => {
    const ms = Object.values(wk.perMuscle)
    const n = ms.length || 1
    const meanV = ms.reduce((a, p) => a + p.sets, 0) / n
    const meanMev = ms.reduce((a, p) => a + p.mev, 0) / n
    const meanMrv = ms.reduce((a, p) => a + p.mrv, 0) / n        // uncompressed (micro ceiling)
    const meanEff = ms.reduce((a, p) => a + p.mrvEff, 0) / n     // F_slow-compressed (systemic ceiling)
    const k = loadCost(wk.intensity)
    const load = meanV * k, loadCapacity = meanMrv * k, loadUsable = meanEff * k
    if (meanMrv > maxMrv) maxMrv = meanMrv
    if (loadCapacity > maxLoad) maxLoad = loadCapacity
    // scalar convenience fields on the week (the Plan screen reads pw[].usable / pw[].mev)
    wk.mev = meanMev; wk.usable = meanEff; wk.mrv = meanMrv; wk.sets = meanV
    return {
      phase: wk.phase, color: (PHASE_TYPES[wk.phase] || PHASE_TYPES.Hypertrophy).color, day: gi * 7 + 3.5,
      load, loadCapacity, loadUsable,
      fatigue: wk.fatigueFast + wk.fatigueSlow, fatigueFast: wk.fatigueFast, fatigueSlow: wk.fatigueSlow,
      sets: meanV, exposures: heavyExposures(wk.intensity),
      microMRV: meanMrv, usableMRV: meanEff, mev: meanMev, mv: meanMev,
      rir: wk.rir, strength: wk.strength, potential: wk.potential, ceiling: wk.ceiling, tissue: wk.tissue,
      strengthPct: clampPct((wk.strength / Cmax) * 100), potentialPct: clampPct((wk.potential / Cmax) * 100),
      ceilingPct: clampPct((wk.ceiling / Cmax) * 100), tissuePct: clampPct((wk.tissue || 0) * 100),
      deload: wk.deload,
    }
  })
  const intensity = program.weeks.map((wk, gi) => ({ day: gi * 7 + 3.5, t: (gi + 0.5) / program.weeks.length, value: Math.max(0, Math.min(1, wk.intensity)) }))

  return {
    weeks: program.weeks, phases, bars, intensity,
    maxMrv, maxLoad, maxExposures: 9, ceiling: Cmax,
    totalDays: program.totalDays, offDays: DAYS_PER_WEEK - trainingCount(opts.weekdays || DEFAULT_WEEKDAYS),
    trainingDays: trainingCount(opts.weekdays || DEFAULT_WEEKDAYS), config: formula,
  }
}

// The phase a given day falls in (formula version of program.phaseForDay).
export function formulaPhaseForDay(formula, day, opts = {}) {
  const prog = buildFormulaProgram(formula, opts)
  const gi = clamp(Math.floor(day / DAYS_PER_WEEK), 0, prog.weeks.length - 1)
  return prog.phases[prog.weeks[gi].phaseIndex]
}

// Total program length in days (formula version of blocksTotalDays).
export function formulaTotalDays(formula = DEFAULT_FORMULA) {
  return formula.phases.reduce((a, p) => a + p.weeks, 0) * DAYS_PER_WEEK
}

// Derive a tunable formula from the periodization config (step 6 — partial: re-homes
// `recoverability` → `recovery_capacity`, and wires the bridge toggle + bridge-weeks
// stepper into the formula's phase list). The remaining sim PROGRAM_PARAMS (costK,
// hypPeak, …) are orphaned until the debug-screen param schema is rebuilt for the formula.
// `base` is the DB-tuned formula (landmarks/phases/k_f/experience); `cfg` is the
// periodization (recoverability slider + bridge toggle/stepper + weekdays).
export function formulaFromConfig(base = DEFAULT_FORMULA, cfg = {}) {
  const recoverability = cfg.recoverability != null ? cfg.recoverability : 0.5
  const recovery_capacity = clamp(0.7 + 0.6 * recoverability, 0.7, 1.3)   // 0→0.7, 0.5→1.0, 1→1.3
  const bridgeEnabled = cfg.bridgeEnabled !== false
  const bw = base.phases.find((p) => p.name === 'Bridge')
  const bridgeWeeks = Math.max(1, Math.min(12, Math.round(cfg.bridgeWeeks != null ? cfg.bridgeWeeks : (bw ? bw.weeks : 8))))
  const phases = base.phases
    .filter((p) => bridgeEnabled || p.name !== 'Bridge')
    .map((p) => (p.name === 'Bridge' ? { ...p, weeks: bridgeWeeks } : p))
  return { ...base, recovery_capacity, phases }
}
