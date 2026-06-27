# Micro Selection — Fixes Handoff (review round 2)

> Patch set from the round-1 `micro-coverage-sample-sessions.md` review. Round 1 worked —
> all five fixes landed, 60 tests green. These three address what the round-1 *data*
> surfaced: a root-cause metric error (R1, mine to fix), a high-leverage selection bug (R2),
> and a template that's too permissive (R3). Plus one confirmation (R4).
>
> Patches:
> - `micro-ordering-layer-handoff.md` §5 (the redundancy definition)
> - `micro-selection-coverage-handoff.md` §3 (full-body template), §4 (anchor pool), §9/§10
> - retires the round-1 F1 workaround (`dup_thresh 0.80` + same-pattern scoping)
>
> Priority: **R1** is foundational (do first; it deletes the R1-round-1 hack). **R2** is the
> highest-leverage output fix. **R3** is a one-line template call. **R4** is "don't change it."

---

## R1 — Split `redundancy` (cosine) from `interference` (prime-mover)  *(root-cause; corrects an earlier spec error)*

**Evidence.** Round-1 note: two identical conventional deadlifts score **0.827** on the
symmetric metric, while row↔pulldown — a complementary pair across *different* patterns the
coverage layer *wants* — scores **0.863**. The metric ranks a legitimate complement as *more*
redundant than a literal clone, which inverts the near-dup guard and forced the round-1
workaround (threshold 0.80 + same-pattern scoping).

**Root cause — and it's an error in my round-1 spec.** I defined
`redundancy(A,B) = max(interference(A→B), interference(B→A))`, deriving the symmetric metric
from the ordering metric. That inherits the prime-mover **concentration** bias: a lat-dominated
pair (row, pulldown) each normalise their shared dominant muscle to ~1.0 and score high; a
*broad* lift (deadlift) spreads across many prime movers that each normalise to fractions, so
even its self-similarity lands below a concentrated complement. The metric rewards concentration
and punishes breadth — backwards for "are these the same movement."

These are two different questions that want two different metrics:

| metric | question | form | used by |
|---|---|---|---|
| `interference(A→B)` | does A leave B's prime movers fatigued? | asymmetric, prime-mover-weighted | ordering Pass 3 adjacency |
| `redundancy(A,B)` | are these the same kind of movement? | **cosine over full muscle vectors** | near-dup guard, diversity penalty, superset eligibility |

**Spec.** Keep `interference` exactly as-is (ordering §5 — it's correct; breadth *should* be
penalised there so deadlift→Nordic pre-fatigue is caught). Redefine `redundancy` as plain
cosine over the same muscle vector you already build:

```
muscleVec(ex)[m] = primary[m] + SEC_W · secondary[m]
redundancy(A,B)  = cosine( muscleVec(A), muscleVec(B) )      # symmetric, 0..1
```

**Owning the reversal — read this before "fixing" it back.** This re-introduces the cosine I
told you to *remove* from ordering. That removal was correct **for ordering**: cosine dilutes
the deadlift→Nordic signal because the deadlift's breadth lowers the similarity, so ordering
must use asymmetric interference. The exact property that made cosine wrong for ordering makes it
*right* for redundancy: a broad lift only matches another lift with the same breadth (a clone),
not a narrow complement. So `interference` and `redundancy` now coexist as two distinct
functions — this is a separation of conflated concerns, not a flip-flop. Do not collapse them.

**Threshold recalibration (cosine scale).** Retire the round-1 hack: drop the same-pattern
scoping and set a **flat** `DUP_THRESH ≈ 0.90`. On cosine, clones ≈ 1.0, row↔pulldown ≈ 0.75,
antagonists (bench↔row) ≈ 0.1–0.3 — all cleanly separated, no scoping needed. Shift
`SUPERSET_MAX` to the cosine scale (≈ 0.30: antagonist pairs sit well below it).
`INTERFERE_THRESH` (≈0.5) is unchanged — it lives on the interference scale, untouched.

**Tests (add to §10):**
- `redundancy(deadlift, deadlift) ≈ 1.0 > DUP_THRESH` (clone caught).
- `redundancy(row, pulldown) < DUP_THRESH` (complement NOT flagged near-dup).
- **The two metrics disagree by design** — assert both on the same pair:
  `redundancy(deadlift, nordic) < DUP_THRESH` (not the same movement → selectable together)
  **and** `interference(deadlift→nordic) > INTERFERE_THRESH` (ordering still separates them).
  This pair passing both is the proof the split is correct.

**Dissolved edge case.** deadlift + RDL (both `hinge`, both legitimate) sat near the round-1
0.80 line — fragile. On cosine they're clearly sub-clone; the fuzziness disappears and the
same-pattern scoping that papered over it is no longer needed.

---

## R2 — Bilateral-preferred anchor selection  *(highest-leverage)*

**Evidence.** Full-body day: *BB Split Squat* anchored at 6/side = **36.9 min** (≈46% of the
budget); with the unilateral 1-arm row, two movements ate **60 of 80 min**, leaving the day
with **no calf / tibialis / ab / biceps work**.

