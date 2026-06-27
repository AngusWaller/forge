// Movement-family attribute seeds + the ordering primitives shared by the micro
// selector (intra-session diversity penalty) and the ordering layer (Pass 1/2/3).
//
// Seeds come from docs/micro-attribute-seeds-handoff.md §6, plus 8 families added
// for this powerlifting / strongman catalogue. They are STARTING values, tunable.
// To regenerate this file after editing the seeds: edit docs/exercise-families.json
// (or scripts/tagFamilies.mjs) and re-run the generator.
//
// A family carries: cmpd (multi-joint), ax (axial/spinal load 0..1), cns (neural
// demand 0..1), stab (lifter must stabilise 0..1), exp (explosive → tier 0),
// and an optional hard tierOverride.

export const ORDER_THRESHOLDS = {
  CNS_HEAVY: 0.6,
  // ── two distinct metrics, two scales (fixes r2 §R1) ──
  // interference (asymmetric, prime-mover-weighted): "does A leave B's prime movers tired?"
  INTERFERE_THRESH: 0.5,   // ordering Pass-3 adjacency — interference scale, unchanged
  // redundancy (symmetric COSINE over muscleVec): "are these the same kind of movement?"
  // 0.95 sits in the EMPIRICAL gap between complements and clones in this library: clones
  // (and identical-vector variants) = 1.0, but lats-dominant complements row↔pulldown reach
  // 0.907 (the doc's 0.90 estimate was too low and over-fired). Soft penalty handles 0.85–0.95.
  DUP_THRESH: 0.95,        // hard near-dup guard — cosine scale (clones ≈1.0, complements ≤0.91)
  SUPERSET_MAX: 0.30,      // superset eligibility — cosine scale (antagonists ≈0.14, sit well below)
  SEP_MIN: 2, W: 3, AXIAL_CAP: 2, SEC_W: 0.5,
  PRIME_FRAC: 0.5,     // muscle ≥ this × the record's peak counts as a prime mover (§5)
  ANCHOR_BONUS: 100,   // Pass-2 priority bump so the designated anchor leads its tier
  DIVERSITY_W: 0.5,    // selection redundancy-penalty weight (coverage §5/§6)
}

