# Micro Ordering Layer — Handoff

> Sits between the knapsack selector (`buildMicroSession`) and the rendered/logged
> session. The knapsack answers **what exercises + how many sets**; this layer answers
> **in what order**. Companion to the macro docs; same conventions.
>
> **Core principle:** this is a *constraint* layer, not an optimizer. The knapsack is the
> only optimization in the micro engine. Ordering is governed by hard precedence rules,
> hard adjacency constraints, and soft tie-breakers — never a scored objective. Do not try
> to make an order "emerge" from weights; it won't, and that's why the current sequencing
> disappoints.

---

## 1. Where it sits

```
macro brief ─► buildMicroSession (knapsack)  ─►  [ORDERING LAYER]  ─►  session
                 selects exercises + sets         arranges them          (render/log)
```

Input is the unordered set of selected exercises (each already carrying its sets / reps /
RIR / load from the knapsack). Output is an ordered list — optionally grouped into superset
blocks — plus diagnostics. The layer never changes *which* exercises or *how many* sets;
it only orders and (optionally) groups.

---

## 2. Data contract

```ts
interface SelectedExercise {
  id: string;
  sets: number; reps: number; rir: number; load: number;   // from the knapsack, untouched
  primary: Record<string, number>;    // muscle -> involvement score (library)
  secondary: Record<string, number>;  // muscle -> involvement score (library)
  // ordering attributes (see §3):
  isCompound: boolean;                 // multi-joint
  isExplosive: boolean;                // olympic / speed / plyo
  axialLoad: number;                   // spinal/systemic loading, 0..1
  cnsDemand: number;                   // 0..1
  stability: number;                   // 1 = free/unstable .. 0 = fixed machine
  equipment: string;                   // for flow grouping
  muscleGroup: string;                 // coarse group (for tier-4 routing: abs/calves)
  isAnchor?: boolean;                  // session's designated primary lift (selector sets this)
}

interface OrderContext {
  regime: 'hypertrophy'|'bridge'|'strength'|'peaking';
  musclePriority: Record<string, number>;   // from macro planWeights / emphasis
  preExhaustMuscles?: string[];             // optional, default []
  supersetsEnabled?: boolean;               // optional, default false
}

interface OrderedSession {
  blocks: { kind: 'single'|'superset'; exercises: SelectedExercise[] }[];
  diagnostics: { firedRules: string[]; acceptedViolations: string[] };
}
```

---

## 3. Required exercise attributes

You already have per-exercise **muscle scores** (drives overlap, §5) and likely energy-system
tags. The ordering layer additionally needs, per library entry:

| Attr | Meaning | If missing |
|---|---|---|
| `isCompound` | multi-joint | derive from joint count / muscle-score spread |
| `isExplosive` | olympic/speed/plyo | tag a small list; default false |
| `axialLoad` | spinal/systemic load 0..1 | seed from movement family (squat/dead/row/OHP high; machine/iso low) |
| `cnsDemand` | neural demand 0..1 | correlate with load × compound; seed by family |
| `stability` | free=1 … machine=0 | from equipment type |
| `equipment` | station, for flow | already present |

These are static library attributes — author once, not computed per session. Adding them to
the 295-exercise dataset is the only data-side prerequisite.

---

## 4. The pipeline

Four passes. The first two build a sensible base order; the third enforces hard adjacency
constraints; the fourth applies soft preferences in whatever freedom remains.

### Pass 1 — Tiering (coarse order, hard)
Each exercise lands in exactly one tier; tiers are concatenated in order. Tier boundaries
are inviolable.

```
tier(ex):
  if ex.isExplosive:                      return 0   # power / olympic / speed — max skill, fresh
  if ex.isCompound and ex.cnsDemand>=CNS_HEAVY: return 1   # heavy multi-joint barbell
  if ex.isCompound:                       return 2   # secondary / machine / unilateral compounds
  if ex.muscleGroup in {abs,calves,neck,forearms}: return 4   # low-systemic, typically last
  return 3                                            # isolation (single-joint)
```

### Pass 2 — Within-tier priority (orders inside each tier)
A composite priority key, **regime-weighted**. This is a sort key, not an objective — it only
orders exercises that the constraints leave interchangeable.

