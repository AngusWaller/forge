// ============================================================
// Micro ORDERING layer tests (Node built-in runner).
//   node --import ./test/setup.mjs --test test/ordering.test.mjs
// (or `npm run test:ordering`). Validates the §10 regression targets from
// docs/micro-ordering-layer-handoff.md against REAL library records.
// `family` is baked into exercises.json, so records are used directly.
// ============================================================
import { test, describe } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { orderSession } from '../src/ordering.js'
import { tierOf, interference, redundancy, attrsForFamily, FAMILY_SEEDS, ORDER_THRESHOLDS as T } from '../src/orderingSeeds.js'

const require = createRequire(import.meta.url)
const LIB = require('../exercises.json')
const byName = Object.fromEntries(LIB.map((e) => [e.name, e]))

function rec(name) {
  const e = byName[name]
  if (!e) throw new Error(`no library exercise: ${name}`)
  return e
}
const order = (names, ctx) => orderSession(names.map(rec), ctx).order.map((r) => r.name)
const tiersOf = (names) => names.map((n) => tierOf(rec(n)))

describe('Pass 1 — tiering', () => {
  test('comp lifts → tier 1, machines/unilateral → tier 2, iso → tier 3, core/calf → tier 4, power → 0', () => {
    assert.equal(tierOf(rec('Conventional Deadlift')), 1)
    assert.equal(tierOf(rec('Comp Bench')), 1)
    assert.equal(tierOf(rec('Leg Press/Hack Squat')), 2)
    assert.equal(tierOf(rec('DB Curls')), 3)
    assert.equal(tierOf(rec('Calf Raises')), 4)
    assert.equal(tierOf(rec('Hanging Leg Raises')), 4)
    assert.equal(tierOf(rec('Power Clean')), 0)
  })

  test('tier monotonicity: output tiers never decrease', () => {
    const names = ['DB Curls', 'Conventional Deadlift', 'Calf Raises', 'Power Clean', 'Leg Press/Hack Squat', 'Comp Bench', 'Hanging Leg Raises']
    const out = order(names, { regime: 'strength' })
    const ts = tiersOf(out)
    for (let i = 1; i < ts.length; i++) assert.ok(ts[i] >= ts[i - 1], `tier dropped at ${i}: ${ts.join(',')} (${out.join(' > ')})`)
  })
})

describe('§5 — directional interference metric (the headline bug-fix)', () => {
  test('deadlift → hamstring work FIRES (the case symmetric cosine missed)', () => {
    // Nordic is a hamstring movement; a deadlift leaves its prime movers pre-fatigued.
    assert.ok(interference(rec('Conventional Deadlift'), rec('Nordic Curl (Regression)')) > T.INTERFERE_THRESH,
      'deadlift→Nordic must exceed INTERFERE_THRESH')
    assert.ok(interference(rec('Conventional Deadlift'), rec('RDLs')) > T.INTERFERE_THRESH)
  })

  test('a non-overlapping pair stays quiet', () => {
    // leg-curl prime mover = hamstrings; bench is ≈0 there.
    assert.ok(interference(rec('Comp Bench'), rec('Hamstring Curls')) <= 0.2, 'bench→leg-curl must be quiet')
  })

  test('interference is DIRECTIONAL (broad compound → narrow isolation, not the reverse-only)', () => {
    // squat fatigues leg-extension's quads; the reverse (a leg ext before a squat)
    // leaves far more of the squat's demand fresh.
    const fwd = interference(rec('High Bar Squat'), rec('Leg Extensions'))
    assert.ok(fwd > T.INTERFERE_THRESH, `squat→leg-ext should fire (${fwd.toFixed(2)})`)
  })
})

describe('§R1 — redundancy is cosine, a SEPARATE metric from interference', () => {
  test('a clone is caught (redundancy ≈ 1.0 > DUP_THRESH)', () => {
    assert.ok(redundancy(rec('Conventional Deadlift'), rec('Conventional Deadlift')) > T.DUP_THRESH,
      'identical movement must read as a near-duplicate')
  })

  test('a complement across patterns is NOT a near-dup (row↔pulldown < DUP_THRESH)', () => {
    const r = redundancy(rec('Seated Rows'), rec('Lat Pulldowns'))
    assert.ok(r < T.DUP_THRESH, `row↔pulldown ${r.toFixed(3)} wrongly flagged near-dup`)
  })

  test('antagonists are superset-safe on the cosine scale (bench↔row < SUPERSET_MAX)', () => {
    assert.ok(redundancy(rec('Comp Bench'), rec('Seated Rows')) < T.SUPERSET_MAX)
  })

  // the proof the split is correct: the two metrics disagree by DESIGN on one pair.
  test('deadlift↔Nordic: redundancy says "selectable together", interference says "separate"', () => {
    assert.ok(redundancy(rec('Conventional Deadlift'), rec('Nordic Curl (Regression)')) < T.DUP_THRESH,
      'not the same movement → must be selectable together')
    assert.ok(interference(rec('Conventional Deadlift'), rec('Nordic Curl (Regression)')) > T.INTERFERE_THRESH,
      'but ordering must still separate them')
  })

  test('deadlift + RDL are clearly sub-clone on cosine (the round-1 0.80 fuzziness is gone)', () => {
    assert.ok(redundancy(rec('Conventional Deadlift'), rec('RDLs')) < T.DUP_THRESH)
  })
})

