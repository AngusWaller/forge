// Phase-1 family tagger for the micro ordering layer.
// Deterministic, ordered first-match-wins rules: name (+equipment) -> family.
// Then joins the §6 seed table to derive { isCompound, axialLoad, cnsDemand,
// stability, isExplosive } + tier, and runs the §7 calibration checks.
import fs from 'fs'
// run from repo root: `node scripts/tagFamilies.mjs`
const LIB = JSON.parse(fs.readFileSync(new URL('../exercises.json', import.meta.url)))

// ── Seed table: §6 verbatim + flagged NEW families for this library ─────────
const THRESH = { CNS_HEAVY: 0.6, OVERLAP_THRESH: 0.6, SUPERSET_MAX: 0.20, SEP_MIN: 2, W: 3, AXIAL_CAP: 2.0, SEC_W: 0.5 }
const SEED = {
  // --- §6 doc families ---
  squat_barbell_back:      { cmpd:true,  ax:1.00, cns:0.90, stab:0.75, exp:false },
  squat_barbell_front:     { cmpd:true,  ax:0.90, cns:0.85, stab:0.75, exp:false },
  squat_smith:             { cmpd:true,  ax:0.60, cns:0.60, stab:0.30, exp:false },
  squat_hack_machine:      { cmpd:true,  ax:0.30, cns:0.55, stab:0.25, exp:false },
  leg_press:               { cmpd:true,  ax:0.10, cns:0.50, stab:0.15, exp:false },
  split_squat_bulgarian:   { cmpd:true,  ax:0.50, cns:0.60, stab:0.85, exp:false },
  lunge_walking:           { cmpd:true,  ax:0.55, cns:0.60, stab:0.80, exp:false },
  step_up:                 { cmpd:true,  ax:0.40, cns:0.50, stab:0.80, exp:false },
  deadlift_conventional:   { cmpd:true,  ax:1.00, cns:1.00, stab:0.75, exp:false },
  deadlift_sumo:           { cmpd:true,  ax:0.90, cns:0.95, stab:0.75, exp:false },
  rdl:                     { cmpd:true,  ax:0.90, cns:0.75, stab:0.75, exp:false },
  good_morning:            { cmpd:true,  ax:0.90, cns:0.70, stab:0.70, exp:false },
  hip_thrust_barbell:      { cmpd:true,  ax:0.30, cns:0.55, stab:0.40, exp:false },
  back_extension:          { cmpd:false, ax:0.40, cns:0.35, stab:0.40, exp:false },
  glute_ham_raise:         { cmpd:true,  ax:0.40, cns:0.50, stab:0.60, exp:false },
  cable_pull_through:      { cmpd:true,  ax:0.30, cns:0.40, stab:0.50, exp:false },
  leg_extension:           { cmpd:false, ax:0.00, cns:0.25, stab:0.10, exp:false },
  leg_curl:                { cmpd:false, ax:0.00, cns:0.25, stab:0.10, exp:false },
  calf_raise_standing:     { cmpd:false, ax:0.30, cns:0.20, stab:0.30, exp:false },
  calf_raise_seated:       { cmpd:false, ax:0.10, cns:0.20, stab:0.15, exp:false },
  bench_barbell_flat:      { cmpd:true,  ax:0.20, cns:0.80, stab:0.60, exp:false },
  bench_barbell_incline:   { cmpd:true,  ax:0.25, cns:0.75, stab:0.60, exp:false },
  bench_dumbbell:          { cmpd:true,  ax:0.20, cns:0.70, stab:0.80, exp:false },
  chest_press_machine:     { cmpd:true,  ax:0.00, cns:0.45, stab:0.15, exp:false },
  dip:                     { cmpd:true,  ax:0.30, cns:0.60, stab:0.70, exp:false },
  push_up:                 { cmpd:true,  ax:0.20, cns:0.40, stab:0.60, exp:false },
  chest_fly_cable_pecdeck: { cmpd:false, ax:0.00, cns:0.30, stab:0.30, exp:false },
  ohp_barbell_standing:    { cmpd:true,  ax:0.80, cns:0.80, stab:0.75, exp:false },
  shoulder_press_db_seated:{ cmpd:true,  ax:0.40, cns:0.60, stab:0.75, exp:false },
  shoulder_press_machine:  { cmpd:true,  ax:0.20, cns:0.45, stab:0.15, exp:false },
  row_barbell_bentover:    { cmpd:true,  ax:0.80, cns:0.70, stab:0.75, exp:false },
  row_pendlay:             { cmpd:true,  ax:0.85, cns:0.75, stab:0.75, exp:false },
  row_tbar:                { cmpd:true,  ax:0.70, cns:0.65, stab:0.60, exp:false },
  row_dumbbell_supported:  { cmpd:true,  ax:0.30, cns:0.50, stab:0.70, exp:false },
  row_chest_supported:     { cmpd:true,  ax:0.10, cns:0.50, stab:0.40, exp:false },
  row_seated_cable:        { cmpd:true,  ax:0.30, cns:0.50, stab:0.40, exp:false },
  row_machine:             { cmpd:true,  ax:0.10, cns:0.45, stab:0.20, exp:false },
  face_pull:               { cmpd:false, ax:0.10, cns:0.30, stab:0.40, exp:false },
  pull_up_chin_up:         { cmpd:true,  ax:0.30, cns:0.60, stab:0.70, exp:false },
  lat_pulldown:            { cmpd:true,  ax:0.10, cns:0.45, stab:0.30, exp:false },
  curl_barbell:            { cmpd:false, ax:0.20, cns:0.30, stab:0.40, exp:false },
  curl_dumbbell:           { cmpd:false, ax:0.15, cns:0.30, stab:0.50, exp:false },
  curl_preacher_cable:     { cmpd:false, ax:0.05, cns:0.25, stab:0.25, exp:false },
  triceps_closegrip_bench: { cmpd:true,  ax:0.20, cns:0.60, stab:0.60, exp:false },
  triceps_skullcrusher:    { cmpd:false, ax:0.10, cns:0.35, stab:0.40, exp:false },
  triceps_pushdown:        { cmpd:false, ax:0.05, cns:0.25, stab:0.30, exp:false },
  triceps_overhead_ext:    { cmpd:false, ax:0.20, cns:0.30, stab:0.40, exp:false },
  lateral_raise:           { cmpd:false, ax:0.10, cns:0.25, stab:0.50, exp:false },
  rear_delt_fly:           { cmpd:false, ax:0.05, cns:0.25, stab:0.40, exp:false },
  front_raise:             { cmpd:false, ax:0.10, cns:0.25, stab:0.40, exp:false },
  core_hanging_raise:      { cmpd:false, ax:0.20, cns:0.40, stab:0.60, exp:false },
  core_cable_crunch:       { cmpd:false, ax:0.10, cns:0.30, stab:0.30, exp:false },
  core_ab_wheel:           { cmpd:false, ax:0.30, cns:0.45, stab:0.60, exp:false },
  core_plank_pallof:       { cmpd:false, ax:0.20, cns:0.30, stab:0.50, exp:false },
  carry_farmer:            { cmpd:true,  ax:0.70, cns:0.60, stab:0.70, exp:false, tierOverride:4 },
  carry_suitcase:          { cmpd:true,  ax:0.60, cns:0.50, stab:0.70, exp:false },
  clean_power_hang:        { cmpd:true,  ax:0.95, cns:1.00, stab:0.85, exp:true },
  snatch:                  { cmpd:true,  ax:1.00, cns:1.00, stab:0.90, exp:true },
  jump_squat_box:          { cmpd:true,  ax:0.50, cns:0.70, stab:0.70, exp:true },
  kb_swing:                { cmpd:true,  ax:0.50, cns:0.60, stab:0.70, exp:true },
  med_ball_throw:          { cmpd:true,  ax:0.30, cns:0.60, stab:0.65, exp:true },
  // --- NEW families (not in handoff; needed by this strongman/PL library) ---
  squat_goblet:            { cmpd:true,  ax:0.40, cns:0.45, stab:0.80, exp:false, NEW:true }, // free front-loaded; lower axial than front squat
  push_press:              { cmpd:true,  ax:0.85, cns:0.85, stab:0.75, exp:false, NEW:true }, // §4 override seed; T1 (not flagged explosive)
  ohp_press_strongman:     { cmpd:true,  ax:0.80, cns:0.80, stab:0.70, exp:false, NEW:true }, // log/axle/keg/viking press from rack
  clean_press_strongman:   { cmpd:true,  ax:0.85, cns:0.90, stab:0.75, exp:false, NEW:true }, // clean-every-rep events; grind, not pure power
  strongman_load:          { cmpd:true,  ax:0.90, cns:0.85, stab:0.65, exp:false, NEW:true }, // stones / tire flip — heavy full-body
  lat_pullover:            { cmpd:false, ax:0.10, cns:0.30, stab:0.40, exp:false, NEW:true }, // straight-arm lat iso
  shrug:                   { cmpd:false, ax:0.30, cns:0.30, stab:0.40, exp:false, NEW:true }, // trap iso / upright row
  tibialis_raise:          { cmpd:false, ax:0.10, cns:0.20, stab:0.30, exp:false, NEW:true }, // tib iso; tier-4 via muscleGroup
  rotator_prehab:          { cmpd:false, ax:0.10, cns:0.25, stab:0.50, exp:false, NEW:true }, // cuban press / external rotation — iso, not a press (§F4)
}

