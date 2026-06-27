# Micro Selection — Fixes Handoff (review round 1)

> Patch set from the `micro-coverage-sample-sessions.md` review. The structure work is
> done and verified (anchor, coverage, role-first allocation, interference metric all
> landing). These are **quality** defects the green suite doesn't catch — three of them
> pass *vacuously* today. Apply against:
> - `micro-selection-coverage-handoff.md` (§5 metric, §7 allocation, §1/§5/§6 phases, §10 tests)
> - `micro-attribute-seeds-handoff.md` (§4 overrides)
>
> Priority: **F1, F2** are defects (wrong output). **F3** is a skew. **F4** is a data tag.
> **F5** is a correctness/semantics check. Do F1–F2 first; they change the most output.

---

## F1 — Near-duplicate selection guard  *(defect)*

**Evidence.** Lower day, rows 2–3: *Reverse Band Conv Deadlift* (3 sets) and *Reverse Band
Deadlift* (1 set) — the same movement selected twice. The `[squat, hinge, squat|hinge]`
template's third slot was filled by a near-clone of the first hinge.

**Root cause.** `redundancy` between the two is ≈0.9, but the soft penalty
`DIVERSITY_W · redundancy` (0.5 · 0.9 = 0.45) is outvoted by the candidate's volume
contribution to under-target hams/back. A *linear* soft penalty is too gentle for
near-identical movements; it discourages echoes but can't forbid them.

**Spec.** Keep the soft penalty for moderate redundancy (0.5–0.85); add a **hard guard**
above it. Applies in both coverage (Phase 1) and fill (Phase 2), with different fallback:

```
isNearDup(cand) = ∃ s ∈ selected : redundancy(cand, s) > DUP_THRESH      # ≈ 0.85

Phase 1 (coverage, pattern MUST be filled):
    pool' = pool minus near-dups
    if pool' non-empty: pick from pool'                # prefer a distinct movement
    else: pick best near-dup, log selection.nearDuplicate(reason='only option to cover P')

Phase 2 (fill, optional):
    exclude near-dups outright — never spend a fill slot echoing a selected movement
```

For the Lower case the third slot is `squat|hinge`, and distinct squats and hinges are
available, so the second reverse-band deadlift is excluded and a squat (or a genuinely
different hinge) takes the slot.

**Test (add to §10):** no two selected exercises have `redundancy > DUP_THRESH` unless one
carries a `nearDuplicate` log entry (forced cover). The Lower sample must stop producing two
reverse-band deadlifts.

---

## F2 — Compound-preferred coverage  *(defect)*

**Evidence.** Full-body row 8 and Upper row 8: `horizontal_push` is covered by *Incline DB
Fly* (isolation), with **no pressing compound anywhere in the session**. On a hypertrophy
day the chest gets 1–2 fly sets and zero pressing strength stimulus.

**Root cause.** Phase 1's coverage argmax ranks by volume/priority/freshness with no
preference for movement class, so an isolation can "satisfy" a pattern that has compounds
available. Harmless for squat/hinge (compound by nature); wrong for push/pull, where
in-pattern isolations exist (fly ∈ horizontal_push, straight-arm pulldown ∈ vertical_pull).

**Spec.** When covering a pattern that *has* fresh compound members, restrict the cover pick
to compounds; fall back to isolation only if no compound is available/unexhausted:

```
in Phase 1, for pattern P:
    compounds = { e ∈ P : e.isCompound and notExhausted(e) }
    coverPool = compounds if non-empty else candidates(P)
    cover = argmax over coverPool of (volume, priority, freshness, − redundancy)
```

This forces a bench/dip/push-up over a fly for `horizontal_push`, and a row/pulldown over a
straight-arm pulldown for the pull patterns, while still covering the pattern with an
isolation if every compound is fatigued out.

**Test (add to §10) — this is the one that was passing vacuously:** every required
**press/pull** pattern that has compound members is covered by ≥1 exercise with
`tierRank ≤ 2`. Note *why* the existing "compound ≥ isolation sets per muscle" check missed
this: with no chest compound in the session, there's nothing to compare the fly against, so
the per-muscle check passes vacuously. The new assertion is about *presence of a compound per
pattern*, not *relative sets per muscle* — it's complementary, not redundant. Both Upper and
Full-body samples should FAIL it today.

---

## F3 — Deficit-weighted fill  *(skew)*

**Evidence.** Full-body rows 4–5 fill `vertical_push` twice (*DB Arnold Press* + *DB Cuban
Press*) while chest stays on a fly; Upper runs five back-ish movements against ~two presses.

**Root cause.** Phase 2 tops up by raw volume contribution, so it piles onto muscles that are
already near target instead of biasing toward thin ones. Combined with the weak redundancy
penalty (F1), it produces echoes (Arnold + Cuban) rather than spreading.

**Spec.** Weight fill candidates by how *under-target* the muscles they hit are, so fill flows
to thin muscles:

```
fillValue(cand) = Σ_m cand.contribution[m] · deficitWeight[m]
                − DIVERSITY_W · maxRedundancyAgainstSelected
deficitWeight[m] = max(0, target[m] − current[m]) / target[m]      # 0 when a muscle is at target
```