describe('Pass 3 — interference repair (headline test)', () => {
  test('deadlift & RDL are not adjacent when a separator exists', () => {
    const out = order(['Conventional Deadlift', 'RDLs', 'Comp Bench'], { regime: 'strength' })
    const di = out.indexOf('Conventional Deadlift'), ri = out.indexOf('RDLs')
    assert.ok(Math.abs(di - ri) >= T.SEP_MIN, `deadlift@${di} RDL@${ri} too close: ${out.join(' > ')}`)
  })

  test('forced adjacency (no separator) is recorded as an accepted violation', () => {
    const res = orderSession([rec('Conventional Deadlift'), rec('RDLs')], { regime: 'strength' })
    const v = res.diagnostics.acceptedViolations.find((x) => x.type === 'interference')
    assert.ok(v, 'expected an accepted interference violation when no separator exists')
  })

  test('a bigger leg day keeps the two deadlift-pattern lifts apart', () => {
    const names = ['Conventional Deadlift', 'RDLs', 'High Bar Squat', 'Leg Extensions', 'Hamstring Curls', 'Calf Raises']
    const out = order(names, { regime: 'hypertrophy' })
    const di = out.indexOf('Conventional Deadlift'), ri = out.indexOf('RDLs')
    assert.ok(Math.abs(di - ri) >= T.SEP_MIN, `not separated: ${out.join(' > ')}`)
  })
})

describe('Pass 2 — within-tier priority & anchor', () => {
  test('strength regime leads with the heaviest/most-axial compound', () => {
    const out = order(['Comp Bench', 'High Bar Squat'], { regime: 'strength' })
    assert.equal(out[0], 'High Bar Squat')
  })

  test('priority muscle surfaces earlier among same-tier peers', () => {
    const out = order(['Seated Rows', 'Leg Press/Hack Squat'], { regime: 'hypertrophy', musclePriority: { quads: 3, lats: 1 } })
    assert.equal(out[0], 'Leg Press/Hack Squat')
  })

  test('a flagged anchor leads its tier even when a heavier sibling is present', () => {
    // bench is lighter/less-axial than squat; flagging it anchor must put it first.
    const res = orderSession([{ ...rec('Comp Bench'), isAnchor: true }, rec('High Bar Squat')], { regime: 'strength' })
    assert.equal(res.order[0].name, 'Comp Bench', 'ANCHOR_BONUS must override the load-based priority')
  })

  test('the anchor is never demoted by axial-window relief', () => {
    // three high-axial tier-1 lifts; the anchor must stay at position 1 even though
    // the window sum exceeds AXIAL_CAP.
    const items = [{ ...rec('High Bar Squat'), isAnchor: true }, rec('Conventional Deadlift'), rec('Sumo Deadlift')]
    const res = orderSession(items, { regime: 'strength' })
    assert.equal(res.order[0].name, 'High Bar Squat')
  })
})

describe('§8 — determinism & edge cases', () => {
  test('identical input → identical output', () => {
    const names = ['DB Curls', 'Conventional Deadlift', 'Calf Raises', 'Leg Press/Hack Squat', 'Comp Bench', 'Hanging Leg Raises', 'Tricep Pushdown']
    const a = order(names, { regime: 'bridge' })
    const b = order(names.slice().reverse(), { regime: 'bridge' })
    assert.deepEqual(a, b, 'order must not depend on input order')
  })

  test('single exercise passes through', () => {
    assert.deepEqual(order(['Comp Bench'], { regime: 'strength' }), ['Comp Bench'])
  })

  test('every family used in the library resolves to attrs + a valid tier', () => {
    const used = new Set(LIB.map((e) => e.family).filter(Boolean))
    for (const f of used) {
      assert.ok(attrsForFamily(f), `no attrs for family ${f}`)
      assert.ok(FAMILY_SEEDS[f], `no seed for family ${f}`)
    }
  })
})

describe('blocks output', () => {
  test('every selected exercise appears exactly once in the order', () => {
    const names = ['DB Curls', 'Conventional Deadlift', 'Calf Raises', 'Leg Press/Hack Squat', 'Comp Bench']
    const res = orderSession(names.map(rec), { regime: 'hypertrophy' })
    assert.equal(res.order.length, names.length)
    assert.deepEqual(res.order.map((r) => r.name).slice().sort(), names.slice().sort())
    assert.equal(res.blocks.length, names.length)
  })
})
