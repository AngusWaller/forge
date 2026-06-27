// ============================================================
// Macro system unit tests (Node built-in runner).
//   node --import ./test/setup.mjs --test test/macro.test.mjs
// (or `npm run test:macro`). The setup hook lets Node resolve the app's
// Metro-style extensionless imports. No jest/babel required.
//
// Covers the macro PLAN engine: volume templates, derived intensity (C3.b),
// the volume⊥intensity correlation flip, the F_slow→MRV_eff coupling, landmark
// scaling, the day-handoff adapter + invariants, periodization resolution, the
// chart program, and the DB param-schema round-trip.
// ============================================================
import { test, describe } from 'node:test'
import assert from 'node:assert/strict'
import {
  DEFAULT_FORMULA, evalVolume, deriveIntensity, generateProgram,
  scaleLandmarks, cloneFormula, FORMULA_PARAMS,
} from '../src/macroFormula.js'
import {
  formulaHandoff, formulaFromConfig, buildFormulaProgram, formulaTotalDays, REGIME_ENUM,
} from '../src/macroAdapter.js'
import { getParam, setParam } from '../src/program.js'

// ── helpers ──
const approx = (a, b, eps = 1e-3) => Math.abs(a - b) <= eps
const MEV_N = 0.12, MRV_N = 1.0, PX_MAX = 214            // master-doc §3 normalisation
const barFromL = (L) => MEV_N + L * (MRV_N - MEV_N)
function r2(measuredPx, Ls) {
  const y = measuredPx.map((px) => px / PX_MAX), yh = Ls.map(barFromL)
  const ybar = y.reduce((a, b) => a + b, 0) / y.length
  const ssRes = y.reduce((a, yi, i) => a + (yi - yh[i]) ** 2, 0)
  const ssTot = y.reduce((a, yi) => a + (yi - ybar) ** 2, 0)
  return 1 - ssRes / ssTot
}
function pearson(a, b) {
  const n = a.length, ma = a.reduce((x, y) => x + y, 0) / n, mb = b.reduce((x, y) => x + y, 0) / n
  let num = 0, da = 0, db = 0
  for (let i = 0; i < n; i++) { const x = a[i] - ma, y = b[i] - mb; num += x * y; da += x * x; db += y * y }
  return num / Math.sqrt(da * db)
}
// measured Juggernaut bar heights (px) per phase — the regression fixtures (master-doc §9)
const PX = {
  Bridge: [59, 59, 54, 54, 48, 48, 42, 42],
  Hypertrophy: [88, 146, 203, 31, 94, 154, 214, 34],
  Strength: [192, 137, 83, 28, 170, 121, 72, 23, 181, 129, 77, 25, 159, 113, 66, 20],
  Peaking: [148, 105, 61, 17],
}
const phaseWeeks = (prog, name) => prog.weeks.filter((w) => w.phase === name)
const baseProg = () => generateProgram(DEFAULT_FORMULA, { planWeights: {} })