// ── Ordered classifier rules (FIRST match wins) ────────────────────────────
// Specific patterns precede general ones. `eq` = 'BB' | 'MC' | 'free'.
const rules = [
  // explosive / olympic / strongman events
  [/power clean/i, 'clean_power_hang'],
  [/clean ?& ?press|clean every rep|circus db clean/i, 'clean_press_strongman'],
  [/\bsnatch\b(?! grip)/i, 'snatch'],
  [/box jump|depth jumps?|ninja|squat jump|\bdb jumps?\b|step up jumps?/i, 'jump_squat_box'],
  [/kb swing|kettlebell swing/i, 'kb_swing'],
  [/med(icine)? ?ball|ball (throw|slam)/i, 'med_ball_throw'],
  [/tire flip|stone (loading|over)|atlas stone/i, 'strongman_load'],

  // core / planks first (so "Front Plank w/ Band Row" isn't grabbed by row rules)
  [/ab wheel|rollout/i, 'core_ab_wheel'],
  [/hanging (leg|knee)|v-?ups?|toes to bar|leg raises?/i, 'core_hanging_raise'],
  [/russian twist|plate twists?|landmine rotation|woodchop|cable crunch|\bcrunch|sit-?ups?|situps?/i, 'core_cable_crunch'],
  [/plank|pallof|dead-?bug|bird ?dog|copenhagen|bear crawl/i, 'core_plank_pallof'],

  // delts iso
  [/lateral raise|side raise/i, 'lateral_raise'],
  [/front raise|plate front raise/i, 'front_raise'],
  [/rear delt|reverse fly|pull-?aparts?/i, 'rear_delt_fly'],
  [/face pull/i, 'face_pull'],

  // chest fly before chest press; pushups before bench
  [/\bfly\b|flyes|flies|pec deck|cable cross|crossover/i, 'chest_fly_cable_pecdeck'],
  [/push-?ups?/i, 'push_up'],
  [/\bdips?\b/i, 'dip'],

  // triceps (close-grip pressing -> compound; iso variants)
  [/jm press|close ?grip (bench|slingshot)|board close grip|closegrip bench/i, 'triceps_closegrip_bench'],
  [/skull ?crushers?/i, 'triceps_skullcrusher'],
  [/pushdown|push down/i, 'triceps_pushdown'],
  [/tricep kick ?back|kick ?backs?/i, 'triceps_pushdown'],
  [/(overhead|elbows out).*(extension)|tricep.*extension|db extensions?/i, 'triceps_overhead_ext'],

  // overhead / vertical push
  [/push press/i, 'push_press'],
  [/\bjerk\b/i, 'push_press'],
  [/log press|axle press|keg press|viking|press from rack/i, 'ohp_press_strongman'],
  [/landmine.*(floor press|press|jerk)/i, 'shoulder_press_db_seated'],
  [/machine military|machine.*shoulder press|machine.*press/i, 'shoulder_press_machine'],
  // rotator-cuff / external-rotation prehab BEFORE the db-press rule, so a Cuban press
  // (a rear-delt/external-rotation movement) isn't mis-tagged as a vertical-push compound (§F4)
  [/cuban press|external rotation|\bcuban\b/i, 'rotator_prehab'],
  [/db (arnold|cuban|military|shoulder)|arnold press|cuban press/i, 'shoulder_press_db_seated'],
  [/overhead press|military press|behind the neck|bradford|dicks press|pin press|z press|\bohp\b|seated military/i, 'ohp_barbell_standing'],

  // floor press (triceps/chest) handled near bench
  [/db floor press/i, 'bench_dumbbell'],
  [/floor press/i, 'bench_barbell_flat'],

  // bench / horizontal push
  [/machine chest press|chest press machine|chest press/i, 'chest_press_machine'],
  [/\bdb (bench|press)\b|dumbbell (bench|press)|alternating db press|tempo db press/i, 'bench_dumbbell'],
  [/incline (bench|press|db)/i, 'bench_barbell_incline'],
  [/bench|spoto|block press|board press|slingshot bench|count pause|feet up|cambered bar bench|comp bench/i, 'bench_barbell_flat'],

  // vertical pull — pullover/straight-arm before pulldown; pulldown before pull/chin-up
  [/straight arm|pull[ -]?overs?/i, 'lat_pullover'],
  [/pull-?downs?/i, 'lat_pulldown'],
  [/pull-?ups?|chin-?ups?|chinups?/i, 'pull_up_chin_up'],

  // horizontal pull — specific row variants before generic
  [/pendlay/i, 'row_pendlay'],
  [/t-?bar/i, 'row_tbar'],
  [/chest supported|seal rows?|meadows/i, 'row_chest_supported'],
  [/inverted rows?/i, 'row_chest_supported'],
  [/\bbb row|barbell row|yates/i, 'row_barbell_bentover'],
  [/(1-?arm|single arm).*(cable|row)|cable rows?|seated rows?|wide grip seated/i, 'row_seated_cable'],
  [/machine rows?/i, 'row_machine'],
  [/db rows?|dumbbell rows?/i, 'row_dumbbell_supported'],

  // traps
  [/upright rows?|shrugs?/i, 'shrug'],

  // hinge / deadlift family (RDL & good-morning before deadlift; sumo before conv)
  [/rdl|romanian|stiff[ -]?leg|sldl/i, 'rdl'],
  [/good morning|squat morning/i, 'good_morning'],
  [/pull[ -]?throughs?/i, 'cable_pull_through'],
  [/\bghr\b|glute ?ham|nordic/i, 'glute_ham_raise'],
  [/back (raise|extension)|reverse hyper|hyperextension/i, 'back_extension'],
  [/sumo/i, 'deadlift_sumo'],
  [/deadlift|block pull|deficit|conventional|\bconv\b|trap bar|zercher deadlift|box deadlift|halting|isometric (conv|sumo|deadlift)|snatch grip (deadlift|tempo)/i, 'deadlift_conventional'],

  // glutes / hip hinge accessory
  [/hip thrust|glute bridge|glute activation|glute kickback/i, 'hip_thrust_barbell'],

  // legs iso
  [/leg extensions?/i, 'leg_extension'],
  [/hamstring curls?|leg curls?|lying curls?/i, 'leg_curl'],
  [/seated calf/i, 'calf_raise_seated'],
  [/bent knee calf/i, 'calf_raise_seated'],
  [/calf raises?/i, 'calf_raise_standing'],
  [/tib raises?|tibialis/i, 'tibialis_raise'],

  // squats — goblet/cossack/belt/hack/leg-press before generic barbell squat
  [/goblet/i, 'squat_goblet'],
  [/cossack/i, 'lunge_walking'],
  [/belt squat/i, 'squat_hack_machine'],
  [/leg press/i, 'leg_press'],
  [/hack squat/i, 'squat_hack_machine'],
  [/smith.*squat/i, 'squat_smith'],
  [/front squat|pause front/i, 'squat_barbell_front'],
  [/(bulgarian|rear foot elevated|front foot elevated|\brfess\b|\bbss\b).*squat|split squat/i, 'split_squat_bulgarian'],
  [/lunges?|duck walk/i, 'lunge_walking'],
  [/step[ -]?ups?/i, 'step_up'],
  [/squat/i, 'squat_barbell_back'],

  // biceps (after triceps/nordic so they don't leak)
  [/hammer curls?/i, 'curl_dumbbell'],
  [/preacher|cable curls?/i, 'curl_preacher_cable'],
  [/concentration|zottman|drag curls?|spider/i, 'curl_dumbbell'],
  [/ez bar curls?|bb curls?|barbell curls?/i, 'curl_barbell'],
  [/db .*curls?|dumbbell curls?|alternating .*curls?|\bcurls?\b/i, 'curl_dumbbell'],
]