export const FAMILY_SEEDS = {
  squat_barbell_back:        { cmpd: true, ax: 1.00, cns: 0.90, stab: 0.75, exp: false },
  squat_barbell_front:       { cmpd: true, ax: 0.90, cns: 0.85, stab: 0.75, exp: false },
  squat_smith:               { cmpd: true, ax: 0.60, cns: 0.60, stab: 0.30, exp: false },
  squat_hack_machine:        { cmpd: true, ax: 0.30, cns: 0.55, stab: 0.25, exp: false },
  leg_press:                 { cmpd: true, ax: 0.10, cns: 0.50, stab: 0.15, exp: false },
  split_squat_bulgarian:     { cmpd: true, ax: 0.50, cns: 0.60, stab: 0.85, exp: false },
  lunge_walking:             { cmpd: true, ax: 0.55, cns: 0.60, stab: 0.80, exp: false },
  step_up:                   { cmpd: true, ax: 0.40, cns: 0.50, stab: 0.80, exp: false },
  deadlift_conventional:     { cmpd: true, ax: 1.00, cns: 1.00, stab: 0.75, exp: false },
  deadlift_sumo:             { cmpd: true, ax: 0.90, cns: 0.95, stab: 0.75, exp: false },
  rdl:                       { cmpd: true, ax: 0.90, cns: 0.75, stab: 0.75, exp: false },
  good_morning:              { cmpd: true, ax: 0.90, cns: 0.70, stab: 0.70, exp: false },
  hip_thrust_barbell:        { cmpd: true, ax: 0.30, cns: 0.55, stab: 0.40, exp: false },
  back_extension:            { cmpd: false, ax: 0.40, cns: 0.35, stab: 0.40, exp: false },
  glute_ham_raise:           { cmpd: true, ax: 0.40, cns: 0.50, stab: 0.60, exp: false },
  cable_pull_through:        { cmpd: true, ax: 0.30, cns: 0.40, stab: 0.50, exp: false },
  leg_extension:             { cmpd: false, ax: 0.00, cns: 0.25, stab: 0.10, exp: false },
  leg_curl:                  { cmpd: false, ax: 0.00, cns: 0.25, stab: 0.10, exp: false },
  calf_raise_standing:       { cmpd: false, ax: 0.30, cns: 0.20, stab: 0.30, exp: false },
  calf_raise_seated:         { cmpd: false, ax: 0.10, cns: 0.20, stab: 0.15, exp: false },
  bench_barbell_flat:        { cmpd: true, ax: 0.20, cns: 0.80, stab: 0.60, exp: false },
  bench_barbell_incline:     { cmpd: true, ax: 0.25, cns: 0.75, stab: 0.60, exp: false },
  bench_dumbbell:            { cmpd: true, ax: 0.20, cns: 0.70, stab: 0.80, exp: false },
  chest_press_machine:       { cmpd: true, ax: 0.00, cns: 0.45, stab: 0.15, exp: false },
  dip:                       { cmpd: true, ax: 0.30, cns: 0.60, stab: 0.70, exp: false },
  push_up:                   { cmpd: true, ax: 0.20, cns: 0.40, stab: 0.60, exp: false },
  chest_fly_cable_pecdeck:   { cmpd: false, ax: 0.00, cns: 0.30, stab: 0.30, exp: false },
  ohp_barbell_standing:      { cmpd: true, ax: 0.80, cns: 0.80, stab: 0.75, exp: false },
  shoulder_press_db_seated:  { cmpd: true, ax: 0.40, cns: 0.60, stab: 0.75, exp: false },
  shoulder_press_machine:    { cmpd: true, ax: 0.20, cns: 0.45, stab: 0.15, exp: false },
  row_barbell_bentover:      { cmpd: true, ax: 0.80, cns: 0.70, stab: 0.75, exp: false },
  row_pendlay:               { cmpd: true, ax: 0.85, cns: 0.75, stab: 0.75, exp: false },
  row_tbar:                  { cmpd: true, ax: 0.70, cns: 0.65, stab: 0.60, exp: false },
  row_dumbbell_supported:    { cmpd: true, ax: 0.30, cns: 0.50, stab: 0.70, exp: false },
  row_chest_supported:       { cmpd: true, ax: 0.10, cns: 0.50, stab: 0.40, exp: false },
  row_seated_cable:          { cmpd: true, ax: 0.30, cns: 0.50, stab: 0.40, exp: false },
  row_machine:               { cmpd: true, ax: 0.10, cns: 0.45, stab: 0.20, exp: false },
  face_pull:                 { cmpd: false, ax: 0.10, cns: 0.30, stab: 0.40, exp: false },
  pull_up_chin_up:           { cmpd: true, ax: 0.30, cns: 0.60, stab: 0.70, exp: false },
  lat_pulldown:              { cmpd: true, ax: 0.10, cns: 0.45, stab: 0.30, exp: false },
  curl_barbell:              { cmpd: false, ax: 0.20, cns: 0.30, stab: 0.40, exp: false },
  curl_dumbbell:             { cmpd: false, ax: 0.15, cns: 0.30, stab: 0.50, exp: false },
  curl_preacher_cable:       { cmpd: false, ax: 0.05, cns: 0.25, stab: 0.25, exp: false },
  triceps_closegrip_bench:   { cmpd: true, ax: 0.20, cns: 0.60, stab: 0.60, exp: false },
  triceps_skullcrusher:      { cmpd: false, ax: 0.10, cns: 0.35, stab: 0.40, exp: false },
  triceps_pushdown:          { cmpd: false, ax: 0.05, cns: 0.25, stab: 0.30, exp: false },
  triceps_overhead_ext:      { cmpd: false, ax: 0.20, cns: 0.30, stab: 0.40, exp: false },
  lateral_raise:             { cmpd: false, ax: 0.10, cns: 0.25, stab: 0.50, exp: false },
  rear_delt_fly:             { cmpd: false, ax: 0.05, cns: 0.25, stab: 0.40, exp: false },
  front_raise:               { cmpd: false, ax: 0.10, cns: 0.25, stab: 0.40, exp: false },
  core_hanging_raise:        { cmpd: false, ax: 0.20, cns: 0.40, stab: 0.60, exp: false },
  core_cable_crunch:         { cmpd: false, ax: 0.10, cns: 0.30, stab: 0.30, exp: false },
  core_ab_wheel:             { cmpd: false, ax: 0.30, cns: 0.45, stab: 0.60, exp: false },
  core_plank_pallof:         { cmpd: false, ax: 0.20, cns: 0.30, stab: 0.50, exp: false },
  carry_farmer:              { cmpd: true, ax: 0.70, cns: 0.60, stab: 0.70, exp: false, tierOverride: 4 },
  carry_suitcase:            { cmpd: true, ax: 0.60, cns: 0.50, stab: 0.70, exp: false },
  clean_power_hang:          { cmpd: true, ax: 0.95, cns: 1.00, stab: 0.85, exp: true },
  snatch:                    { cmpd: true, ax: 1.00, cns: 1.00, stab: 0.90, exp: true },
  jump_squat_box:            { cmpd: true, ax: 0.50, cns: 0.70, stab: 0.70, exp: true },
  kb_swing:                  { cmpd: true, ax: 0.50, cns: 0.60, stab: 0.70, exp: true },
  med_ball_throw:            { cmpd: true, ax: 0.30, cns: 0.60, stab: 0.65, exp: true },
  squat_goblet:              { cmpd: true, ax: 0.40, cns: 0.45, stab: 0.80, exp: false },
  push_press:                { cmpd: true, ax: 0.85, cns: 0.85, stab: 0.75, exp: false },
  ohp_press_strongman:       { cmpd: true, ax: 0.80, cns: 0.80, stab: 0.70, exp: false },
  clean_press_strongman:     { cmpd: true, ax: 0.85, cns: 0.90, stab: 0.75, exp: false },
  strongman_load:            { cmpd: true, ax: 0.90, cns: 0.85, stab: 0.65, exp: false },
  lat_pullover:              { cmpd: false, ax: 0.10, cns: 0.30, stab: 0.40, exp: false },
  shrug:                     { cmpd: false, ax: 0.30, cns: 0.30, stab: 0.40, exp: false },
  tibialis_raise:            { cmpd: false, ax: 0.10, cns: 0.20, stab: 0.30, exp: false },
  // rotator-cuff / external-rotation / rear-delt prehab — single-joint isolation, NOT
  // a press. Catches movements (Cuban press, external rotations) that otherwise mis-family
  // into shoulder_press_* and masquerade as a tier-1 vertical-push compound (fixes doc §F4).
  rotator_prehab:            { cmpd: false, ax: 0.10, cns: 0.25, stab: 0.50, exp: false },
}