**Root cause.** A split squat anchored *at all*. The anchor is the progressive-overload
centrepiece and should be your most loadable **bilateral** compound (squat, deadlift, press);
unilateral lifts are balance/stability-limited and belong in secondary slots. The anchor argmax
(§4) ranked on tier/priority/freshness with nothing weighing loadability or the 2× time cost, so
the split squat won on freshness.

**Spec (patch coverage §4 Phase 0).** Restrict the anchor pool to bilateral compounds when a
fresh one exists; unilateral only as fallback. Uses the `isUnilateral` attribute added in F5.

```
bilateralCompounds = { e ∈ primaryPattern : e.isCompound and not e.isUnilateral and notExhausted(e) }
anchorPool = bilateralCompounds if non-empty else compoundsIn(primaryPattern)
anchor = argmax over anchorPool of (tierRank, musclePriority, freshness)   # tie-break id
```

This is training-correct *and* reclaims ~20 min — which is what was starving the full-body day.
For unilateral **accessories** (1-arm row at 3/side) per-side parity stays correct: each side
gets its dose and the 2× time is real.

**Deeper option (optional).** Make the 2× unilateral time visible to the *value function* in all
phases, so any slot under a tight budget prefers bilateral, not just the anchor. Bilateral-anchor
preference alone gets most of the win; this is the cleaner generalisation if you want it.

**Band-aid alternative (if you won't touch selection):** set the unilateral-*anchor* floor to
3/side (≈ a 6-set bilateral's time). I'd do the pool preference instead — it fixes the cause.

**Test (add to §10):** the `isAnchor` exercise has `isUnilateral == false` whenever a fresh
bilateral compound exists in the primary pattern.

---

## R3 — Full-body requires squat AND hinge  *(template)*

**Evidence.** Full-body round-1 histogram: `squat ×1 · vertical_push ×1 · horizontal_pull ×1 ·
horizontal_push ×1` — split squat, press, row, bench. **Zero hip-dominant work; the entire
posterior chain (hamstrings, glute-hinge, erectors) absent.**

**Root cause.** The `[squat|hinge, …]` one-of slot let the whole hinge pattern vanish. Squat and
hinge are *not* substitutes — different prime movers — so "one of" is too permissive for a
full-body day. This is exactly the `requiredPatterns` confirmation the doc kept deferring to you;
the data now answers it.

**Spec (patch coverage §3).**
```
full_body: [squat, hinge, horizontal_push, horizontal_pull, (vertical_push|vertical_pull)]
```
squat and hinge each become their own required slot. Note the budget interaction: this adds a
required compound, which R2's reclaimed ~20 min largely absorbs — so **apply R2 before R3** or the
full-body budget will be tight and `belowFloor` will fire on the new hinge slot.

**Test (add to §10):** a `full_body` session contains ≥1 `squat` **and** ≥1 `hinge` whenever the
budget admits both.

---

## R4 — Lean fill is correct: do NOT re-add a past-target term  *(confirmation)*

**Evidence.** Round-1 note asks whether to re-introduce a past-target term so resistance climbs
toward MRV on low-conditioning days (Upper went 8 → 4 movements; slack → conditioning).

**Keep it lean.** Stopping at the per-muscle target and handing slack to conditioning is correct:
the macro authored that working volume, and padding toward MRV with spare time is junk volume that
breaks the periodisation the macro is enforcing. Upper 8 → 4 is a *feature*.

**The one condition to revisit:** if your per-muscle targets represent MEV *floors* rather than
intended working volume, the fix is the **target definition** (raise the target the macro emits),
**not** the fill — re-adding a past-target term would let the micro silently overrule the macro's
volume authority, which is the controller→observer inversion you designed against. Fix upstream or
not at all.

---

## Consolidated config changes

```ts
// retire (round-1 F1 workaround):
//   dup_thresh 0.80  + same-pattern scoping   →  REMOVED
// apply:
DUP_THRESH   = 0.90;     // flat, cosine scale (R1)
SUPERSET_MAX = 0.30;     // cosine scale (R1)
// INTERFERE_THRESH 0.5 unchanged (interference scale)
```
- `redundancy()` reimplemented as cosine over `muscleVec` (R1) — `interference()` untouched.
- Anchor pool prefers `!isUnilateral` compounds (R2) — reuses the existing `isUnilateral` attr.
- `requiredPatterns.full_body` gains a mandatory `hinge` slot (R3).

No new library attributes this round.

---

## Suggested order & re-review

1. **R1** — metric split + flat 0.90; delete the same-pattern scoping. Confirm the
   clone/complement/disagree-by-design tests separate cleanly.
2. **R2** — bilateral anchor; confirm the full-body day reclaims time and regains
   calf/ab/biceps slots.
3. **R3** — full-body squat+hinge (after R2 so the budget absorbs it).
4. **R4** — no code change; record the decision.

Re-run the three briefs and regenerate the sample doc. Expect: Lower/clone logic now flat-threshold
clean; full-body anchored by a *bilateral* lift with a hinge present and accessory work back in the
budget; the two-metrics-disagree assertion green. Send round 2 back and I'll review.
