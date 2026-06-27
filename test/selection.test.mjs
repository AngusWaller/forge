// ============================================================
// Micro SELECTION coverage tests (Node built-in runner).
//   node --import ./test/setup.mjs --test test/selection.test.mjs
// Validates docs/micro-selection-coverage-handoff.md §9 regression targets:
// anchor + movement-pattern coverage (the grab-bag fix) and the split concept.
// Runs the three-phase buildMicroSession against the REAL library.
// ============================================================
import { test, describe } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { buildMicroSession, MICRO_CFG, _internals } from '../src/micro.js'
import { tierOf, patternOf, isCompound, isUnilateral, redundancy } from '../src/orderingSeeds.js'
import { splitForDay, REQUIRED_PATTERNS, SPLIT_MUSCLES, ALLOWED_PATTERNS } from '../src/split.js'

const require = createRequire(import.meta.url)
const LIB = require('../exercises.json')
const byName = Object.fromEntries(LIB.map((e) => [e.name, e]))
const MUS = ['pecs', 'shoulders', 'triceps', 'lats', 'traps', 'biceps', 'lower_back', 'glutes', 'hamstrings', 'quads', 'calves', 'tibialis', 'abs']

// A representative brief for a split day (mirrors how the orchestrator scopes volume).
function brief(split, regime = 'hypertrophy', timeMin = 80, scalar = 1) {
  const inScope = SPLIT_MUSCLES[split]
  const targets = {}, ceilings = {}, emphasis = {}
  for (const m of MUS) { const inS = inScope.includes(m); targets[m] = inS ? (regime === 'strength' ? 1.5 : 3) : 0; ceilings[m] = inS ? 8 : 99 }
  for (const e of LIB) emphasis[e.name] = (e.phase && e.phase[regime] != null) ? e.phase[regime] : 50
  return {
    muscles: MUS, targets, ceilings, emphasis,
    intensity: regime === 'strength' ? 0.85 : 0.68, rir: 2, regime, timeMin, recency: {},
    musclePriority: {}, requiredPatterns: REQUIRED_PATTERNS[split], splitPatterns: ALLOWED_PATTERNS[split],
    sessionVolumeScalar: scalar,
  }
}
const patternsOf = (plan) => new Set(plan.plan.map((p) => p.pattern))
const isIso = (p) => { const t = tierOf(byName[p.exercise]); return t >= 3 } // tier 3/4 = isolation/low-systemic

describe('split concept', () => {
  test('splitForDay assigns the rotation + the §3 required-pattern template', () => {
    const wd = [1, 0, 1, 0, 1, 0, 0] // Mon/Wed/Fri → upper / lower / full_body
    assert.equal(splitForDay(0, wd).split, 'upper')
    assert.equal(splitForDay(2, wd).split, 'lower')
    assert.equal(splitForDay(4, wd).split, 'full_body')
    assert.deepEqual(splitForDay(0, wd).requiredPatterns, REQUIRED_PATTERNS.upper)
  })

  test('every muscle is trained at least once across the week (no orphaned volume)', () => {
    const f = splitForDay(0, [1, 1, 0, 1, 1, 0, 0]).frequency // 4-day
    for (const m of MUS) assert.ok(f[m] >= 1, `${m} has weekly frequency 0`)
  })
})