// Antagonist movement-pattern pairs (for the deferred superset pairer; data only).
export const ANTAGONIST_PAIRS = []

// Low-systemic muscle groups that route to the trailing tier regardless of cmpd/cns.
const TIER4_GROUPS = new Set(['abs', 'calves', 'tibialis', 'neck', 'forearms'])

// 13 tracked muscles — the interference vector (mirrors exercises.json / db MUSCLE_KEYS).
const MUSCLE_KEYS = ['pecs', 'shoulders', 'triceps', 'lats', 'traps', 'biceps', 'lower_back', 'glutes', 'hamstrings', 'quads', 'calves', 'tibialis', 'abs']

// Resolve a family to the ordering attributes (null for an unknown/empty family).
export function attrsForFamily(family) {
  const s = FAMILY_SEEDS[family]
  if (!s) return null
  return { isCompound: s.cmpd, axialLoad: s.ax, cnsDemand: s.cns, stability: s.stab, isExplosive: s.exp, tierOverride: s.tierOverride != null ? s.tierOverride : null }
}

// Dominant tracked muscle of a record (for tier-4 routing). Null if none.
export function domMuscle(rec) {
  const m = rec.muscles || {}
  let best = null, bv = 0
  for (const k of MUSCLE_KEYS) { const v = m[k] || 0; if (v > bv) { bv = v; best = k } }
  return best
}