```
priority(ex) =  (ex.isAnchor ? ANCHOR_BONUS : 0)        # designated primary leads, always
             +  w_prio  * musclePriority[leadMuscle(ex)]
             +  w_load  * norm(ex.load)
             +  w_stab  * ex.stability
             +  w_axial * ex.axialLoad
sort each tier by priority desc; tie-break by ex.id (determinism)
```
`ANCHOR_BONUS` is large enough to dominate the other terms, so the session's designated primary
lift (set by the selector — see §9) leads its tier rather than whatever happens to out-load it.
This is the fix for "always deadlift-first": leading is decided by *what the day is built around*,
not by raw load. Without an anchor flag the bonus is zero and the key behaves as before.

Regime weights (starting values — tune):
- strength/peaking: emphasise `w_load`, `w_axial` (heaviest, most axial first while fresh)
- hypertrophy/bridge: emphasise `w_prio` (bring-up muscles first), `w_stab`

### Pass 3 — Constraint repair (hard adjacency, the part that fixes your pain)
Scan the linear order and repair violations with **constrained local swaps** — swaps may only
move an exercise within positions that preserve Pass-1 tiers and the compound-before-isolation
rule (§6). Two violation types:

- **Interference adjacency:** `interference(A→B) > INTERFERE_THRESH` for an earlier A and later B
  within `SEP_MIN` (the deadlift→Nordic / RDL-after-deadlift case — see §5).
- **Axial/CNS stacking:** in any window of `W` consecutive exercises, `Σ axialLoad > AXIAL_CAP`.

For each violation, find the nearest legal swap that increases separation / lowers the window
sum. Bounded iterations. If no legal swap exists (too few exercises, everything overlaps),
record an `acceptedViolation` and leave the more important exercise (higher priority) earlier.

### Pass 4 — Soft preferences (tie-breakers only)
Applied only among exercises still interchangeable after Pass 3:
- **Equipment flow:** group same-`equipment` neighbours to cut station-hopping.
- **Superset pairing** (if `supersetsEnabled`): see §7.
These never override tiers or constraints.

---

## 5. The interference metric

Interference is **directional and prime-mover-weighted**, not a symmetric similarity. The
question for ordering is not "how alike are A and B" but "does the earlier exercise A leave B's
prime movers already fatigued." A symmetric cosine over full muscle vectors *under-detects* the
most common case — a broad compound followed by a narrow isolation — because the compound's many
secondary muscles dilute the similarity even when it hammers the one muscle the later movement
depends on. Deadlift → Nordic curl is the canonical miss: cosine comes out moderate and the pair
slips under threshold, so Pass 3 never fires.

Definition (forward, A done before B):

```
                       Σ_m  B.primary[m] · invol_A[m]
interference(A → B) =  ──────────────────────────────
                              Σ_m  B.primary[m]
```
- `B.primary[m]` — B's **prime-mover** involvement in muscle m. B's secondary muscles don't
  define what B needs *fresh*, so they're excluded from the weighting.
- `invol_A[m]` — A's total involvement (`primary[m] + SEC_W·secondary[m]`), normalised to [0,1]
  by dividing by A's max muscle score, so a broad lift isn't penalised merely for breadth.
- Result ∈ [0,1]: the share of B's prime-mover demand landing on muscles A already worked.

Adjacency violation: for positions i < j within `SEP_MIN`,
`interference(ex_i → ex_j) > INTERFERE_THRESH`. Pass 3 separates the pair.

