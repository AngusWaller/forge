# Micro Ordering Layer — Attribute Seeds & Pairing (companion)

> Unblocks the two data-side prerequisites of `micro-ordering-layer-handoff.md`:
> the §3 attribute backfill and the §7 superset option. Seed the 295-exercise library
> by movement **family**, then apply the override list. All values are starting points —
> tune against real sessions (handoff §11).

---

## 1. How to apply

1. Tag each library exercise with one `family` from §3 below (single best match).
2. Join to the seed table → default `isCompound`, `axialLoad`, `cnsDemand`, `stability`,
   `isExplosive`.
3. Apply the §4 overrides for the named exceptions.
4. `muscleGroup` (for tier-4 routing: abs/calves/forearms/neck) you already have from the
   muscle-score data; the tier formula (handoff §4 Pass 1) consumes it directly.

Family-level seeding covers most of the library with a dozen-odd rules; overrides handle the
judgment calls. Don't hand-author 295 rows.

---

## 2. Scale conventions (0..1, quantised to 0.05)

- **axialLoad** — spinal compression + bracing demand. High = load passes through an
  unsupported spine (standing barbell, bent-over, overhead). Low = supported/lying/machine path.
  Carries and loaded standing work score high on the *systemic* side of this too.
- **cnsDemand** — neural cost. Rises with compound + heavy external load + skill; peaks for
  explosive/olympic. Machine isolation is floor.
- **stability** — how much the *lifter* must stabilise. free barbell ≈ 0.75 · dumbbell ≈ 0.8
  (independent limbs) · cable ≈ 0.35 · Smith ≈ 0.3 · machine ≈ 0.15. Support (bench/pad) lowers
  it; balance demand (unilateral, standing) raises it.
- **isExplosive** — true only for olympic lifts, jumps/plyos, throws, and ballistic KB work.
  Routes to tier 0.

The tier each family lands in (handoff Pass 1, `CNS_HEAVY = 0.6`) is shown as `→T` to confirm
the seeds route sensibly.

---

## 3. Seed table by movement family

`cmpd`=isCompound · `ax`=axialLoad · `cns`=cnsDemand · `stab`=stability · `exp`=isExplosive

### Lower body — bilateral
| family | cmpd | ax | cns | stab | exp | →T |
|---|---|---|---|---|---|---|
| squat_barbell_back | ✓ | 1.00 | 0.90 | 0.75 | – | 1 |
| squat_barbell_front | ✓ | 0.90 | 0.85 | 0.75 | – | 1 |
| squat_smith | ✓ | 0.60 | 0.60 | 0.30 | – | 2 |
| squat_hack_machine | ✓ | 0.30 | 0.55 | 0.25 | – | 2 |
| leg_press | ✓ | 0.10 | 0.50 | 0.15 | – | 2 |

### Lower body — unilateral
| family | cmpd | ax | cns | stab | exp | →T |
|---|---|---|---|---|---|---|
| split_squat_bulgarian | ✓ | 0.50 | 0.60 | 0.85 | – | 2 |
| lunge_walking | ✓ | 0.55 | 0.60 | 0.80 | – | 2 |
| step_up | ✓ | 0.40 | 0.50 | 0.80 | – | 2 |

### Hinge / glute
| family | cmpd | ax | cns | stab | exp | →T |
|---|---|---|---|---|---|---|
| deadlift_conventional | ✓ | 1.00 | 1.00 | 0.75 | – | 1 |
| deadlift_sumo | ✓ | 0.90 | 0.95 | 0.75 | – | 1 |
| rdl | ✓ | 0.90 | 0.75 | 0.75 | – | 1 |
| good_morning | ✓ | 0.90 | 0.70 | 0.70 | – | 1 |
| hip_thrust_barbell | ✓ | 0.30 | 0.55 | 0.40 | – | 2 |
| back_extension | – | 0.40 | 0.35 | 0.40 | – | 3 |
| glute_ham_raise | ✓ | 0.40 | 0.50 | 0.60 | – | 2 |
| cable_pull_through | ✓ | 0.30 | 0.40 | 0.50 | – | 2 |