describe('§9 — coverage floor & anchor', () => {
  test('every required pattern is covered (lower day) with no drops', () => {
    const plan = buildMicroSession(LIB, brief('lower'))
    assert.equal(plan.selection.uncovered.length, 0, `dropped: ${JSON.stringify(plan.selection.uncovered)}`)
    REQUIRED_PATTERNS.lower.forEach((_, i) => assert.ok(plan.selection.coveredBy[i], `lower slot ${i} uncovered`))
  })

  test('exactly one anchor, flagged, in the primary (leg) pattern on a lower day', () => {
    const plan = buildMicroSession(LIB, brief('lower'))
    const anchors = plan.plan.filter((p) => p.isAnchor)
    assert.equal(anchors.length, 1)
    assert.ok(['squat', 'hinge'].includes(anchors[0].pattern), `anchor pattern ${anchors[0].pattern}`)
    assert.equal(anchors[0].exercise, plan.selection.anchor)
  })

  test('the anchor gets a real working allocation, not a lone single set', () => {
    const plan = buildMicroSession(LIB, brief('lower'))
    const anchor = plan.plan.find((p) => p.isAnchor)
    assert.ok(anchor.sets >= 2, `anchor only got ${anchor.sets} set(s)`)
  })
})

describe('§9 — grab-bag regression (the bad session must be unproducible)', () => {
  test('a full-body day has a push, a pull AND a leg compound — never two hinges + isolations', () => {
    const pats = patternsOf(buildMicroSession(LIB, brief('full_body')))
    assert.ok(pats.has('squat') || pats.has('hinge'), 'no leg compound')
    assert.ok(pats.has('horizontal_push'), 'no horizontal push')
    assert.ok(pats.has('horizontal_pull'), 'no horizontal pull (the grab-bag had none)')
    assert.ok(pats.has('vertical_push') || pats.has('vertical_pull'), 'no vertical movement')
  })
})

describe('split restricts movement choice (not just volume)', () => {
  test('no squat/hinge compound leaks onto an upper day', () => {
    const plan = buildMicroSession(LIB, brief('upper'))
    for (const p of plan.plan) assert.ok(!['squat', 'hinge'].includes(p.pattern), `leg compound leaked onto upper: ${p.exercise}`)
  })

  test('no pulling pattern leaks onto a push day', () => {
    const plan = buildMicroSession(LIB, brief('push'))
    for (const p of plan.plan) assert.ok(!['horizontal_pull', 'vertical_pull'].includes(p.pattern), `pull leaked onto push: ${p.exercise}`)
  })
})

describe('§7 — role-first set allocation', () => {
  test('no isolation out-sets a compound that trains the same muscle (the screenshot regression)', () => {
    for (const split of ['lower', 'upper', 'full_body', 'push', 'pull']) {
      const plan = buildMicroSession(LIB, brief(split, 'hypertrophy', 80, 1.1))
      for (const m of MUS) {
        let maxCompound = 0, maxIso = 0
        for (const p of plan.plan) {
          if (!((byName[p.exercise].muscles[m] || 0) > 0)) continue
          if (isIso(p)) maxIso = Math.max(maxIso, p.sets); else maxCompound = Math.max(maxCompound, p.sets)
        }
        if (maxCompound > 0) assert.ok(maxIso <= maxCompound, `${split}/${m}: iso ${maxIso} > compound ${maxCompound}`)
      }
    }
  })

  test('the anchor carries the most (or tied-most) working sets in the session', () => {
    const plan = buildMicroSession(LIB, brief('lower', 'hypertrophy', 80, 1.1))
    const anchor = plan.plan.find((p) => p.isAnchor)
    const maxSets = Math.max(...plan.plan.map((p) => p.sets))
    assert.equal(anchor.sets, maxSets, `anchor ${anchor.sets} < max ${maxSets}`)
  })

  test('isolation sets never exceed the isolation ceiling (≤3 at scalar 1)', () => {
    const plan = buildMicroSession(LIB, brief('upper', 'hypertrophy', 90, 1))
    for (const p of plan.plan) if (isIso(p)) assert.ok(p.sets <= 3, `${p.exercise} iso has ${p.sets} sets`)
  })

  test('compound volume scales with the session-volume scalar (deload < accumulation)', () => {
    // generous ceilings + time so the SCALAR drives volume, not the budget/ceiling
    const roomy = (scalar) => { const b = brief('lower', 'hypertrophy', 200, scalar); MUS.forEach((m) => { if (b.ceilings[m] < 90) b.ceilings[m] = 90 }); return b }
    const anchorSets = (scalar) => buildMicroSession(LIB, roomy(scalar)).plan.find((p) => p.isAnchor).sets
    const lo = anchorSets(0.5), mid = anchorSets(1.0), hi = anchorSets(1.5)
    assert.ok(lo <= mid && mid <= hi, `not monotonic: ${lo} ${mid} ${hi}`)
    assert.ok(lo < hi, `deload (${lo}) should be below accumulation (${hi})`)
  })
})