// ────────────────────────────────────────────────────────────
describe('volume templates (evalVolume)', () => {
  test('lerp (Bridge) steps down over 2-week holds', () => {
    const N = 8, s = { kind: 'lerp', L0: 0.18, L1: 0.09, hold: 2 }
    assert.ok(approx(evalVolume(s, 0, N), 0.18))
    assert.ok(approx(evalVolume(s, 2, N), 0.15))
    assert.ok(approx(evalVolume(s, 4, N), 0.12))
    assert.ok(approx(evalVolume(s, 6, N), 0.09))
  })
  test('asc_sawtooth (Hypertrophy) ramps then crashes at deload', () => {
    const N = 8, s = { kind: 'asc_sawtooth', build_len: 3, L_floor: 0.33, L_top: 0.95, wave_gain: 0.04, deload_L: 0.04 }
    assert.ok(approx(evalVolume(s, 0, N), 0.33))   // wave 0 floor
    assert.ok(approx(evalVolume(s, 2, N), 0.95))   // wave 0 top
    assert.ok(approx(evalVolume(s, 3, N), 0.04))   // deload
    assert.ok(approx(evalVolume(s, 6, N), 0.99))   // wave 1 top (+wave_gain)
  })
  test('desc_sawtooth (Strength) descends each wave', () => {
    const N = 16, s = { kind: 'desc_sawtooth', wave_len: 4, L_top: 0.84, descent: 0.268, peak_drift: 0.029 }
    assert.ok(approx(evalVolume(s, 0, N), 0.84))
    assert.ok(approx(evalVolume(s, 1, N), 0.572))
    assert.ok(approx(evalVolume(s, 4, N), 0.811))  // wave 1 top, drifted down
  })
  test('taper (Peaking) sheds linearly to zero', () => {
    const N = 4, s = { kind: 'taper', L0: 0.65, L1: 0.0 }
    assert.ok(approx(evalVolume(s, 0, N), 0.65))
    assert.ok(approx(evalVolume(s, 3, N), 0.0))
  })
  test('reproduces measured bar heights at the target R²', () => {
    const prog = baseProg()
    const targets = { Bridge: 0.97, Hypertrophy: 1.0, Strength: 0.99, Peaking: 0.99 }
    for (const name of Object.keys(PX)) {
      const Ls = phaseWeeks(prog, name).map((w) => w.L)
      assert.ok(r2(PX[name], Ls) >= targets[name] - 0.02, `${name} R² below ${targets[name]}`)
    }
  })
  test('negative control: a flat shape on Hypertrophy scores R² ≈ 0', () => {
    const flat = PX.Hypertrophy.map((_, t) => evalVolume({ kind: 'lerp', L0: 0.5, L1: 0.5, hold: 1 }, t, 8))
    assert.ok(Math.abs(r2(PX.Hypertrophy, flat)) < 0.1)
  })
})

describe('derived intensity (Brzycki, decision C3.b)', () => {
  test('I = (37 − (reps + RIR)) / 36', () => {
    assert.ok(approx(deriveIntensity(4, 0), 33 / 36))   // ~0.917 (a true 4RM)
    assert.ok(approx(deriveIntensity(10, 3), 24 / 36))  // ~0.667
    assert.ok(approx(deriveIntensity(2, 5), 30 / 36))   // ~0.833 (heavy submaximal opener)
  })
  test('clamps to [0,1]', () => {
    assert.equal(deriveIntensity(1, 0), 1)
    assert.equal(deriveIntensity(40, 0), 0)
  })
  test('per-phase intensity sits in sane %1RM bands', () => {
    const prog = baseProg()
    const band = { Bridge: [0.70, 0.80], Hypertrophy: [0.62, 0.76], Strength: [0.80, 0.94], Peaking: [0.80, 0.98] }
    for (const name of Object.keys(band)) {
      const Is = phaseWeeks(prog, name).map((w) => w.intensity)
      assert.ok(Math.min(...Is) >= band[name][0] - 1e-9, `${name} intensity below band`)
      assert.ok(Math.max(...Is) <= band[name][1] + 1e-9, `${name} intensity above band`)
    }
  })
})

describe('volume ⊥ intensity — the correlation flip is emergent', () => {
  test('per-phase corr(volume, intensity) signs match the Juggernaut signature', () => {
    const prog = baseProg()
    const corr = (name) => pearson(phaseWeeks(prog, name).map((w) => w.L), phaseWeeks(prog, name).map((w) => w.intensity))
    assert.ok(corr('Bridge') < -0.5, 'Bridge should be strongly negative')
    assert.ok(corr('Hypertrophy') > 0.5, 'Hypertrophy should be strongly positive')
    assert.ok(Math.abs(corr('Strength')) < 0.5, 'Strength should be ≈0')
    assert.ok(corr('Peaking') > 0.5, 'Peaking realization should be positive')
  })
})

