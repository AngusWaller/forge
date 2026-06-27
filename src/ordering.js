// The micro ORDERING layer (docs/micro-ordering-layer-handoff.md).
//
// Sits between the knapsack selector (buildMicroSession → what + how many sets)
// and the rendered session (in what order). This is a CONSTRAINT layer, not an
// optimizer: hard tier precedence, hard adjacency constraints, soft tie-breakers.
// No scored objective — the knapsack is the only optimization in the micro engine.
//
// Four passes:
//   1. Tiering            — coarse hard order (power → heavy → secondary → iso → core)
//   2. Within-tier sort   — regime-weighted priority key (orders what tiers leave free)
//   3. Interference repair — separate near-identical movements (the RDL-after-deadlift fix)
//   4. Soft prefs         — equipment-flow tie-breaks (supersets deferred)
//
// Pure & deterministic per input: stable sort + name tie-breaks + bounded repair.
import { ORDER_THRESHOLDS as T, attrsForFamily, tierOf, loadProxy, domMuscle, interference } from './orderingSeeds'

// Symmetric adjacency clash for the ordering layer: would placing A and B next to each
// other leave either's prime movers pre-fatigued? Uses interference in BOTH directions
// (fixes r2 §R1 — redundancy() is now cosine "same movement?", which is the wrong question
// for adjacency; ordering must use the prime-mover interference metric).
const clash = (a, b) => Math.max(interference(a, b), interference(b, a))

// Pass-2 priority weights by regime. Strength/peaking lead with the heaviest, most
// axial work while fresh; hypertrophy/bridge lead with priority (bring-up) muscles.
const REGIME_W = {
  strength: { prio: 0.6, load: 1.0, stab: 0.2, axial: 0.8 },
  peaking: { prio: 0.6, load: 1.0, stab: 0.2, axial: 0.9 },
  hypertrophy: { prio: 1.0, load: 0.5, stab: 0.5, axial: 0.2 },
  bridge: { prio: 0.9, load: 0.6, stab: 0.4, axial: 0.3 },
}
const DEFAULT_ATTRS = { isCompound: true, axialLoad: 0.3, cnsDemand: 0.5, stability: 0.5, isExplosive: false }

const single = (it) => ({ kind: 'single', exercises: [it] })
const dedup = (a) => Array.from(new Set(a))

// Order a set of selected exercises. `items` may be engine records directly, or
// wrappers carrying the record on `.rec` (e.g. micro plan items). `ctx`:
//   { regime, musclePriority?:{muscle->weight}, preExhaustMuscles?, supersetsEnabled? }
// Returns { order:[items reordered], blocks, diagnostics:{firedRules, acceptedViolations} }.
export function orderSession(items, ctx = {}) {
  const regime = ctx.regime || 'hypertrophy'
  const Wt = REGIME_W[regime] || REGIME_W.hypertrophy
  const mp = ctx.musclePriority || {}
  const pre = new Set(ctx.preExhaustMuscles || [])
  const fired = [], accepted = []
  const recOf = (it) => it.rec || it

  if (items.length <= 1) {
    return { order: items.slice(), blocks: items.map(single), diagnostics: { firedRules: [], acceptedViolations: [] } }
  }

  // derive per-item ordering fields
  const E = items.map((it) => {
    const r = recOf(it)
    const a = attrsForFamily(r.family) || DEFAULT_ATTRS
    return { it, r, name: r.name, tier: tierOf(r), ax: a.axialLoad, stab: a.stability, iso: !a.isCompound, lead: domMuscle(r), anchor: !!it.isAnchor }
  })
  fired.push('pass1:tier', 'pass2:priority')

  // ── Pass 2: regime-weighted priority key (a sort key, not an objective) ──
  // ANCHOR_BONUS dominates so the selector's designated primary lift leads its
  // tier instead of whatever out-loads it (handoff §4 — the "always deadlift-first" fix).
  const priority = (e) => (e.anchor ? T.ANCHOR_BONUS : 0)
    + Wt.prio * (mp[e.lead] != null ? mp[e.lead] : 1) + Wt.load * loadProxy(e.r) + Wt.stab * e.stab + Wt.axial * e.ax
  E.forEach((e) => { e.prio = priority(e) })

  // group by tier; sort each tier by priority desc, name tie-break (determinism)
  const tiers = [0, 1, 2, 3, 4].map((t) =>
    E.filter((e) => e.tier === t).sort((a, b) => (b.prio - a.prio) || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0)))

  // compound-before-isolation for the same lead muscle, within a tier (rule 2).
  // Cross-tier this is automatic (compounds live in tiers ≤2, isolation in 3); this
  // catches the rare same-tier mix. Pre-exhaust inverts for the listed muscles.
  tiers.forEach((grp) => enforceCompoundFirst(grp, pre, fired))

  // ── Pass 3: interference repair, within each tier (constrained — never crosses a
  // tier boundary, so tier precedence stays inviolable) ──
  const repaired = tiers.map((grp) => repairTier(grp, accepted, fired))
  const seq = repaired.flat()

  // axial / CNS stacking check across the whole sequence (best-effort)
  axialWindowCheck(seq, accepted, fired)

  // ── Pass 4: soft equipment-flow tie-breaks (only among still-interchangeable
  // neighbours; supersets/pre-exhaust deferred behind flags) ──
  equipmentFlow(seq, fired)

  return {
    order: seq.map((e) => e.it),
    blocks: seq.map((e) => single(e.it)),
    diagnostics: { firedRules: dedup(fired), acceptedViolations: accepted },
  }
}