describe('selection-fixes handoff round 1 (§F1–F5)', () => {
  const SPLITS = ['lower', 'upper', 'full_body', 'push', 'pull']

  // F1 — near-duplicate selection guard (flat cosine, no pattern-scoping after r2 §R1)
  test('F1 — no two selected movements exceed dup_thresh (unless forced + logged)', () => {
    for (const split of SPLITS) {
      const plan = buildMicroSession(LIB, brief(split, 'hypertrophy', 80, 1.1))
      const res = plan.plan.filter((p) => p.kind !== 'conditioning')
      const forced = new Set(plan.selection.nearDuplicate.map((n) => n.exercise))
      for (let i = 0; i < res.length; i++) for (let j = i + 1; j < res.length; j++) {
        const r = redundancy(byName[res[i].exercise], byName[res[j].exercise])
        if (r > MICRO_CFG.dup_thresh)
          assert.ok(forced.has(res[i].exercise) || forced.has(res[j].exercise),
            `${split}: near-dup ${res[i].exercise} & ${res[j].exercise} (r=${r.toFixed(3)}) not logged`)
      }
    }
  })

  test('F1 — the Lower sample no longer produces two reverse-band deadlifts', () => {
    const plan = buildMicroSession(LIB, brief('lower', 'hypertrophy', 80, 1.1))
    const dls = plan.plan.filter((p) => /reverse band/i.test(p.exercise) && /deadlift/i.test(p.exercise))
    assert.ok(dls.length <= 1, `still two reverse-band deadlifts: ${dls.map((d) => d.exercise).join(', ')}`)
  })

  // F2 — compound-preferred coverage (the assertion that was passing vacuously)
  test('F2 — every required slot with compound members is covered by a tier ≤ 2 compound', () => {
    for (const split of ['upper', 'push', 'pull', 'full_body']) {
      const plan = buildMicroSession(LIB, brief(split, 'hypertrophy', 90, 1.1))
      REQUIRED_PATTERNS[split].forEach((slot, si) => {
        const pats = Array.isArray(slot) ? slot : [slot]
        const hasCompound = pats.some((pt) => LIB.some((e) => patternOf(e) === pt && isCompound(e)))
        if (!hasCompound) return
        const coverName = plan.selection.coveredBy[si]
        if (!coverName) return // dropped (budget) → reported in uncovered, not an F2 violation
        assert.ok(tierOf(byName[coverName]) <= 2,
          `${split} slot ${si} [${pats}] covered by non-compound ${coverName} (tier ${tierOf(byName[coverName])})`)
      })
    }
  })

  // F3 — deficit-weighted fill
  test('F3 — every fill pick serves a real (under-target) deficit', () => {
    for (const split of SPLITS) {
      const plan = buildMicroSession(LIB, brief(split, 'hypertrophy', 80, 1.1))
      for (const f of plan.selection.fillOpened)
        assert.ok(f.servedDeficit, `${split}: fill pick ${f.exercise} served no deficit`)
    }
  })

  // F4 — Cuban Press re-familied to a rotator-prehab isolation
  test('F4 — DB Cuban Press is an isolation, never a vertical-push compound', () => {
    const cuban = byName['DB Cuban Press']
    assert.equal(cuban.family, 'rotator_prehab')
    assert.equal(patternOf(cuban), 'isolation_fill')
    assert.equal(isCompound(cuban), false)
    assert.equal(tierOf(cuban), 3)
    for (const split of ['upper', 'push', 'full_body']) {
      const pick = buildMicroSession(LIB, brief(split, 'hypertrophy', 90, 1.1)).plan.find((p) => p.exercise === 'DB Cuban Press')
      if (pick) assert.notEqual(pick.pattern, 'vertical_push')
    }
  })

  // F5 — unilateral set accounting (time costs 2×, stimulus per-side parity)
  test('F5 — a unilateral movement costs 2× the per-set time of a bilateral one', () => {
    const base = byName['BB Split Squat']
    const t = (e) => _internals.perSetTime(e, 0.7, 'hypertrophy', MICRO_CFG)
    const uni = t({ ...base, isUnilateral: true })
    const bil = t({ ...base, isUnilateral: false })
    assert.ok(Math.abs(uni - 2 * bil) < 1e-6, `unilateral ${uni} ≠ 2 × bilateral ${bil}`)
  })

  test('F5 — a session with a unilateral anchor stays within the time budget', () => {
    const plan = buildMicroSession(LIB, brief('lower', 'hypertrophy', 80, 1.1))
    assert.ok(plan.used_min <= plan.budget_min, `used ${plan.used_min} > budget ${plan.budget_min}`)
    const sumEst = plan.plan.reduce((a, p) => a + (p.est_min || 0), 0)
    assert.ok(sumEst <= plan.budget_min + 0.5, `Σ est_min ${sumEst.toFixed(1)} > budget ${plan.budget_min}`)
  })
})

