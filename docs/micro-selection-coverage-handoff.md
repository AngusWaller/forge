# Micro Selection — Coverage & Anchor Addendum

> Addendum to `buildMicroSession` (the knapsack selector). Companion to
> `micro-ordering-layer-handoff.md` and `micro-attribute-seeds-handoff.md`.
>
> **Why this exists:** the ordering layer can only arrange what selection hands it. A pure
> per-muscle-volume knapsack is satisfied by a posterior-chain-and-isolation grab-bag (deadlift +
> Nordic + leg-ext + curls…), which no arranger can turn into a coherent session. The coherence in
> a PT-written plan — *one chosen main lift + roughly one exercise per major movement pattern* — is
> a property of **what was selected**. This addendum adds that property: a **primary anchor** and a
> **movement-pattern coverage** constraint, turning selection from "fit muscle volume" into
> "fit muscle volume **subject to** a balanced movement skeleton."

---

## 1. The shape of the change

Replace the single knapsack pass with a **three-phase build** (skeleton → cover → fill). This
mirrors how a coach builds a day and keeps each phase simple and testable.

```
Phase 0  ANCHOR    choose + force-include the day's primary lift
Phase 1  COVER     one exercise per required movement pattern (anchor counts as one)
Phase 2  FILL      knapsack the remaining time/volume budget for accessories
```

Phases 0–1 build the skeleton against patterns; Phase 2 is your existing knapsack, unchanged
except it runs on the *remaining* budget and carries a redundancy penalty (§5). Muscle-group
exhaustion tracking and macro emphasis still drive every pick — coverage constrains *which slots*
get filled, not *how* a slot is chosen, so rotation is preserved.

---

## 2. Movement patterns

A small fixed taxonomy. Every exercise maps to exactly one pattern, derivable from the `family`
tag in the seeds doc — no new per-exercise data.

| pattern | families |
|---|---|
| `squat` (knee-dominant) | squat_*, leg_press, hack, split_squat, lunge, step_up |
| `hinge` (hip-dominant) | deadlift_*, rdl, good_morning, hip_thrust, glute_ham_raise, cable_pull_through, back_extension |
| `horizontal_push` | bench_*, chest_press_machine, dip, push_up, chest_fly_* |
| `vertical_push` | ohp_*, shoulder_press_* |
| `horizontal_pull` | row_* , face_pull |
| `vertical_pull` | pull_up_chin_up, lat_pulldown |
| `power` | clean_*, snatch, jump_*, kb_swing, med_ball_throw |
| `isolation_fill` | curl_*, triceps_*, lateral_raise, rear_delt_fly, front_raise, calf_*, core_* |

`isolation_fill` and `power` are special: `power` is anchor-eligible only on power-focused days;
`isolation_fill` is never a *required* pattern — it's what Phase 2 fills with.