### Knee / calf isolation
| family | cmpd | ax | cns | stab | exp | →T |
|---|---|---|---|---|---|---|
| leg_extension | – | 0.00 | 0.25 | 0.10 | – | 3 |
| leg_curl | – | 0.00 | 0.25 | 0.10 | – | 3 |
| calf_raise_standing | – | 0.30 | 0.20 | 0.30 | – | 4* |
| calf_raise_seated | – | 0.10 | 0.20 | 0.15 | – | 4* |

### Horizontal push
| family | cmpd | ax | cns | stab | exp | →T |
|---|---|---|---|---|---|---|
| bench_barbell_flat | ✓ | 0.20 | 0.80 | 0.60 | – | 1 |
| bench_barbell_incline | ✓ | 0.25 | 0.75 | 0.60 | – | 1 |
| bench_dumbbell | ✓ | 0.20 | 0.70 | 0.80 | – | 1 |
| chest_press_machine | ✓ | 0.00 | 0.45 | 0.15 | – | 2 |
| dip | ✓ | 0.30 | 0.60 | 0.70 | – | 1 |
| push_up | ✓ | 0.20 | 0.40 | 0.60 | – | 2 |
| chest_fly_cable_pecdeck | – | 0.00 | 0.30 | 0.30 | – | 3 |

### Vertical push
| family | cmpd | ax | cns | stab | exp | →T |
|---|---|---|---|---|---|---|
| ohp_barbell_standing | ✓ | 0.80 | 0.80 | 0.75 | – | 1 |
| shoulder_press_db_seated | ✓ | 0.40 | 0.60 | 0.75 | – | 2 |
| shoulder_press_machine | ✓ | 0.20 | 0.45 | 0.15 | – | 2 |

### Horizontal pull
| family | cmpd | ax | cns | stab | exp | →T |
|---|---|---|---|---|---|---|
| row_barbell_bentover | ✓ | 0.80 | 0.70 | 0.75 | – | 1 |
| row_pendlay | ✓ | 0.85 | 0.75 | 0.75 | – | 1 |
| row_tbar | ✓ | 0.70 | 0.65 | 0.60 | – | 1 |
| row_dumbbell_supported | ✓ | 0.30 | 0.50 | 0.70 | – | 2 |
| row_chest_supported | ✓ | 0.10 | 0.50 | 0.40 | – | 2 |
| row_seated_cable | ✓ | 0.30 | 0.50 | 0.40 | – | 2 |
| row_machine | ✓ | 0.10 | 0.45 | 0.20 | – | 2 |
| face_pull | – | 0.10 | 0.30 | 0.40 | – | 3 |

### Vertical pull
| family | cmpd | ax | cns | stab | exp | →T |
|---|---|---|---|---|---|---|
| pull_up_chin_up | ✓ | 0.30 | 0.60 | 0.70 | – | 1 |
| lat_pulldown | ✓ | 0.10 | 0.45 | 0.30 | – | 2 |

### Arms
| family | cmpd | ax | cns | stab | exp | →T |
|---|---|---|---|---|---|---|
| curl_barbell | – | 0.20 | 0.30 | 0.40 | – | 3 |
| curl_dumbbell | – | 0.15 | 0.30 | 0.50 | – | 3 |
| curl_preacher_cable | – | 0.05 | 0.25 | 0.25 | – | 3 |
| triceps_closegrip_bench | ✓ | 0.20 | 0.60 | 0.60 | – | 1 |
| triceps_skullcrusher | – | 0.10 | 0.35 | 0.40 | – | 3 |
| triceps_pushdown | – | 0.05 | 0.25 | 0.30 | – | 3 |
| triceps_overhead_ext | – | 0.20 | 0.30 | 0.40 | – | 3 |