A muscle already at target contributes `deficitWeight = 0`, so fill stops rewarding it; the
echo (a second overlapping delt press) loses to a movement that closes an actual gap (a chest
press / a distinct back angle). With F1's guard on top, the Arnold + Cuban echo can't recur.

**Caveat — verify before "fixing" the Upper day:** a pull-heavy Upper session may be *correct*
if the macro brief put priority on back. Check the brief's `musclePriority`; only treat the
skew as a defect if back wasn't emphasised. Don't force pattern balance against a real emphasis
signal.

**Test (add to §10):** a fill pick does not add to a muscle already ≥ target while another
required-pattern muscle is > FILL_DEFICIT_GAP under target (e.g. 25%).

---

## F4 — Cuban Press mis-family  *(data tag)*

**Evidence.** Full-body row 5: *DB Cuban Press* tagged **T1 compound vertical_push**.

**Root cause.** It inherited `shoulder_press_*` family defaults. A Cuban press is a light
external-rotation / rear-delt prehab movement — a single-joint isolation, not a tier-1 press.
The mis-tag also let it masquerade as `vertical_push` coverage and as an anchor-eligible
compound.

**Spec (add to `micro-attribute-seeds-handoff.md` §4 overrides):**

```
cuban_press / external_rotation / band_pull_apart / reverse_fly-类:
    isCompound = false, ax 0.10, cns 0.25, stab 0.50  → tier 3, pattern isolation_fill
```

**General lesson for the backfill:** rotator-cuff, external-rotation, and rear-delt movements
systematically mis-family into pressing/rowing. Add a `rotator_prehab` / `rear_delt` isolation
family to the seeds taxonomy, or sweep the library for these names and force the override.

---

## F5 — Unilateral set accounting  *(correctness / semantics)*

**Evidence.** *BB Split Squat* anchored at **6 sets** (Full-body row 2, Lower row 1).

**The question that has to be answered:** does "6×" mean 6 **per leg** (12 working sets of
actual work) or 6 **total** (3 per leg)? Right now it's almost certainly being costed as 6
bilateral-equivalent sets, which mis-states one of two budgets:

- **Time** — 6 per-leg sets take ~2× a 6-set bilateral lift. If the time budget costs it as
  6, the session silently runs long (this is the likely live bug — note the budget-limited
  `belowFloor` starves elsewhere may partly be *this* eating the budget).
- **Stimulus** — if per-muscle accounting instead credited 6 unilateral sets as 12 toward the
  quad target, the anchor is over-credited and everything downstream under-dosed.

**Spec.** Add `isUnilateral` to the library, then:

```
timeCost(ex)      = setTime · ex.sets · (ex.isUnilateral ? 2 : 1)     # both sides performed
muscleCredit(ex)  = ex.sets · involvement[m]                          # per-side; do NOT ×2
```

i.e. a unilateral exercise gives each side `sets` worth of stimulus (so per-side volume parity
with a bilateral at the same set count — correct, don't double it), but costs ~2× the time.
The role floor then means "N sets per side," which is the standard coaching convention.

**Decision for you:** confirm the UI semantics (per-leg vs total) and that `setTime` accounting
multiplies unilateral by 2. If you'd rather a unilateral anchor cost the *time* of a 6-set
bilateral, set its floor to 3/side instead — but per-side parity at the full floor is the more
defensible default.

**Test (add to §10):** session `Σ timeCost ≤ timeBudget` with unilateral movements costed at
2×; a unilateral anchor does not silently exceed the budget.

---

## No action — confirmed working

- **`belowFloor` budget-limited starves** (Reverse Band Deadlift 2/3, fly 1/2) land on the
  right movements and are logged — priority-order allocation behaving as designed. *(But
  re-check after F5: some of the budget pressure may be the unilateral 2× time, not genuine
  over-subscription.)*
- **KB Swing (T0) ahead of the anchor** — intended (§10 "modulo a T0 explosive").
- **PRE→POST set inversion fixed** — compounds now carry the volume, isolations capped. Holds.

---

## Consolidated config additions

```ts
// micro-selection-coverage-handoff.md §9 CoverageConfig:
DUP_THRESH: number;          // hard near-dup guard, ≈ 0.85   (F1)
FILL_DEFICIT_GAP: number;    // fill-skew test threshold, ≈ 0.25   (F3)
unilateralTimeMult: number;  // ≈ 2.0   (F5)
// coverage compound-preference (F2) and deficit-weighted fill (F3) are behavioural,
// not new constants — they change the Phase-1 pool and the Phase-2 value function.
```

New library attribute: `isUnilateral: boolean` (F5).
Seeds override: Cuban-press / rotator-prehab family (F4).

---

## Suggested order & re-review

1. **F4** (data) — quick, unblocks F2 (Cuban stops counting as a press compound).
2. **F1 + F2** (defects) — the two that change output most.
3. **F5** (time accounting) — then re-check whether `belowFloor` pressure eases.
4. **F3** (fill skew) — last; verify the Upper pull-bias against the brief first.

Re-run the same three briefs and regenerate `micro-coverage-sample-sessions.md`. The Lower day
should lose its duplicate deadlift; Full-body and Upper should gain a pressing compound; the
new §10 assertions (compound-per-pattern, no-near-dup, unilateral-time) should go green. Send
it back and I'll eyeball round 2.