**Symmetric needs** — the selection diversity penalty (§9), the near-dup guard, and superset
eligibility (§7) — ask a DIFFERENT question ("are these the same KIND of movement?") and use a
DIFFERENT metric (corrected in `micro-selection-fixes-r2-handoff.md` §R1):
```
muscleVec(ex)[m] = primary[m] + SEC_W · secondary[m]
redundancy(A,B)  = cosine( muscleVec(A), muscleVec(B) )      # symmetric, 0..1
```
The earlier `redundancy = max(interference(A→B), interference(B→A))` inherited interference's
prime-mover *concentration* bias: a lat-dominated complement (row↔pulldown ≈0.86) outscored a
literal clone (two deadlifts ≈0.83), inverting the near-dup guard. Cosine fixes it — a broad lift
only matches another equally broad lift (a clone ≈1.0), not a narrow complement (≈0.75). The exact
property that made cosine WRONG for ordering (it dilutes deadlift→Nordic) makes it RIGHT here.
**`interference` and `redundancy` are now two distinct functions — do not collapse them.** Supersets
require LOW redundancy; the diversity penalty discourages HIGH redundancy; the near-dup guard forbids
near-1.0.

Worked checks (turn these into unit tests — see §10):
- **deadlift → Nordic:** Nordic prime mover = hamstrings; deadlift involves hamstrings heavily ⇒
  interference ≈ 0.8, **fires**. (The symmetric cosine missed this — the bug you hit.)
- **bench → leg curl:** leg-curl prime mover = hamstrings; bench ≈ 0 there ⇒ ≈ 0, quiet.
- **squat → leg extension:** quad prime mover, squat quad-heavy ⇒ ≈ 0.9, fires (use the
  pre-exhaust flag if you *deliberately* want iso-after-compound for that muscle).

Starting thresholds (tune against real sessions). Note the **two scales** since the §R1 split:
`INTERFERE_THRESH ≈ 0.5` lives on the *interference* scale; `DUP_THRESH = 0.95` (near-dup guard)
and `SUPERSET_MAX ≈ 0.30` (superset eligibility) live on the *cosine redundancy* scale.
(`DUP_THRESH` is 0.95, not the 0.90 first estimated: in this library lats-dominant complements
like row↔pulldown measure 0.91, so the guard must sit in the gap above them and below clones=1.0.)
`SEP_MIN = 2` (≥1 exercise between), `W = 3`, `AXIAL_CAP ≈ 2.0`, `CNS_HEAVY ≈ 0.6`, `SEC_W ≈ 0.5`.
`INTERFERE_THRESH`/`DUP_THRESH`/`SUPERSET_MAX` replace the old `OVERLAP_THRESH`.

---

## 6. Rule priority (conflict resolution)

When rules conflict, higher wins:

1. **Tier precedence** (Pass 1) — inviolable.
2. **Compound-before-isolation for the same primary muscle** — inviolable, *unless* that muscle
   is in `preExhaustMuscles` (then invert for that muscle only).
3. **Interference separation + axial windowing** — hard if a legal swap exists, else
   best-effort (minimise max overlap / window sum) and record the accepted violation.
4. **Within-tier priority** (Pass 2) — orders everything the above leaves free.
5. **Soft pairing / equipment flow** (Pass 4) — tie-breakers only.

---

## 7. Optional extensions (flag-gated, off by default)

- **Supersets** (`supersetsEnabled`): pair exercises with **low** overlap — antagonists
  (push/pull, quad/ham) or unrelated muscles — into `superset` blocks rendered adjacent on
  purpose. Never superset a high-overlap pair (that is the interference problem, inverted).
  Antagonist pairs preferred via an antagonist table.
- **Pre-exhaustion** (`preExhaustMuscles`): inverts rule 2 for the listed muscles only
  (isolation before compound), for advanced hypertrophy intent.

Both are additive; the core layer ships as a flat ordered list without them.

---

## 8. Determinism & edge cases

- **Deterministic (per input):** stable sort + `id` tie-breaks + bounded deterministic repair ⇒
  the same selected set always yields the same order. Scoped *within* an input set, not across
  weeks — selection re-derives each session (see §9), so the order legitimately changes as the
  exercises rotate. Per-input determinism is what tests rely on and what stops a mid-session
  recompute reshuffling the list under the user.
- **Too few exercises / unavoidable overlap** (e.g. an arm-only day): relax Pass-3 to
  best-effort, keep Pass-1/2 hard, order the overlapping pair by load desc.
- **Single exercise:** trivial passthrough.
- **All constraints satisfiable many ways:** Pass-2 priority + Pass-4 soft prefs decide,
  deterministically.

---

## 9. Interaction with the selector