const carryRules = [
  [/suitcase/i, 'carry_suitcase'],
  [/farmer|frame carry|yoke|carry|sled|sandbag/i, 'carry_farmer'],
]

// ── classify ────────────────────────────────────────────────────────────────
const energy = (e) => e.energy_system ? e.energy_system : e.set_type === 'carry' ? 'anaerobic' : e.set_type === 'mobility' ? 'neat' : 'resistance'
const dom = (e) => { const t = Object.entries(e.muscles).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]); return t.length ? t[0][0] : null }
const TIER4_GROUPS = new Set(['abs', 'calves', 'tibialis', 'neck', 'forearms'])

function classify(e) {
  const n = e.name
  if (e.set_type === 'carry') { for (const [re, f] of carryRules) if (re.test(n)) return f; return 'carry_farmer' }
  for (const [re, f] of rules) if (re.test(n)) return f
  return null
}

function tierOf(family, e) {
  const s = SEED[family]; if (!s) return null
  if (s.tierOverride != null) return s.tierOverride
  if (s.exp) return 0
  if (s.cmpd && s.cns >= THRESH.CNS_HEAVY) return 1
  if (s.cmpd) return 2
  if (TIER4_GROUPS.has(dom(e))) return 4
  return 3
}

// cosine overlap on the flat muscle vector (no primary/secondary split needed)
const MK = Object.keys(LIB[0].muscles)
function cos(a, b) {
  let dot = 0, na = 0, nb = 0
  for (const m of MK) { const x = a.muscles[m] || 0, y = b.muscles[m] || 0; dot += x * y; na += x * x; nb += y * y }
  return (na && nb) ? dot / Math.sqrt(na * nb) : 0
}