(Unilateral split-squats/lunges sit under `squat` here for coverage; if you later want a distinct
`unilateral` requirement, split them out — the machinery doesn't change.)

---

## 3. Required patterns per session

What must be covered is a per-session input, set by the split/macro — not hard-coded. Starting
templates:

```
full_body : [squat, hinge, horizontal_push, horizontal_pull, vertical_push|vertical_pull]
upper     : [horizontal_push, vertical_push, horizontal_pull, vertical_pull]
lower     : [squat, hinge, squat|hinge]            # second leg slot = unilateral/secondary
push      : [horizontal_push, vertical_push]        # + isolation_fill (triceps, delts)
pull      : [horizontal_pull, vertical_pull]        # + isolation_fill (biceps, rear delts)
```

> **full_body squat + hinge are SEPARATE required slots** (fixes r2 §R3) — not `squat|hinge`.
> They are not substitutes (different prime movers), so a "one of" let the whole posterior chain
> vanish on a full-body day. The extra required compound is absorbed by R2's bilateral-anchor time
> reclaim (apply R2 first).

`a|b` means "at least one of a or b satisfies this slot." A pattern already satisfied by the
anchor is struck from the list before Phase 1.

---

## 4. Phase 0 — Anchor

The anchor is the lift the session is *built around* — chosen before anything else, force-included,
and flagged `isAnchor = true` so the ordering layer leads with it (ordering §4 Pass 2) instead of
whatever out-loads.

```
primaryPattern = the highest-emphasis pattern coverable today
                 (from macro planWeights / split focus)
# bilateral-preferred pool (fixes r2 §R2): the anchor is the progressive-overload
# centrepiece, so prefer a loadable BILATERAL compound; a unilateral lift (balance-limited,
# 2× time) only anchors if no fresh bilateral compound exists in the primary pattern.
bilateralCompounds = { e ∈ primaryPattern : e.isCompound and not e.isUnilateral and notExhausted(e) }
anchorPool = bilateralCompounds if non-empty else compoundsIn(primaryPattern)
anchor = argmax over anchorPool of:
            tierRank (prefer T0/T1)              # the heaviest, most skill/CNS lift of the pattern
          , musclePriority match
          , freshness (low recent exhaustion for that pattern)   # tracker informs the *variation*
         tie-break by id
force-include anchor; flag isAnchor; deduct its sets/time from the budgets
```

Key point: exhaustion tracking chooses the **variation within** the anchor pattern (pause squat vs
high-bar vs front squat), not whether the pattern is trained. The day's *structure* is stable; the
*exercise* rotates — this is the structural-familiarity property from ordering §9.

If the primary pattern is too fatigued to anchor well, shift the anchor to the next-highest-emphasis
pattern rather than forcing a bad variation; log the shift.

---

## 5. Phase 1 — Coverage

For each still-uncovered required pattern (in descending emphasis order), select the best single
exercise:

```
for pattern in requiredPatterns sorted by emphasis desc:
    if pattern already covered (by anchor or a prior pick): continue
    candidate = argmax over exercises in pattern of:
                   volumeContribution to the session's per-muscle targets
                 , musclePriority match
                 , freshness (exhaustion-aware)
                 − DIVERSITY_W * maxRedundancyAgainstSelected   # §5: avoid echoing a pick
                 tie-break by id
    select candidate; deduct sets/time
```

`maxRedundancyAgainstSelected = max over already-selected s of redundancy(candidate, s)` — this is
the symmetric form of the ordering metric (ordering §5). It stops Phase 1 from, say, picking a
T-bar row for `horizontal_pull` right after a bent-over row anchor when a chest-supported row would
add the same coverage with less echo.

Budget guard: if remaining time can't cover all required patterns, cover the highest-emphasis ones
and drop the lowest, logging `uncoveredPattern`. Better to train 4 patterns well than 6 in scraps.

---

## 6. Phase 2 — Fill (existing knapsack, two tweaks)

Run your current knapsack on the **remaining** budget to top up per-muscle volume targets, with:

1. **Redundancy penalty:** subtract `DIVERSITY_W * maxRedundancyAgainstSelected` from each
   candidate's value (same primitive as Phase 1). This is the "selection = prevention" idea from
   ordering §9 — it's what stops three posterior-chain movements landing in one session, which is
   the upstream cause of the unarrangeable sets the ordering layer was choking on.
2. **No new required patterns:** Phase 2 may add a *second* exercise to an already-covered pattern
   (a second pressing movement is fine) — coverage is a floor, not a cap. It just can't happen
   *before* the floor is met, because Phases 0–1 already ran.

Everything else about the knapsack — time cap, per-muscle exhaustion limits — stays as-is, except
**set allocation**, which §7 changes: the per-muscle-first allocation is what starves your
compounds, so it's replaced by role-first allocation.

---

## 7. Set allocation (working-set volume)

**The problem you're seeing.** With a per-*muscle* set-equivalent allocation, a compound fills many
muscle buckets at once, so few of its sets are "needed"; an isolation fills one bucket, so volume
piles onto it. Net: compounds starved, isolations fat (your screenshot — deadlift 2, chins 1, but
curls 4, pullovers 3). That's backwards for stimulus and exhaustion. Raising global targets doesn't
fix it — it scales the inversion. The allocation *order* has to change.

**Fix: allocate role-first, then refine by muscle.** Reverse the dependency. Assign a base set
count by **role** (where hard working sets belong), then nudge ±1 to close per-muscle gaps —
instead of deriving sets from muscle targets and letting compounds fall out cheap.

```
1. ROLE FLOORS — assign each selected exercise its base sets by role:
       anchor              : ANCHOR_SETS         (e.g. 4–5)
       tier-1 compound     : COMPOUND_SETS       (e.g. 3)
       tier-2 compound     : SECONDARY_SETS      (e.g. 3)
       isolation_fill      : ISO_SETS            (e.g. 2)
       power               : POWER_SETS          (1–3, low by design — speed/CNS, not volume)
   scale all floors by the macro phase volume (see below) and round.

2. CEILINGS — cap isolation at ISO_SETS_MAX (e.g. 3). Leftover muscle deficit may NOT be
   resolved by exceeding an isolation cap; route it to a compound that also trains the muscle,
   or accept the deficit.

3. MUSCLE REFINE — with floors placed, if a muscle is still under target, add +1 set to the
   *highest-tier* exercise training it (compound before isolation), within the time budget and
   per-muscle exhaustion limit. If over budget, trim from the *lowest-tier* exercise first.
   Never let an isolation outrank a compound in set count for the same muscle.
```

This inverts the failure: the deadlift now carries 3–5 working sets because its floor says so, not
because it has to "earn" them by leaving muscle buckets unfilled; curls are capped so they can't
absorb the slack. Exhaustion lands on the lifts that should produce it.

**Phase-scaled floors (ties exhaustion to the macro).** The floors above are the *reference* (a
normal accumulation session). Scale them by the macro's session volume for the current block so the
micro inherits the periodisation instead of fighting it:

```
sets_floor(role) = round( REFERENCE_FLOOR[role] · sessionVolumeScalar )
```
where `sessionVolumeScalar` comes from the macro volume template `L` for the phase/week
(accumulation → >1, deload/peak → <1). So a hypertrophy accumulation week runs your compounds at 4–5
sets and genuinely fatigues; a peaking or deload week pulls them down automatically. If the
screenshot session was a low-volume week, that's *correct* low — but you now have the lever, and on
a normal week it'll load heavier.

**Exhaustion ≠ only sets.** Set count is the micro lever (above). Proximity-to-failure (RIR) is the
*macro's* effort wave — don't re-author it here. If a session should feel harder per set, that's a
macro RIR change (lower the wave, or flag a terminal AMRAP on the anchor), kept in one engine so
effort isn't authored twice.

---

## 8. What this fixes (trace against your bad session)

Your grab-bag was: deadlift, Nordic, iso pushups, plank-row, BB curls, leg-ext, hanging raise,
calf. Patterns present: hinge, hinge(Nordic), horizontal_push(pushups), isolation×4. **Two hinges,
no real pull, no vertical anything, no chosen anchor.** Under this addendum:

- Phase 0 picks an anchor for the day's emphasis (e.g. squat) and flags it → ordering leads with
  it, not the deadlift-by-load-default.
- Phase 1 forces `horizontal_pull` and `vertical_*` to be covered before any second hinge → the
  missing row/pulldown appear; the second hinge (Nordic) can only come back in Phase 2, and the
  redundancy penalty makes it compete against more diverse accessories.
- Result trends toward the PT shape: anchor + one-per-pattern + arm/iso fill last.

The ordering layer then arranges that balanced set — and with the §5 metric fix, deadlift→Nordic
(if both survive) gets separated instead of sailing under threshold.

---

## 9. Config & determinism

```ts
interface CoverageConfig {
  requiredPatterns: (Pattern | Pattern[])[];   // per session type (§3); [] = "one of"
  ANCHOR_BONUS: number;                         // ordering-side, large; see ordering §4
  DIVERSITY_W: number;                          // redundancy penalty weight, start ≈ 0.5
  patternOfFamily: Record<Family, Pattern>;     // §2 map
  // set allocation (§7) — REFERENCE floors, scaled by sessionVolumeScalar:
  referenceFloors: { anchor: number; compound: number; secondary: number;
                     iso: number; power: number };   // e.g. {5,3,3,2,2}
  ISO_SETS_MAX: number;                         // isolation ceiling, e.g. 3
  sessionVolumeScalar: number;                  // from macro L for the phase/week
  // ── selection-fixes round 1+2 (see micro-selection-fixes*-handoff.md) ──
  DUP_THRESH: number;          // hard near-dup guard, FLAT, cosine scale 0.95 (F1/R1)
  FILL_DEFICIT_GAP: number;    // fill-skew test threshold, ≈0.25 (F3)
  unilateralTimeMult: number;  // unilateral movements cost ≈2× the per-set time (F5)
}
```
> **R1 — `redundancy` is now cosine, `DUP_THRESH` is flat 0.90.** Round 1 shipped a workaround
> (`DUP_THRESH 0.80` + same-pattern scoping) because the old `redundancy = max(interference)` ranked
> a complement (row↔pulldown ≈0.86) above a clone (two deadlifts ≈0.83). Round 2 fixed the root
> cause: `redundancy` is plain cosine over `muscleVec` (ordering §5), on which clones = 1.0 and
> complements (lats-dominant row↔pulldown) measure 0.91 — so a **flat 0.95, no scoping** separates
> them (the doc's 0.90 estimate over-fired on the real vectors). The same-pattern workaround is retired.
All phases — selection *and* set allocation — are deterministic given the same inputs (exhaustion
state, emphasis, budget, scalar): argmax with `id` tie-breaks throughout. Same input ⇒ same
selection ⇒ same sets ⇒ same order.

---

## 10. Validation / regression targets

- **Compound ≥ isolation sets:** for any muscle, no isolation carries more working sets than a
  compound that trains the same muscle in the session. (The direct regression for your screenshot:
  curls must not out-set the deadlift.)
- **Role floors honoured:** each exercise's sets ≥ its phase-scaled role floor (or the documented
  budget-trim reason is logged).
- **Isolation ceiling:** no `isolation_fill` exercise exceeds `ISO_SETS_MAX`.
- **Volume scales with phase:** raising `sessionVolumeScalar` raises compound sets monotonically;
  a deload scalar lowers them.

- **Volume scales with phase:** raising `sessionVolumeScalar` raises compound sets monotonically;
  a deload scalar lowers them.
- **Coverage floor:** every required pattern has ≥1 selected exercise whenever the budget admits
  it; any drop is logged as `uncoveredPattern` with a reason.
- **No over-cover-before-floor:** no pattern has a 2nd exercise while a required pattern is empty.
  (This is the direct grab-bag regression — your bad session must be unproducible.)
- **Anchor present & flagged:** exactly one `isAnchor`, in the primary pattern, force-included.
- **Anchor leads:** after ordering, the anchor is at position 1 (modulo a T0 explosive).
- **Diversity:** within any single pattern, a 2nd pick's `redundancy` against the 1st is below a
  sane cap, or it loses to a more diverse candidate (penalty wired).
- **Rotation preserved:** repeated sessions with advancing exhaustion state vary the *variation*
  per pattern while keeping the pattern set stable.
- **Determinism:** identical inputs ⇒ identical selection.
- **(F1) No near-dup:** no two selected movements exceed `DUP_THRESH` (flat cosine) unless one
  carries a `nearDuplicate` log entry (forced cover). Lower stops doubling the deadlift.
- **(F2) Compound-preferred coverage:** every required slot whose pattern has compound members is
  covered by a tier ≤ 2 exercise (was passing vacuously when no press compound was in the session).
- **(F3) Deficit-weighted fill:** every fill pick serves a muscle under target at open time
  (`fillOpened[].servedDeficit`); fill never feeds a muscle ≥ target while a required one is far under.
- **(F5) Unilateral time:** session `Σ timeCost ≤ timeBudget` with unilateral movements at 2×; a
  unilateral anchor does not silently exceed the budget.
- **(R1) Two metrics, by design:** `redundancy(clone) ≈ 1.0 > DUP_THRESH`; `redundancy(row,pulldown)
  < DUP_THRESH`; AND the disagree pair — `redundancy(deadlift,nordic) < DUP_THRESH` (selectable
  together) while `interference(deadlift→nordic) > INTERFERE_THRESH` (ordering still separates).
- **(R2) Bilateral anchor:** the `isAnchor` exercise has `isUnilateral == false` whenever a fresh
  bilateral compound exists in the primary pattern.
- **(R3) Full-body posterior chain:** a `full_body` session contains ≥1 `squat` AND ≥1 `hinge`.

---

## 11. Open items / decisions for you

- **`requiredPatterns` per split:** the §3 templates are starting points — confirm against how you
  actually train (e.g. do you want a distinct `unilateral` slot on lower days?).
- **Anchor scope:** single anchor, or allow 2 on long full-body days (e.g. squat + bench both
  flagged)? Two anchors means two tier-1 leads — fine if the axial-window rule (ordering §4) keeps
  them apart.
- **`DIVERSITY_W`:** start ≈ 0.5; raise if sessions still echo within a pattern, lower if it's
  refusing sensible second-presses.
- **Power days:** is `power` an anchor pattern you program, or out of scope for v1?
- **Reference floors (§7):** confirm the starting set counts ({anchor 5, compound 3, secondary 3,
  iso 2, power 2} are seeds) and that `sessionVolumeScalar` is exposed from the macro `L` so the
  micro inherits periodisation rather than running flat.

Once you wire Phases 0–1 and the redundancy penalty, send me a couple of generated sessions
(pre- and post-change) and I'll check the pattern histogram and that the grab-bag regression holds.