### Delt isolation
| family | cmpd | ax | cns | stab | exp | →T |
|---|---|---|---|---|---|---|
| lateral_raise | – | 0.10 | 0.25 | 0.50 | – | 3 |
| rear_delt_fly | – | 0.05 | 0.25 | 0.40 | – | 3 |
| front_raise | – | 0.10 | 0.25 | 0.40 | – | 3 |

### Core (→ tier 4 via muscleGroup)
| family | cmpd | ax | cns | stab | exp | →T |
|---|---|---|---|---|---|---|
| core_hanging_raise | – | 0.20 | 0.40 | 0.60 | – | 4* |
| core_cable_crunch | – | 0.10 | 0.30 | 0.30 | – | 4* |
| core_ab_wheel | – | 0.30 | 0.45 | 0.60 | – | 4* |
| core_plank_pallof | – | 0.20 | 0.30 | 0.50 | – | 4* |

### Carries & loaded standing
| family | cmpd | ax | cns | stab | exp | →T |
|---|---|---|---|---|---|---|
| carry_farmer | ✓ | 0.70 | 0.60 | 0.70 | – | 1† |
| carry_suitcase | ✓ | 0.60 | 0.50 | 0.70 | – | 2 |

### Olympic / explosive (→ tier 0)
| family | cmpd | ax | cns | stab | exp | →T |
|---|---|---|---|---|---|---|
| clean_power_hang | ✓ | 0.95 | 1.00 | 0.85 | ✓ | 0 |
| snatch | ✓ | 1.00 | 1.00 | 0.90 | ✓ | 0 |
| jump_squat_box | ✓ | 0.50 | 0.70 | 0.70 | ✓ | 0 |
| kb_swing | ✓ | 0.50 | 0.60 | 0.70 | ✓ | 0 |
| med_ball_throw | ✓ | 0.30 | 0.60 | 0.65 | ✓ | 0 |

`*` routes to tier 4 by `muscleGroup`, not by the compound/cns branch.
`†` carry_farmer lands in tier 1 by formula; see overrides — you may prefer it as a finisher.

---

## 4. Overrides (judgment calls)

- **carry_farmer / carry_suitcase** — formula puts farmer in tier 1 (high cns+axial). If you
  program carries as finishers, force `tier = 4` for the carry family rather than re-tuning cns.
  This is the one place a hard tier override reads cleaner than fiddling thresholds.
- **push_press** — if present, it's a strength-power hybrid: `ax 0.85, cns 0.85, stab 0.75`,
  and **isExplosive = true** (route to tier 0) only if you want it grouped with olympic work;
  otherwise leave false → tier 1.
- **dip / pull_up** — bodyweight, so "load" is the user's mass; if your `norm(load)` in Pass 2
  reads external load only, these will sort light within their tier. Feed bodyweight into the
  load proxy or they'll drift below barbell tier-1 lifts.
- **triceps_closegrip_bench** — genuinely compound (tier 1 by cns 0.6). Correct, but if you'd
  rather it not compete with main presses for the tier-1 slot, drop cns to 0.55 → tier 2.
- **back_extension / glute_ham_raise** — loaded variants raise cns; if weighted, bump cns +0.1.
- **rotator-cuff / external-rotation / rear-delt prehab** (Cuban press, external rotations) —
  these mis-family into `shoulder_press_*` / rowing and then masquerade as a tier-1 press and an
  anchor-eligible compound (the §F4 defect). New isolation family `rotator_prehab`:
  `isCompound = false, ax 0.10, cns 0.25, stab 0.50 → tier 3, pattern isolation_fill`. The
  classifier in `scripts/tagFamilies.mjs` routes `cuban press|external rotation` here *before*
  the db-press rule. (Band pull-aparts / reverse flyes already land on `rear_delt_fly`.)