describe('generateProgram', () => {
  test('produces the full 36-week / 252-day program', () => {
    const prog = baseProg()
    assert.equal(prog.totalWeeks, 36)
    assert.equal(prog.totalDays, 252)
    assert.equal(prog.weeks[0].phase, 'Bridge')
    assert.equal(prog.weeks.at(-1).phase, 'Peaking')
  })
  test('per-muscle weekly volume stays within [MEV, MRV]', () => {
    const prog = baseProg()
    for (const wk of prog.weeks) {
      for (const [m, pm] of Object.entries(wk.perMuscle)) {
        assert.ok(pm.sets >= pm.mev - 1e-6, `${m} below MEV in ${wk.phase}`)
        assert.ok(pm.sets <= pm.mrv + 1e-6, `${m} above MRV in ${wk.phase}`)
      }
    }
  })
  test('deload weeks land where the wave clock says (Hyp ×2, Strength ×4)', () => {
    const prog = baseProg()
    assert.equal(phaseWeeks(prog, 'Hypertrophy').filter((w) => w.deload).length, 2)
    assert.equal(phaseWeeks(prog, 'Strength').filter((w) => w.deload).length, 4)
  })
  test('F_slow in [0,0.4], near-zero early, ramps through Strength/Peaking', () => {
    const prog = baseProg()
    const all = prog.weeks.map((w) => w.fSlow)
    assert.ok(Math.min(...all) >= 0 && Math.max(...all) <= 0.4)
    const mean = (name) => { const xs = phaseWeeks(prog, name).map((w) => w.fSlow); return xs.reduce((a, b) => a + b, 0) / xs.length }
    assert.ok(mean('Bridge') < mean('Strength'), 'F_slow should be heavier in Strength than Bridge')
    assert.ok(mean('Hypertrophy') < mean('Strength'), 'F_slow should be heavier in Strength than Hypertrophy')
  })
})

describe('F_slow → MRV_eff coupling', () => {
  test('k_f=0 (preset) leaves volume uncompressed; k_f>0 compresses Strength volume', () => {
    const preset = generateProgram(DEFAULT_FORMULA, { planWeights: {}, fSlow: () => 0 })
    const coupled = generateProgram(DEFAULT_FORMULA, { planWeights: {} })   // internal forward F_slow, k_f=0.35
    // a mid-Strength week (high F_slow): coupled quads < preset quads
    const wi = preset.weeks.findIndex((w) => w.phase === 'Strength' && !w.deload && w.weekInPhase > 6)
    assert.ok(wi >= 0)
    const p = preset.weeks[wi].perMuscle.quads.sets, c = coupled.weeks[wi].perMuscle.quads.sets
    assert.ok(c < p, 'coupled volume should be compressed below preset in Strength')
    // and preset volume equals the uncompressed formula MEV + L·(MRV−MEV)
    const w = preset.weeks[wi], lm = DEFAULT_FORMULA.landmarks.quads
    assert.ok(approx(w.perMuscle.quads.sets, lm.MEV + w.L * (lm.MRV - lm.MEV), 1e-6))
  })
})

describe('landmark scaling (plan weight = multiplier, decision D1)', () => {
  test('weight 5 → base, 10 → 2×, 0 → 0; MRV/MEV ratio preserved', () => {
    const base = scaleLandmarks(DEFAULT_FORMULA, {}).quads          // default (== weight 5)
    assert.ok(approx(base.MEV, 8) && approx(base.MRV, 20))
    const hi = scaleLandmarks(DEFAULT_FORMULA, { quads: 10 }).quads
    assert.ok(approx(hi.MEV, 16) && approx(hi.MRV, 40))
    const off = scaleLandmarks(DEFAULT_FORMULA, { quads: 0 }).quads
    assert.ok(approx(off.MEV, 0) && approx(off.MRV, 0))
    assert.ok(approx(hi.MRV / hi.MEV, base.MRV / base.MEV))         // ratio invariant ⇒ MRV_eff > MEV holds
  })
})

