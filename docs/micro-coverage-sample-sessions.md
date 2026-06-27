# Micro Coverage — Sample Sessions (round 2: R1–R4 applied)

> Review artifact for `micro-selection-fixes-r2-handoff.md`. Same three briefs, regenerated
> after the round-2 patches: R1 metric split, R2 bilateral anchor, R3 full-body squat+hinge,
> R4 (no change — lean fill confirmed). **67 node tests green** (`npm test`).
>
> **Engine state:** anchor + coverage, role-first allocation, the split concept, F1–F5 (round 1),
> **plus** R1 (`redundancy` is now cosine, split from `interference`), R2 (anchor pool prefers
> bilateral compounds), R3 (full-body requires squat AND hinge).

---

## R1 — the metric split, with REAL numbers

`redundancy` is now plain cosine over `muscleVec` (prime + `SEC_W`·secondary); `interference`
(prime-mover, asymmetric) is untouched. Measured on this library:

| pair | redundancy (cosine) | interference | reads as |
|---|---|---|---|
| Conv DL ↔ Conv DL (clone) | **1.000** | 0.827 | near-dup ✓ |
| two reverse-band deadlifts | **1.000** | 0.827 | near-dup ✓ |
| Seated Rows ↔ Lat Pulldowns | **0.907** | 0.878 | complement — keep both |
| 1-Arm Cable Rows ↔ Chinup Pulldowns | **0.901** | 0.863 | complement — keep both |
| Conv DL ↔ RDL (hinge) | 0.855 | 0.982 | distinct (soft-penalised) |
| Conv DL ↔ Nordic | **0.609** | **0.664** | **disagree by design** ↓ |
| Comp Bench ↔ Seated Rows (antagonist) | 0.139 | 0.100 | superset-safe |

The bottom row is the proof the split is correct: deadlift↔Nordic is **not** the same movement
(redundancy 0.61 → selectable together) yet ordering **must** separate them (interference 0.66 >
0.5). One metric can't answer both questions; now two do.

> **Calibration correction — `DUP_THRESH` is 0.95, not the doc's 0.90.** On the real vectors the
> lats-dominant complement row↔pulldown measures **0.907**, not the estimated ~0.75 — so 0.90
> over-fired (it flagged every row as a clone of the pulldown, which regressed Upper's
> `horizontal_pull` to a Face Pull). The clean gap is between complements (≤0.91) and clones (1.0),
> so the guard sits at **0.95**. The round-1 same-pattern workaround stays retired — a flat 0.95
> separates cleanly with no scoping.

---

## What changed, round 1 → round 2

| fix | round 1 | round 2 |
|---|---|---|
| **R1** metric | `redundancy = max(interference)` — ranked complement (0.86) above clone (0.83); needed an 0.80 + same-pattern hack | `redundancy = cosine(muscleVec)` — clone 1.0, complement 0.91; **flat 0.95**, hack retired |
| **R2** anchor | full-body anchored by *BB Split Squat* (unilateral, 36.9 min) → no calf/ab/biceps | anchored by *Landmine RDL* (bilateral); calf work back, budget reclaimed |
| **R3** full-body | `squat\|hinge` one-of → zero hip-dominant work (posterior chain absent) | squat AND hinge required → *Belt Squat* + *Landmine RDL* both present |
| **R4** fill | (asked whether to re-add a past-target term) | confirmed lean: **no** past-target term; slack → conditioning. Fix targets upstream if they're MEV floors |

---

## POST — round 2 sessions

### Full-body — posterior chain restored, bilateral anchor, accessories back

| # | movement | tier | pattern | role | sets | est min |
|---|---|---|---|---|---|---|
| 1 | **Landmine RDL** | T1 | hinge | **anchor** | **6** | 18.4 |
| 2 | DB Arnold Press | T1 | vertical_push | compound | 3 | 9.2 |
| 3 | Belt Squat | T2 | squat | secondary | 3 | 14.2 |
| 4 | 1-Arm Cable Rows | T2 | horizontal_pull | secondary | 3 /side | 23.4 `[2×]` |
| 5 | Alternating DB Press | T1 | horizontal_push | compound | 3 | 9.2 |
| 6 | Bent Knee Calf Raises | T4 | isolation | iso | 2 | 4.2 |