const assignments = {}
const unmatched = []
const tierHist = { 0: 0, 1: 0, 2: 0, 3: 0, 4: 0 }
const famCount = {}
for (const e of LIB) {
  const eng = energy(e)
  // conditioning / mobility are outside the ordering path — EXCEPT carries, which the
  // handoff still wants tagged with carry families (even though energyOf routes them away).
  if (e.set_type !== 'carry' && (eng === 'neat' || eng === 'aerobic' || eng === 'anaerobic')) {
    assignments[e.name] = { family: null, energy: eng, note: 'conditioning/mobility — outside ordering path' }; continue
  }
  const fam = classify(e)
  if (!fam) { unmatched.push(`${e.name}  [${e.barbell ? 'BB' : e.machine ? 'MC' : 'free'} ${e.set_type}]  ${Object.entries(e.muscles).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([m, v]) => m + ':' + v).join(',')}`); continue }
  const s = SEED[fam]
  const tier = tierOf(fam, e)
  famCount[fam] = (famCount[fam] || 0) + 1
  if (eng === 'resistance') tierHist[tier]++
  assignments[e.name] = { family: fam, energy: eng, tier, isCompound: s.cmpd, axialLoad: s.ax, cnsDemand: s.cns, stability: s.stab, isExplosive: s.exp, newFamily: !!s.NEW }
}