// Within a tier, ensure every compound precedes the isolations that share its lead
// muscle (rule 2). Pre-exhaust muscles invert (isolation first). Stable.
function enforceCompoundFirst(grp, pre, fired) {
  let moved = false
  for (let i = 0; i < grp.length; i++) {
    for (let j = i + 1; j < grp.length; j++) {
      if (grp[i].lead !== grp[j].lead) continue
      const inv = pre.has(grp[i].lead)
      // want compound first (or, if pre-exhaust, isolation first)
      const wrong = inv ? (!grp[i].iso && grp[j].iso) : (grp[i].iso && !grp[j].iso)
      if (wrong) { const [x] = grp.splice(j, 1); grp.splice(i, 0, x); moved = true }
    }
  }
  if (moved) fired.push(pre.size ? 'pass2:preexhaust' : 'pass2:compound-first')
}

// Greedy interference-aware sequencing within one tier. Walk priority order; if the
// next-highest-priority candidate would sit within SEP_MIN of an already-placed
// high-overlap sibling, defer it and place the next non-conflicting candidate. When
// nothing avoids the conflict (too few movements), accept it and keep priority order.
// Never crosses a tier boundary, so tier precedence (Pass 1) stays inviolable.
function repairTier(grp, accepted, fired) {
  const placed = []
  const remaining = grp.slice()
  const lookback = Math.max(1, T.SEP_MIN - 1)
  let didRepair = false
  while (remaining.length) {
    let pick = -1
    for (let i = 0; i < remaining.length; i++) {
      let clash = false
      // directional: a recently PLACED (earlier) exercise fatiguing this CANDIDATE's
      // (later) prime movers is the violation — interference(earlier → later).
      for (let k = 1; k <= lookback && k <= placed.length; k++) {
        if (interference(placed[placed.length - k].r, remaining[i].r) > T.INTERFERE_THRESH) { clash = true; break }
      }
      if (!clash) { pick = i; break }
    }
    if (pick === -1) {
      // every remaining candidate clashes with the recent window — take the
      // highest-priority one (remaining is priority-sorted) and record it.
      pick = 0
      const c = remaining[0]
      for (let k = 1; k <= lookback && k <= placed.length; k++) {
        const p = placed[placed.length - k]
        const ov = interference(p.r, c.r)
        if (ov > T.INTERFERE_THRESH) accepted.push({ type: 'interference', a: p.name, b: c.name, interference: +ov.toFixed(2) })
      }
    } else if (pick > 0) {
      didRepair = true
    }
    placed.push(remaining.splice(pick, 1)[0])
  }
  if (didRepair) fired.push('pass3:interference-repair')
  return placed
}

// Scan windows of W consecutive movements; flag any whose summed axial load exceeds
// AXIAL_CAP. Best-effort: attempt one within-tier swap to relieve it, else record.
function axialWindowCheck(seq, accepted, fired) {
  const W = T.W
  for (let i = 0; i + W <= seq.length; i++) {
    const win = seq.slice(i, i + W)
    const sum = win.reduce((s, e) => s + e.ax, 0)
    if (sum <= T.AXIAL_CAP) continue
    // try to swap the highest-axial item in the window with a lower-axial, same-tier
    // item outside the window that would drop the sum under the cap. The anchor is
    // PINNED to its lead position — never swapped in or out (handoff §10 anchor-leads
    // outranks best-effort axial relief here).
    let hi = null
    for (const e of win) { if (e.anchor) continue; if (!hi || e.ax > hi.ax) hi = e }
    let swapped = false
    if (hi) {
      for (let j = 0; j < seq.length; j++) {
        if (j >= i && j < i + W) continue
        const o = seq[j]
        if (o.anchor) continue
        if (o.tier === hi.tier && o.ax < hi.ax && sum - hi.ax + o.ax <= T.AXIAL_CAP) {
          const a = seq.indexOf(hi)
          ;[seq[a], seq[j]] = [seq[j], seq[a]]
          swapped = true; fired.push('pass3:axial-relief'); break
        }
      }
    }
    if (!swapped) accepted.push({ type: 'axial-window', at: i, sum: +sum.toFixed(2), movements: win.map((e) => e.name) })
  }
}

// Soft tie-break: among adjacent SAME-TIER neighbours that don't break an interference
// separation, pull together movements that share equipment to cut station-hopping.
function equipmentFlow(seq, fired) {
  const equip = (r) => (r.barbell ? 'bb' : r.machine ? 'mc' : 'free')
  let moved = false
  for (let i = 1; i < seq.length - 1; i++) {
    const a = seq[i - 1], b = seq[i], cN = seq[i + 1]
    // never move the pinned anchor for a soft equipment-flow tie-break
    if (b.anchor || cN.anchor) continue
    // if i and i+1 are same tier, and swapping groups equipment with i-1 without
    // creating an interference clash, do it.
    if (b.tier !== cN.tier) continue
    if (equip(a.r) === equip(cN.r) && equip(a.r) !== equip(b.r)) {
      if (clash(a.r, cN.r) <= T.INTERFERE_THRESH && clash(b.r, seq[i + 2] ? seq[i + 2].r : { muscles: {} }) <= T.INTERFERE_THRESH) {
        ;[seq[i], seq[i + 1]] = [seq[i + 1], seq[i]]; moved = true
      }
    }
  }
  if (moved) fired.push('pass4:equipment-flow')
}