// Pass-1 tier (0 power → 4 low-systemic). Needs rec.family + rec.muscles.
// Unknown family falls back to tier 2 (treat as a secondary compound).
export function tierOf(rec) {
  const s = FAMILY_SEEDS[rec.family]
  if (!s) return 2
  if (s.tierOverride != null) return s.tierOverride
  if (s.exp) return 0
  if (s.cmpd && s.cns >= ORDER_THRESHOLDS.CNS_HEAVY) return 1
  if (s.cmpd) return 2
  if (TIER4_GROUPS.has(domMuscle(rec))) return 4
  return 3
}

// Load proxy for the Pass-2 priority sort (mirrors engine loadability: barbell
// heaviest, then machine, then free scaled by general intensity).
export function loadProxy(rec) {
  if (rec.barbell) return 1.0
  if (rec.machine) return 0.85
  return 0.55 + 0.3 * ((rec.general_intensity || 0) / 100)
}

// ── §5 interference metric: directional & prime-mover-weighted ──
// The library has a FLAT muscle map (no primary/secondary split), so we derive
// prime movers from the vector itself: a muscle at or above PRIME_FRAC of the
// record's peak score is a prime mover. This is the data-side prerequisite the
// handoff assumed; deriving it keeps the metric faithful without new columns.

// Peak muscle score of a record (0 if it tracks nothing).
function peakMuscle(rec) {
  const m = rec.muscles || {}
  let max = 0
  for (const k of MUSCLE_KEYS) { const v = m[k] || 0; if (v > max) max = v }
  return max
}

// B's prime-mover weights {muscle: score} — what B needs FRESH. Non-prime muscles
// are excluded (they don't define what the movement depends on).
function primeMovers(rec) {
  const m = rec.muscles || {}
  const max = peakMuscle(rec)
  if (max <= 0) return {}
  const cut = ORDER_THRESHOLDS.PRIME_FRAC * max
  const out = {}
  for (const k of MUSCLE_KEYS) { const v = m[k] || 0; if (v > 0 && v >= cut) out[k] = v }
  return out
}

// A's involvement vector, normalised to A's peak so a broad lift isn't penalised
// for breadth. Non-prime (secondary) muscles are down-weighted by SEC_W.
function involVec(rec) {
  const m = rec.muscles || {}
  const max = peakMuscle(rec)
  if (max <= 0) return {}
  const cut = ORDER_THRESHOLDS.PRIME_FRAC * max, sw = ORDER_THRESHOLDS.SEC_W
  const out = {}
  for (const k of MUSCLE_KEYS) { const v = m[k] || 0; if (v > 0) out[k] = (v >= cut ? v : sw * v) / max }
  return out
}

// interference(A→B), A done before B: the share of B's prime-mover demand landing
// on muscles A already worked. High ⇒ A leaves B's prime movers pre-fatigued
// (deadlift→Nordic ≈ 0.8). Asymmetric — a broad compound's many secondaries no
// longer dilute the signal the way symmetric cosine did. Result ∈ [0,1].
export function interference(a, b) {
  const bp = primeMovers(b)
  const ai = involVec(a)
  let num = 0, den = 0
  for (const k in bp) { den += bp[k]; num += bp[k] * (ai[k] || 0) }
  return den > 0 ? num / den : 0
}

// Effective muscle vector for the SIMILARITY question: prime movers at full weight,
// secondaries down-weighted by SEC_W (muscleVec[m] = primary[m] + SEC_W·secondary[m],
// fixes r2 §R1). Same prime/secondary split interference uses, but fed into a symmetric
// cosine rather than the asymmetric prime-mover ratio.
function muscleVec(rec) {
  const m = rec.muscles || {}
  const max = peakMuscle(rec)
  if (max <= 0) return {}
  const cut = ORDER_THRESHOLDS.PRIME_FRAC * max, sw = ORDER_THRESHOLDS.SEC_W
  const out = {}
  for (const k of MUSCLE_KEYS) { const v = m[k] || 0; if (v > 0) out[k] = v >= cut ? v : sw * v }
  return out
}