// ── §7 calibration: overlap sanity on known good/bad pairs ──────────────────
const byName = Object.fromEntries(LIB.map((e) => [e.name, e]))
const pair = (a, b) => byName[a] && byName[b] ? cos(byName[a], byName[b]).toFixed(3) : 'N/A'
const badPairs = [['Conventional Deadlift', 'RDLs'], ['Conventional Deadlift', 'Sumo Deadlift'], ['BB Row', 'Shrugs'], ['High Bar Squat', 'Leg Press/Hack Squat'], ['Comp Bench', 'Closegrip Bench']]
const goodPairs = [['Comp Bench', 'Hamstring Curls'], ['BB Row', 'Calf Raises'], ['Overhead Press', 'Lat Pulldowns'], ['Leg Extensions', 'Hamstring Curls']]

// ── report ──────────────────────────────────────────────────────────────────
const resCount = LIB.filter((e) => energy(e) === 'resistance').length
console.log(`\n=== COVERAGE ===`)
console.log(`library: ${LIB.length} | resistance: ${resCount} | matched: ${Object.values(assignments).filter((a) => a.family).length} | unmatched: ${unmatched.length}`)
if (unmatched.length) { console.log(`\n--- UNMATCHED (${unmatched.length}) ---`); unmatched.forEach((u) => console.log('  ' + u)) }
console.log(`\n=== TIER HISTOGRAM (resistance) ===`)
for (const t of [0, 1, 2, 3, 4]) console.log(`  tier ${t}: ${tierHist[t]}`)
console.log(`\n=== NEW-FAMILY USAGE ===`)
Object.entries(famCount).filter(([f]) => SEED[f].NEW).sort((a, b) => b[1] - a[1]).forEach(([f, n]) => console.log(`  ${f}: ${n}`))
console.log(`\n=== FAMILY USAGE (all) ===`)
Object.entries(famCount).sort((a, b) => b[1] - a[1]).forEach(([f, n]) => console.log(`  ${f}: ${n}${SEED[f].NEW ? '  (NEW)' : ''}`))
console.log(`\n=== OVERLAP SANITY (should be HIGH ≥0.6) ===`)
badPairs.forEach(([a, b]) => console.log(`  ${pair(a, b)}  ${a} ↔ ${b}`))
console.log(`\n=== OVERLAP SANITY (should be LOW ≤0.2) ===`)
goodPairs.forEach(([a, b]) => console.log(`  ${pair(a, b)}  ${a} ↔ ${b}`))

const out = {
  _note: 'Phase-1 family tags for the micro ordering layer (docs/micro-ordering-layer-handoff.md + micro-attribute-seeds-handoff.md). NOT yet wired into the engine — awaiting review. Regenerate with: node scripts/tagFamilies.mjs',
  thresholds: THRESH, familySeeds: SEED, assignments,
}
fs.writeFileSync(new URL('../docs/exercise-families.json', import.meta.url), JSON.stringify(out, null, 2))
console.log(`\nwrote docs/exercise-families.json`)