describe('selection-fixes handoff round 2 (§R2–R3)', () => {
  const SPLITS = ['lower', 'upper', 'full_body', 'push', 'pull']

  // R2 — bilateral-preferred anchor: the centrepiece lift should be a loadable bilateral
  // compound, not a balance-limited unilateral one (which also costs 2× time).
  test('R2 — the anchor is a bilateral compound whenever a fresh one exists', () => {
    for (const split of SPLITS) {
      const plan = buildMicroSession(LIB, brief(split, 'hypertrophy', 80, 1.1))
      const anchor = plan.plan.find((p) => p.isAnchor)
      assert.ok(anchor, `${split}: no anchor`)
      const a = byName[anchor.exercise]
      // a fresh bilateral compound in the anchor's pattern must exist for this to bind
      const bilatExists = LIB.some((e) => patternOf(e) === anchor.pattern && isCompound(e) && !isUnilateral(e))
      if (bilatExists) assert.equal(isUnilateral(a), false, `${split}: anchor ${anchor.exercise} is unilateral`)
    }
  })

  // R3 — full_body requires squat AND hinge (separate slots), so the posterior chain
  // can't vanish behind a "one of" slot.
  test('R3 — a full_body session contains ≥1 squat AND ≥1 hinge', () => {
    const pats = new Set(buildMicroSession(LIB, brief('full_body', 'hypertrophy', 80, 1.1)).plan.map((p) => p.pattern))
    assert.ok(pats.has('squat'), 'full_body missing a squat')
    assert.ok(pats.has('hinge'), 'full_body missing a hinge')
  })
})

describe('determinism', () => {
  test('identical brief → identical selection', () => {
    const a = buildMicroSession(LIB, brief('full_body')).plan.map((p) => p.exercise)
    const b = buildMicroSession(LIB, brief('full_body')).plan.map((p) => p.exercise)
    assert.deepEqual(a, b)
  })

  test('no requiredPatterns ⇒ pure knapsack (backward compatible, no anchor)', () => {
    const b = brief('full_body')
    delete b.requiredPatterns; delete b.splitPatterns
    const plan = buildMicroSession(LIB, b)
    assert.ok(plan.plan.length > 0)
    assert.equal(plan.plan.filter((p) => p.isAnchor).length, 0, 'no anchor without requiredPatterns')
  })
})