// redundancy(A,B) — "are these the same KIND of movement?" — symmetric COSINE over the
// effective muscle vectors. A SEPARATE metric from interference() (fixes r2 §R1): cosine
// is wrong for ordering (a broad lift's breadth dilutes the deadlift→Nordic signal) but
// RIGHT here — a broad lift only matches another equally broad lift (a clone), not a
// narrow complement. So clones ≈1.0, row↔pulldown ≈0.75, antagonists (bench↔row) ≈0.1–0.3
// separate cleanly on one flat threshold. Used by the near-dup guard, the diversity
// penalty, and superset eligibility. Do NOT collapse this back into interference().
export function redundancy(a, b) {
  const va = muscleVec(a), vb = muscleVec(b)
  let dot = 0, na = 0, nb = 0
  for (const k of MUSCLE_KEYS) { const x = va[k] || 0, y = vb[k] || 0; dot += x * y; na += x * x; nb += y * y }
  return (na && nb) ? dot / Math.sqrt(na * nb) : 0
}

// ── §2 movement-pattern taxonomy (coverage doc) ──
// Each family maps to exactly one pattern; derived from the family tag, no new
// per-exercise data. null = not a coverage pattern (carries/strongman) — fill-only.
export const FAMILY_PATTERN = {
  // knee-dominant
  squat_barbell_back: 'squat', squat_barbell_front: 'squat', squat_smith: 'squat',
  squat_hack_machine: 'squat', leg_press: 'squat', squat_goblet: 'squat',
  split_squat_bulgarian: 'squat', lunge_walking: 'squat', step_up: 'squat',
  // hip-dominant
  deadlift_conventional: 'hinge', deadlift_sumo: 'hinge', rdl: 'hinge',
  good_morning: 'hinge', hip_thrust_barbell: 'hinge', back_extension: 'hinge',
  glute_ham_raise: 'hinge', cable_pull_through: 'hinge',
  // horizontal push
  bench_barbell_flat: 'horizontal_push', bench_barbell_incline: 'horizontal_push',
  bench_dumbbell: 'horizontal_push', chest_press_machine: 'horizontal_push',
  dip: 'horizontal_push', push_up: 'horizontal_push', chest_fly_cable_pecdeck: 'horizontal_push',
  // vertical push
  ohp_barbell_standing: 'vertical_push', shoulder_press_db_seated: 'vertical_push',
  shoulder_press_machine: 'vertical_push', push_press: 'vertical_push',
  ohp_press_strongman: 'vertical_push', clean_press_strongman: 'vertical_push',
  // horizontal pull
  row_barbell_bentover: 'horizontal_pull', row_pendlay: 'horizontal_pull',
  row_tbar: 'horizontal_pull', row_dumbbell_supported: 'horizontal_pull',
  row_chest_supported: 'horizontal_pull', row_seated_cable: 'horizontal_pull',
  row_machine: 'horizontal_pull', face_pull: 'horizontal_pull',
  // vertical pull
  pull_up_chin_up: 'vertical_pull', lat_pulldown: 'vertical_pull',
  // power / explosive
  clean_power_hang: 'power', snatch: 'power', jump_squat_box: 'power',
  kb_swing: 'power', med_ball_throw: 'power',
  // isolation fill (never a required pattern)
  leg_extension: 'isolation_fill', leg_curl: 'isolation_fill',
  calf_raise_standing: 'isolation_fill', calf_raise_seated: 'isolation_fill',
  tibialis_raise: 'isolation_fill', curl_barbell: 'isolation_fill',
  curl_dumbbell: 'isolation_fill', curl_preacher_cable: 'isolation_fill',
  triceps_closegrip_bench: 'isolation_fill', triceps_skullcrusher: 'isolation_fill',
  triceps_pushdown: 'isolation_fill', triceps_overhead_ext: 'isolation_fill',
  lateral_raise: 'isolation_fill', rear_delt_fly: 'isolation_fill',
  front_raise: 'isolation_fill', lat_pullover: 'isolation_fill', shrug: 'isolation_fill',
  rotator_prehab: 'isolation_fill',
  core_hanging_raise: 'isolation_fill', core_cable_crunch: 'isolation_fill',
  core_ab_wheel: 'isolation_fill', core_plank_pallof: 'isolation_fill',
  // not a coverage pattern (fill-eligible only)
  carry_farmer: null, carry_suitcase: null, strongman_load: null,
}