The ordering layer and the knapsack share one metric family — `interference()` / `redundancy()`
(§5) — used at opposite ends of the same problem.

- **Selection (prevention, upstream):** the knapsack re-selects every session, tracking
  muscle-group exhaustion history to rotate movements and avoid repeats. It uses `redundancy()`
  as an **intra-session diversity penalty** so it also avoids stacking near-identical movements
  *within* one session (e.g. deadlift + RDL + good morning on the same day). The exhaustion
  tracker enforces diversity *across* sessions; this enforces it *within* one. The selector also
  designates a **primary anchor** and enforces **movement-pattern coverage** — see the companion
  `micro-selection-coverage-handoff.md`, which is where session *coherence* (a chosen main lift +
  one exercise per major pattern) actually comes from. Ordering can only arrange what selection
  hands it; a balanced order requires a balanced selection.
- **Ordering (repair, downstream):** Pass 3 uses directional `interference()` to separate any
  high-interference pairs that still slip through, and honours the selector's `isAnchor` flag so
  the designated primary leads (Pass 2).

Same metric family: prevention in selection, repair in ordering. When Pass 3 records an
`acceptedViolation` (§8) — interference it couldn't separate — that is also a **signal that the
selector handed over a redundant set**: a free feedback channel from ordering back to
selection-tuning.

**Order does not feed the exhaustion tracker.** Muscle-group exhaustion is a volume × load
aggregate over the session, which is order-invariant — leg press before or after squat doesn't
change total quad volume. Order affects per-set *performance* (a compound done last underperforms)
but not the muscle-group tallies the tracker consumes. So the tracker stays fed by logged
volume/load only, and ordering remains a pure downstream arrangement.

**Stability across weeks (resolved):** because selection re-derives each session, there is no
week-to-week exercise-order guarantee, and that's intended. Determinism is therefore scoped to
*per input* (§8). What the user gets instead is **structural familiarity** — because Pass 2 orders
by attributes, not exercise identity, the session *shape* stays constant (heaviest compound first,
isolation trailing, core late) even as the specific lifts rotate.

---

## 10. Validation / regression targets

- **Tier monotonicity:** no tier-k exercise precedes a tier-(k−1) exercise.
- **Compound-before-isolation:** per primary muscle, every compound precedes its isolations
  (unless that muscle is pre-exhaust).
- **deadlift→Nordic regression (the headline test):** the §5 worked checks as assertions —
  `interference(deadlift→nordic) > INTERFERE_THRESH` (fires), `interference(bench→leg_curl) ≈ 0`
  (quiet). This is the exact miss the symmetric cosine produced; it must now fire.
- **Interference separation:** for any earlier→later pair within `SEP_MIN`,
  `interference(A→B) ≤ INTERFERE_THRESH` whenever a legal swap exists to separate them.
- **Anchor leads:** the `isAnchor` exercise is at position 1 (or first within its tier when a
  tier-0 explosive precedes it). "Heaviest" no longer implies "first" unless it's the anchor.
- **Axial window:** no window of `W` exceeds `AXIAL_CAP` when a legal repair exists.
- **Priority-muscle-earlier:** a bring-up muscle's lead exercise precedes same-tier
  non-priority exercises.
- **Determinism:** identical input ⇒ byte-identical output.
- **Superset safety (when enabled):** no `superset` block contains a pair with
  `redundancy > SUPERSET_MAX`.

---

## 11. Open items / decisions for you

- **Supersets:** in scope for v1, or defer? (Changes output shape to grouped blocks.)
- **Pre-exhaustion:** support the flag now, or leave the hook unused?
- **Threshold calibration:** the §5 starting values are seeds. Best calibrated by running the
  layer over a batch of real sessions and eyeballing the orders — happy to help tune once the
  attributes are populated.
- **Attribute backfill:** confirm which of §3's attributes the 295-exercise library already
  carries vs needs adding (`axialLoad`, `cnsDemand`, `stability`, `isExplosive` are the likely
  gaps).

_Resolved:_ **Stability across weeks** — selection re-derives each session, so no cross-week order
guarantee; determinism scoped per-input, structural familiarity instead (see §9).
```
