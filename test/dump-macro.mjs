// Generate a full snapshot of the macro system's params + results →
// docs/macro-results.json. Run via `npm run macro:dump`.
//
// Uses the RESOLVED formula (DEFAULT_FORMULA folded through the default periodization),
// i.e. exactly what the app ships with default settings, and neutral plan weights
// (every muscle at REFERENCE_WEIGHT=5 → base landmarks).
import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { DEFAULT_FORMULA, generateProgram } from '../src/macroFormula.js'
import { formulaFromConfig } from '../src/macroAdapter.js'
import { DEFAULT_PERIODIZATION } from '../src/program.js'

const r1 = (x) => Math.round(x * 10) / 10
const r2 = (x) => Math.round(x * 100) / 100

const periodization = { ...DEFAULT_PERIODIZATION }
const formula = formulaFromConfig(DEFAULT_FORMULA, periodization)
const prog = generateProgram(formula, { planWeights: {} })

const muscles = Object.keys(formula.landmarks)
const weeks = prog.weeks.map((w) => ({
  week: w.globalWeek + 1,
  phase: w.phase,
  weekInPhase: w.weekInPhase + 1,
  deload: w.deload,
  reps: w.reps,
  rir: r1(w.rir),
  intensityPct: Math.round(w.intensity * 100),
  fSlow: r2(w.fSlow),
  E: r1(w.strength),
  potential: r1(w.potential),
  ceiling: r1(w.ceiling),
  tissuePct: Math.round((w.tissue || 0) * 100),
  sets: Object.fromEntries(muscles.map((m) => [m, r1(w.perMuscle[m].sets)])),
}))

// per-phase rollup
const phaseNames = [...new Set(weeks.map((w) => w.phase))]
const summary = phaseNames.map((name) => {
  const ws = weeks.filter((w) => w.phase === name)
  const I = ws.map((w) => w.intensityPct), fs = ws.map((w) => w.fSlow), E = ws.map((w) => w.E)
  const quads = ws.map((w) => w.sets.quads)
  return {
    phase: name,
    weeks: ws.length,
    deloads: ws.filter((w) => w.deload).length,
    intensityPct: `${Math.min(...I)}–${Math.max(...I)}`,
    fSlow: `${Math.min(...fs)}–${Math.max(...fs)}`,
    expressible1RM: `${Math.min(...E)}–${Math.max(...E)}`,
    quadsSets: `${Math.min(...quads)}–${Math.max(...quads)}`,
  }
})

const out = {
  _meta: {
    description: 'Generated snapshot: the macro params used + the full plan the system produces. Regenerate with `npm run macro:dump`.',
    generatedFrom: 'src/macroFormula.js (generateProgram) via the resolved default formula',
    planWeights: 'neutral — every muscle at REFERENCE_WEIGHT (5) → base landmarks; the app default POWERLIFT plan elevates arms/core',
    intensityNote: 'intensityPct is DERIVED: round(((37 - (reps + rir)) / 36) * 100). E/potential/ceiling/tissue are observer (strength-state) readouts; sets are the prescription.',
    observerConstants: 'see docs/macro-params.json → observer',
  },
  params: { formula, periodization },
  totals: { weeks: prog.totalWeeks, days: prog.totalDays, geneticCeiling: r1(prog.ceiling) },
  summary,
  weeks,
}

const path = fileURLToPath(new URL('../docs/macro-results.json', import.meta.url))
writeFileSync(path, JSON.stringify(out, null, 2) + '\n')
console.log(`wrote ${path}`)
console.log(`\n${prog.totalWeeks} weeks / ${prog.totalDays} days, ceiling ${r1(prog.ceiling)}`)
console.table(summary)