// Movement pattern of a record (null if its family maps to no pattern).
export function patternOf(rec) {
  const p = FAMILY_PATTERN[rec && rec.family]
  return p != null ? p : null
}

// Multi-joint compound? Read from the family seed (cmpd). Unknown family ⇒ treated
// as a compound (tierOf falls back to tier 2 likewise) so a missing tag never demotes
// a real lift. Used by the coverage compound-preference (doc §F2): a press/pull pattern
// with a fresh compound is covered by the compound, not by an in-pattern isolation.
export function isCompound(rec) {
  const s = FAMILY_SEEDS[rec && rec.family]
  return s ? !!s.cmpd : true
}

// Unilateral (one side at a time)? Both sides are performed, so it costs ~2× the time
// of a bilateral lift at the same set count, while each side gets `sets` worth of
// stimulus (per-side parity — don't double the muscle credit). Derived like tier/pattern:
// an explicit `rec.isUnilateral` wins, else the movement family, else the name (1-arm /
// single-leg / split / lunge / step-up …). See doc §F5.
const UNILATERAL_FAMILIES = new Set(['split_squat_bulgarian', 'lunge_walking', 'step_up', 'carry_suitcase'])
const UNILATERAL_NAME = /\b(1[- ]?arm|one[- ]?arm|single[- ]?(arm|leg)|b[- ]?stance|staggered|cossack|pistol|shrimp|skater|suitcase|split[- ]?squat|bulgarian|rfess|step[- ]?ups?|lunges?)\b/i
export function isUnilateral(rec) {
  if (!rec) return false
  if (rec.isUnilateral != null) return !!rec.isUnilateral
  if (UNILATERAL_FAMILIES.has(rec.family)) return true
  return !!(rec.name && UNILATERAL_NAME.test(rec.name))
}

// Every family, for the exercise-editor picker.
export const FAMILY_LIST = Object.keys(FAMILY_SEEDS).sort()

// Families bucketed into pickable categories for the editor (derived from the
// seeds). The category mirrors the tier an exercise WOULD land in, except the
// muscle-routed iso families (core/calf/tib → tier 4) are grouped by name here
// since their on-exercise tier depends on the exercise's dominant muscle.
export const FAMILY_GROUPS = (() => {
  const cat = (f, s) => {
    if (s.exp) return 'Power / explosive'
    if (/^(core_|calf_|tibialis)/.test(f)) return 'Core, calves & low-systemic'
    if (s.cmpd && s.cns >= ORDER_THRESHOLDS.CNS_HEAVY) return 'Heavy compound'
    if (s.cmpd) return 'Secondary compound'
    return 'Isolation'
  }
  const ORDER = ['Power / explosive', 'Heavy compound', 'Secondary compound', 'Isolation', 'Core, calves & low-systemic']
  const groups = {}
  for (const f of FAMILY_LIST) { const k = cat(f, FAMILY_SEEDS[f]); (groups[k] = groups[k] || []).push(f) }
  return ORDER.filter((g) => groups[g]).map((label) => ({ label, families: groups[label] }))
})()

// Human label for a family slug ('row_seated_cable' → 'Row seated cable').
export function familyLabel(f) {
  if (!f) return '—'
  const s = f.replace(/_/g, ' ')
  return s.charAt(0).toUpperCase() + s.slice(1)
}