describe('adapter: day handoff + fail-loud invariants', () => {
  test('formulaHandoff returns a valid brief for every week', () => {
    const totalDays = formulaTotalDays(DEFAULT_FORMULA)
    for (let day = 0; day < totalDays; day += 7) {
      const h = formulaHandoff(DEFAULT_FORMULA, day, { planWeights: { quads: 5 }, weekdays: [1, 0, 1, 0, 1, 0, 0] })
      assert.ok(REGIME_ENUM.includes(h.regime))
      assert.ok(h.intensity >= 0 && h.intensity <= 1)
      assert.ok(h.rir >= 0 && h.rir <= 6)
      assert.equal(h.sessionsPerWeek, 3)
      assert.ok(h.perMuscle.quads.weeklyTarget >= 0)
      assert.ok(h.perMuscle.quads.mrvCap > h.perMuscle.quads.mev)   // invariant: MRV_eff > MEV
    }
  })
  test('throws on a phase whose name is not a known regime', () => {
    const bad = { ...DEFAULT_FORMULA, phases: [{ name: 'Endurance', weeks: 2, reps: 15, rirStart: 3, rirEnd: 2, volume: { kind: 'taper', L0: 0.5, L1: 0.1 } }] }
    assert.throws(() => formulaHandoff(bad, 0, { weekdays: [1, 0, 1, 0, 1, 0, 0] }), /unknown regime/)
  })
})

describe('formulaFromConfig (periodization resolves onto the formula)', () => {
  test('recoverability → recovery_capacity (0.7..1.3)', () => {
    assert.ok(approx(formulaFromConfig(DEFAULT_FORMULA, { recoverability: 0.5 }).recovery_capacity, 1.0))
    assert.ok(approx(formulaFromConfig(DEFAULT_FORMULA, { recoverability: 0 }).recovery_capacity, 0.7))
    assert.ok(approx(formulaFromConfig(DEFAULT_FORMULA, { recoverability: 1 }).recovery_capacity, 1.3))
  })
  test('bridge weeks override + bridge toggle', () => {
    const f = formulaFromConfig(DEFAULT_FORMULA, { bridgeWeeks: 4, bridgeEnabled: true })
    assert.equal(f.phases.find((p) => p.name === 'Bridge').weeks, 4)
    const off = formulaFromConfig(DEFAULT_FORMULA, { bridgeEnabled: false })
    assert.equal(off.phases.some((p) => p.name === 'Bridge'), false)
    assert.equal(off.phases.length, DEFAULT_FORMULA.phases.length - 1)
  })
})

describe('chart program (buildFormulaProgram)', () => {
  test('emits complete, finite bars + intensity for every week', () => {
    const prog = buildFormulaProgram(DEFAULT_FORMULA, { planWeights: {}, weekdays: [1, 0, 1, 0, 1, 0, 0] })
    assert.equal(prog.bars.length, 36)
    assert.equal(prog.phases.length, 4)
    assert.equal(prog.totalDays, 252)
    const fields = ['load', 'loadCapacity', 'loadUsable', 'sets', 'microMRV', 'usableMRV', 'mev', 'exposures', 'strengthPct', 'potentialPct', 'ceilingPct', 'fatigueSlow']
    for (const b of prog.bars) for (const f of fields) assert.ok(Number.isFinite(b[f]), `bar.${f} not finite`)
  })
})

describe('param schema ↔ config round-trip (DB seed/load)', () => {
  test('every FORMULA_PARAMS key resolves against the default formula', () => {
    const def = cloneFormula()
    for (const g of FORMULA_PARAMS) for (const p of g.params) {
      const v = getParam(def, p.key)
      assert.ok(v != null && Number.isFinite(v), `key ${p.key} unresolved`)
    }
  })
  test('seed → setParam round-trip reconstructs the default exactly', () => {
    const def = cloneFormula(), rebuilt = cloneFormula()
    for (const g of FORMULA_PARAMS) for (const p of g.params) setParam(rebuilt, p.key, getParam(def, p.key))
    assert.deepEqual(rebuilt, def)
  })
})