**Patterns:** `hinge ×1 · squat ×1 · vertical_push ×1 · horizontal_pull ×1 · horizontal_push ×1 ·
isolation ×1`. **Used 78.7 / 80.** Squat **and** hinge present (R3); bilateral anchor (R2); calf
work back (round 1 had zero calf/ab). `nearDup []`, `belowFloor []`.

### Lower

| # | movement | tier | pattern | role | sets | est min |
|---|---|---|---|---|---|---|
| 1 | **Landmine RDL** | T1 | hinge | **anchor** | **6** | 18.4 |
| 2 | Reverse Band Sumo Deadlift | T1 | hinge | compound | 3 | 9.5 |
| 3 | Hack Squat | T2 | squat | secondary | 1 | 8.1 |
| 4 | Bent Knee Calf Raises | T4 | isolation | iso | 3 | 6.3 |
| 5 | Tib Raises | T4 | isolation | iso | 3 | 6.3 |

**Patterns:** `hinge ×2 · squat ×1 · isolation ×2`. **Used 48.6 / 80** (legs hit ceiling fast →
big slack → conditioning). `belowFloor: Hack Squat 1/3` (per-muscle ceiling, legs maxed). No
duplicate movement — `nearDup []`.

### Upper — `horizontal_pull` now a compound (the F2 fix the 0.95 threshold unblocks)

| # | movement | tier | pattern | role | sets | est min |
|---|---|---|---|---|---|---|
| 1 | **Landmine Floor Press** | T1 | vertical_push | **anchor** | **6** | 18.4 |
| 2 | Chinup Grip Pulldowns | T2 | vertical_pull | secondary | 3 | 14.2 |
| 3 | 1-Arm Cable Rows | T2 | horizontal_pull | secondary | 3 /side | 23.4 `[2×]` |
| 4 | Alternating DB Press | T1 | horizontal_push | compound | 2 | 6.1 |

**Patterns:** `vertical_push ×1 · vertical_pull ×1 · horizontal_pull ×1 · horizontal_push ×1` — all
four covered by compounds (round 1 / DUP_THRESH 0.90 fell back to a Face Pull here).
`belowFloor: Alternating DB Press 2/3` (the unilateral row's 2× time eats the budget).

---

## Regression checks — round 2

| target | result |
|---|---|
| §10 coverage / anchor / role-first / determinism (round 0) | **PASS** |
| F1–F5 (round 1) | **PASS** |
| **R1** clone caught (≈1.0 > DUP_THRESH); complement (row↔pulldown 0.91) NOT flagged | **PASS** |
| **R1** disagree-by-design: redundancy(DL,Nordic) < DUP_THRESH AND interference > INTERFERE_THRESH | **PASS** |
| **R2** anchor is a bilateral compound when a fresh one exists | **PASS** (all three anchored bilaterally) |
| **R3** full-body contains ≥1 squat AND ≥1 hinge | **PASS** (Belt Squat + Landmine RDL) |

---

## Notes for round 3

- **`DUP_THRESH` = 0.95, not 0.90** — the one deviation from the R1 spec, forced by the real
  vectors (row↔pulldown 0.91, not ~0.75). Flagged above; the test asserts the gap holds. If you'd
  rather pull complements further down, the lever is `SEC_W` in `muscleVec` (shared with
  interference — change with care), not the threshold.
- **Lower anchored by the RDL, not a squat.** `anchorScore` ranks the highest-tier loadable
  compound across all leg slots; the Landmine RDL (T1) out-scores the available squats (Hack Squat
  T2, Belt Squat T2) here, so the squat lands as a 1-set ceiling-limited secondary. Training-fine,
  but if you want a *squat-first* lower day, the lever is anchor-pattern priority (prefer the
  day's emphasis pattern) rather than pure tier/load. Flagging for your call.
- **R4 recorded:** fill stays lean — no past-target term. If a per-muscle target is meant as an MEV
  *floor* rather than the intended working volume, raise the target the macro emits; don't let the
  micro overrule it.
- **belowFloor still budget-limited** on the unilateral-accessory days (1-Arm Cable Rows at
  3/side = 23.4 min). R2 fixed the *anchor* cost; the optional "make 2× time visible to the value
  function in all phases" generalisation (r2 §R2) would address accessory-side pressure too.