- **unilateral movements** (`isUnilateral`, §F5) — derived, not hand-tagged: an explicit
  `rec.isUnilateral` wins, else the family (`split_squat_bulgarian`, `lunge_walking`, `step_up`,
  `carry_suitcase`), else the name (1-arm / single-leg / split / lunge / step-up / cossack …).
  Costs **2× the per-set time** (both sides performed); per-side stimulus is NOT doubled.

---

## 5. Antagonist / superset pairing (handoff §7)

Supersets pair **low-overlap** movements so the two don't compete for the same tissue. Two
eligibility gates, both required:

1. `redundancy(A,B) < SUPERSET_MAX` (≈ 0.20) — the §5 interference metric in its symmetric
   form, inverted. (Low redundancy = they don't share prime movers.)
2. **not** both high-systemic: `axialLoad(A)+axialLoad(B) ≤ AXIAL_CAP` and not both tier ≤ 1.
   (Antagonist patterns can still stack spinal/CNS fatigue — squat + OHP are "different" but
   both tax the system. The axial-window rule applies *inside* supersets too.)

Preferred antagonist pairs (lowest overlap, often potentiating):

| pair | example | note |
|---|---|---|
| horiz push ↔ horiz pull | bench ↔ chest-supported row | classic, very low overlap |
| vert push ↔ vert pull | shoulder press ↔ lat pulldown | low overlap |
| knee ext ↔ knee flex | leg extension ↔ leg curl | quad/ham antagonist |
| elbow flex ↔ elbow ext | curl ↔ pushdown | bi/tri antagonist |
| chest ↔ upper back | incline press ↔ cable row | low overlap |

Non-antagonist but **non-interfering** fillers (pair by low overlap when no antagonist is free):

| pair | example | note |
|---|---|---|
| any ↔ calf | bench ↔ standing calf raise | unrelated tissue |
| any ↔ core | row ↔ cable crunch | unrelated tissue |
| lateral raise ↔ any lower | lateral raise ↔ leg curl | delts have no clean antagonist |

**Not a superset (different mechanism):** compound + isolation of the *same* muscle is
**pre-exhaustion** (deliberately high overlap), only under the `preExhaustMuscles` flag — never
emitted by the antagonist pairer.

Pairing priority: prefer same-tier pairs (so the superset doesn't violate tier order), then
antagonist over filler, then equipment proximity (cuts station-hopping). Deterministic id
tie-break, as everywhere.

---

## 6. Machine-readable seed (paste target)

```json
{
  "thresholds": { "CNS_HEAVY": 0.6, "INTERFERE_THRESH": 0.5, "SUPERSET_MAX": 0.20,
                  "SEP_MIN": 2, "W": 3, "AXIAL_CAP": 2.0, "SEC_W": 0.5 },
  "families": {
    "squat_barbell_back":      {"cmpd":true,"ax":1.00,"cns":0.90,"stab":0.75,"exp":false},
    "squat_barbell_front":     {"cmpd":true,"ax":0.90,"cns":0.85,"stab":0.75,"exp":false},
    "squat_smith":             {"cmpd":true,"ax":0.60,"cns":0.60,"stab":0.30,"exp":false},
    "squat_hack_machine":      {"cmpd":true,"ax":0.30,"cns":0.55,"stab":0.25,"exp":false},
    "leg_press":               {"cmpd":true,"ax":0.10,"cns":0.50,"stab":0.15,"exp":false},
    "split_squat_bulgarian":   {"cmpd":true,"ax":0.50,"cns":0.60,"stab":0.85,"exp":false},
    "lunge_walking":           {"cmpd":true,"ax":0.55,"cns":0.60,"stab":0.80,"exp":false},
    "step_up":                 {"cmpd":true,"ax":0.40,"cns":0.50,"stab":0.80,"exp":false},
    "deadlift_conventional":   {"cmpd":true,"ax":1.00,"cns":1.00,"stab":0.75,"exp":false},
    "deadlift_sumo":           {"cmpd":true,"ax":0.90,"cns":0.95,"stab":0.75,"exp":false},
    "rdl":                     {"cmpd":true,"ax":0.90,"cns":0.75,"stab":0.75,"exp":false},
    "good_morning":            {"cmpd":true,"ax":0.90,"cns":0.70,"stab":0.70,"exp":false},
    "hip_thrust_barbell":      {"cmpd":true,"ax":0.30,"cns":0.55,"stab":0.40,"exp":false},
    "back_extension":          {"cmpd":false,"ax":0.40,"cns":0.35,"stab":0.40,"exp":false},
    "glute_ham_raise":         {"cmpd":true,"ax":0.40,"cns":0.50,"stab":0.60,"exp":false},
    "cable_pull_through":      {"cmpd":true,"ax":0.30,"cns":0.40,"stab":0.50,"exp":false},
    "leg_extension":           {"cmpd":false,"ax":0.00,"cns":0.25,"stab":0.10,"exp":false},
    "leg_curl":                {"cmpd":false,"ax":0.00,"cns":0.25,"stab":0.10,"exp":false},
    "calf_raise_standing":     {"cmpd":false,"ax":0.30,"cns":0.20,"stab":0.30,"exp":false},
    "calf_raise_seated":       {"cmpd":false,"ax":0.10,"cns":0.20,"stab":0.15,"exp":false},
    "bench_barbell_flat":      {"cmpd":true,"ax":0.20,"cns":0.80,"stab":0.60,"exp":false},
    "bench_barbell_incline":   {"cmpd":true,"ax":0.25,"cns":0.75,"stab":0.60,"exp":false},
    "bench_dumbbell":          {"cmpd":true,"ax":0.20,"cns":0.70,"stab":0.80,"exp":false},
    "chest_press_machine":     {"cmpd":true,"ax":0.00,"cns":0.45,"stab":0.15,"exp":false},
    "dip":                     {"cmpd":true,"ax":0.30,"cns":0.60,"stab":0.70,"exp":false},
    "push_up":                 {"cmpd":true,"ax":0.20,"cns":0.40,"stab":0.60,"exp":false},
    "chest_fly_cable_pecdeck": {"cmpd":false,"ax":0.00,"cns":0.30,"stab":0.30,"exp":false},
    "ohp_barbell_standing":    {"cmpd":true,"ax":0.80,"cns":0.80,"stab":0.75,"exp":false},
    "shoulder_press_db_seated":{"cmpd":true,"ax":0.40,"cns":0.60,"stab":0.75,"exp":false},
    "shoulder_press_machine":  {"cmpd":true,"ax":0.20,"cns":0.45,"stab":0.15,"exp":false},
    "row_barbell_bentover":    {"cmpd":true,"ax":0.80,"cns":0.70,"stab":0.75,"exp":false},
    "row_pendlay":             {"cmpd":true,"ax":0.85,"cns":0.75,"stab":0.75,"exp":false},
    "row_tbar":                {"cmpd":true,"ax":0.70,"cns":0.65,"stab":0.60,"exp":false},
    "row_dumbbell_supported":  {"cmpd":true,"ax":0.30,"cns":0.50,"stab":0.70,"exp":false},
    "row_chest_supported":     {"cmpd":true,"ax":0.10,"cns":0.50,"stab":0.40,"exp":false},
    "row_seated_cable":        {"cmpd":true,"ax":0.30,"cns":0.50,"stab":0.40,"exp":false},
    "row_machine":             {"cmpd":true,"ax":0.10,"cns":0.45,"stab":0.20,"exp":false},
    "face_pull":               {"cmpd":false,"ax":0.10,"cns":0.30,"stab":0.40,"exp":false},
    "pull_up_chin_up":         {"cmpd":true,"ax":0.30,"cns":0.60,"stab":0.70,"exp":false},
    "lat_pulldown":            {"cmpd":true,"ax":0.10,"cns":0.45,"stab":0.30,"exp":false},
    "curl_barbell":            {"cmpd":false,"ax":0.20,"cns":0.30,"stab":0.40,"exp":false},
    "curl_dumbbell":           {"cmpd":false,"ax":0.15,"cns":0.30,"stab":0.50,"exp":false},
    "curl_preacher_cable":     {"cmpd":false,"ax":0.05,"cns":0.25,"stab":0.25,"exp":false},
    "triceps_closegrip_bench": {"cmpd":true,"ax":0.20,"cns":0.60,"stab":0.60,"exp":false},
    "triceps_skullcrusher":    {"cmpd":false,"ax":0.10,"cns":0.35,"stab":0.40,"exp":false},
    "triceps_pushdown":        {"cmpd":false,"ax":0.05,"cns":0.25,"stab":0.30,"exp":false},
    "triceps_overhead_ext":    {"cmpd":false,"ax":0.20,"cns":0.30,"stab":0.40,"exp":false},
    "lateral_raise":           {"cmpd":false,"ax":0.10,"cns":0.25,"stab":0.50,"exp":false},
    "rear_delt_fly":           {"cmpd":false,"ax":0.05,"cns":0.25,"stab":0.40,"exp":false},
    "front_raise":             {"cmpd":false,"ax":0.10,"cns":0.25,"stab":0.40,"exp":false},
    "core_hanging_raise":      {"cmpd":false,"ax":0.20,"cns":0.40,"stab":0.60,"exp":false},
    "core_cable_crunch":       {"cmpd":false,"ax":0.10,"cns":0.30,"stab":0.30,"exp":false},
    "core_ab_wheel":           {"cmpd":false,"ax":0.30,"cns":0.45,"stab":0.60,"exp":false},
    "core_plank_pallof":       {"cmpd":false,"ax":0.20,"cns":0.30,"stab":0.50,"exp":false},
    "carry_farmer":            {"cmpd":true,"ax":0.70,"cns":0.60,"stab":0.70,"exp":false,"tierOverride":4},
    "carry_suitcase":          {"cmpd":true,"ax":0.60,"cns":0.50,"stab":0.70,"exp":false},
    "clean_power_hang":        {"cmpd":true,"ax":0.95,"cns":1.00,"stab":0.85,"exp":true},
    "snatch":                  {"cmpd":true,"ax":1.00,"cns":1.00,"stab":0.90,"exp":true},
    "jump_squat_box":          {"cmpd":true,"ax":0.50,"cns":0.70,"stab":0.70,"exp":true},
    "kb_swing":                {"cmpd":true,"ax":0.50,"cns":0.60,"stab":0.70,"exp":true},
    "med_ball_throw":          {"cmpd":true,"ax":0.30,"cns":0.60,"stab":0.65,"exp":true}
  },
  "antagonistPairs": [
    ["horiz_push","horiz_pull"], ["vert_push","vert_pull"],
    ["knee_ext","knee_flex"], ["elbow_flex","elbow_ext"], ["chest","upper_back"]
  ]
}
```

---

## 7. Calibration hooks

The values above are coarse priors. Two cheap calibration loops once the library is tagged:

- **Tier sanity:** run Pass 1 over the whole library and eyeball the tier histogram. If too
  many movements pile into tier 1, raise `CNS_HEAVY`; if heavy compounds leak to tier 2, lower it.
- **Overlap sanity:** compute `interference()` for known bad pairs (deadlift→Nordic, deadlift→RDL)
  and `redundancy()` for known good pairs (bench↔leg curl). The bad pairs should sit above
  `INTERFERE_THRESH`, the good ones below `SUPERSET_MAX`. If they don't separate cleanly, the issue
  is your muscle-score normalisation (or prime-mover tagging), not the threshold — fix the vectors
  first.

Send me a tagged sample (even 30–40 exercises) and I'll check the tier histogram and the
overlap separation against these seeds.
