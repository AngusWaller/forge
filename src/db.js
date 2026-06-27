// ============================================================
// Forge local database (expo-sqlite).
// Three tables:
//   exercises  — the exercise catalogue
//   sessions   — completed-workout history (volume, readiness, …)
//   set_logs   — every logged set (the per-exercise history)
// Seeded once from the static data in data.js; thereafter the DB is
// the source of truth and grows as sessions are completed.
// ============================================================
import * as SQLite from 'expo-sqlite'
import { EXS } from './data'
import LIBRARY from '../exercises.json'
import { NEUTRAL_PREFERENCE } from './engine'
import { getParam, setParam } from './program'
import { FORMULA_PARAMS, cloneFormula } from './macroFormula'

const DB_NAME = 'forge.db'
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

// The exercise-library knowledge base (the engine's reference data; see the
// design handoff §9). Column order is shared by the schema, insert, and read.
const MUSCLE_KEYS = ['pecs', 'shoulders', 'triceps', 'lats', 'traps', 'biceps', 'lower_back', 'glutes', 'hamstrings', 'quads', 'calves', 'tibialis', 'abs']
const PHASE_KEYS = ['hypertrophy', 'bridge', 'strength', 'peaking']
// Bump when exercises.json changes; the library is wiped and re-imported.
// v4/v5: each exercise now carries a movement `family` (micro ordering layer).
// v6: DB Cuban Press re-familied shoulder_press_db_seated → rotator_prehab (§F4).
const LIBRARY_VERSION = 6
// Bump to wipe + re-seed program_config from the current code defaults (drops
// any in-DB tuning). Leave unchanged to keep edits + merely add new params.
// v9: program_config now holds the FORMULA config (macroFormula.FORMULA_PARAMS),
// replacing the retired forward-sim params — a full stomp + reseed.
const PROGRAM_CONFIG_VERSION = 9

let _dbPromise = null

export function getDb() {
  if (!_dbPromise) _dbPromise = open()
  return _dbPromise
}

async function open() {
  const db = await SQLite.openDatabaseAsync(DB_NAME)
  await db.execAsync(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS exercises (
      id           INTEGER PRIMARY KEY AUTOINCREMENT,
      name         TEXT NOT NULL UNIQUE,
      section      TEXT,
      reps_range   TEXT,
      total_reps   TEXT,
      rest_seconds INTEGER,
      top_weight   REAL,
      default_sets INTEGER,
      start_weight REAL,
      start_reps   INTEGER
    );

    CREATE TABLE IF NOT EXISTS sessions (
      id           INTEGER PRIMARY KEY AUTOINCREMENT,
      day          INTEGER,
      date         TEXT,
      phase        TEXT,
      color        TEXT,
      volume       INTEGER,
      duration     INTEGER,
      readiness    INTEGER,
      sets         INTEGER,
      top_set      TEXT,
      avg_rpe      REAL,
      performed_at INTEGER
    );

    CREATE TABLE IF NOT EXISTS set_logs (
      id           INTEGER PRIMARY KEY AUTOINCREMENT,
      exercise_id  INTEGER REFERENCES exercises(id),
      session_id   INTEGER REFERENCES sessions(id),
      weight       REAL,
      reps         INTEGER,
      rpe          REAL,
      date_label   TEXT,
      performed_at INTEGER
    );
    CREATE INDEX IF NOT EXISTS idx_setlogs_ex ON set_logs(exercise_id, performed_at DESC);

    CREATE TABLE IF NOT EXISTS meta (
      key   TEXT PRIMARY KEY,
      value TEXT
    );

    CREATE TABLE IF NOT EXISTS exercise_library (
      id                   INTEGER PRIMARY KEY AUTOINCREMENT,
      name                 TEXT NOT NULL UNIQUE,
      requires_barbell     INTEGER NOT NULL DEFAULT 0,
      requires_gym_machine INTEGER NOT NULL DEFAULT 0,
      set_type             TEXT NOT NULL,
      unit_duration        INTEGER,
      ${MUSCLE_KEYS.map((m) => `m_${m} INTEGER NOT NULL DEFAULT 0`).join(',\n      ')},
      ${PHASE_KEYS.map((p) => `ph_${p} INTEGER NOT NULL DEFAULT 0`).join(',\n      ')},
      general_intensity    INTEGER NOT NULL DEFAULT 0,
      energy_system        TEXT NOT NULL DEFAULT 'resistance',
      family               TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_lib_settype ON exercise_library(set_type);

    -- User edits that override the seeded library. Kept in a separate table so
    -- a library re-import (version bump) preserves the user's tuning. Any column
    -- left NULL falls back to the library value; preference NULL => neutral.
    CREATE TABLE IF NOT EXISTS exercise_overrides (
      name              TEXT PRIMARY KEY,
      preference        INTEGER,
      general_intensity INTEGER,
      muscles_json      TEXT,
      phase_json        TEXT,
      commonality       INTEGER,
      energy_system     TEXT,
      family            TEXT
    );

    -- Macro simulation constants/weights (the plan-debug tuning surface). One
    -- row per param (dotted-path key, JSON value); seeded from the code defaults.
    CREATE TABLE IF NOT EXISTS program_config (
      key   TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    -- Per-exercise RPE calibration: the estimated 1RM (and the RPE-9 load it
    -- implies) established the first time an exercise is performed. Keyed by NAME
    -- like exercise_overrides so a library re-import preserves it. Purely additive
    -- (CREATE IF NOT EXISTS) — no version bump, existing data untouched.
    CREATE TABLE IF NOT EXISTS exercise_calibrations (
      name          TEXT PRIMARY KEY,
      e1rm          REAL NOT NULL,
      rpe9_weight   REAL NOT NULL,
      rpe9_reps     INTEGER NOT NULL,
      confidence    REAL NOT NULL,
      calibrated_at INTEGER NOT NULL
    );

    -- When each exercise was last PERFORMED (most recent logged set), keyed by
    -- NAME so it spans the full library and survives a re-import. The micro engine
    -- reads this as a staleness/variety signal (recently-done lifts are down-weighted
    -- so selection rotates). Additive — no version bump.
    CREATE TABLE IF NOT EXISTS exercise_recency (
      name    TEXT PRIMARY KEY,
      last_at INTEGER NOT NULL
    );

    -- The in-flight (started, unfinished) session — the whole session object as
    -- JSON in a single row (id=1) — so it survives navigating around the app AND
    -- an app restart, and can be resumed from the Train tab. Written on start +
    -- after each set change; cleared on finish/discard. Additive — no version bump.
    CREATE TABLE IF NOT EXISTS active_session (
      id         INTEGER PRIMARY KEY CHECK (id = 1),
      data       TEXT NOT NULL,
      updated_at INTEGER NOT NULL
    );
  `)
  // Migrate pre-existing exercise_overrides tables that predate the commonality
  // column (CREATE IF NOT EXISTS won't add it). Idempotent — ignore "duplicate
  // column" on installs that already have it.
  try { await db.execAsync('ALTER TABLE exercise_overrides ADD COLUMN commonality INTEGER;') } catch (e) { /* column already exists */ }
  try { await db.execAsync('ALTER TABLE exercise_overrides ADD COLUMN energy_system TEXT;') } catch (e) { /* column already exists */ }
  try { await db.execAsync('ALTER TABLE exercise_overrides ADD COLUMN family TEXT;') } catch (e) { /* column already exists */ }
  // Pre-existing exercise_library tables predate the energy_system column; CREATE IF
  // NOT EXISTS won't add it, and the versioned reseed below INSERTs into it — so add
  // it here first (idempotent) or the reseed throws and the library never updates.
  try { await db.execAsync(`ALTER TABLE exercise_library ADD COLUMN energy_system TEXT NOT NULL DEFAULT 'resistance';`) } catch (e) { /* column already exists */ }
  try { await db.execAsync('ALTER TABLE exercise_library ADD COLUMN family TEXT;') } catch (e) { /* column already exists */ }
  await seed(db)
  await syncLibrary(db)
  await seedProgramConfig(db)
  return db
}

function fmtDate(ts) {
  const d = new Date(ts)
  return `${d.getDate()} ${MONTHS[d.getMonth()]}`
}

// Idempotent — only seeds a table when it is empty. Seeds the exercise catalogue
// ONLY; training history (past sessions + logged sets) is intentionally not seeded
// so a fresh install / reset starts truly blank — Day 1, no exhaustion trend and no
// session history until the athlete logs real workouts (logCompletedSession fills
// these from then on).
async function seed(db) {
  const exCount = (await db.getFirstAsync('SELECT COUNT(*) AS n FROM exercises')).n
  if (exCount === 0) {
    for (const ex of EXS) {
      await db.runAsync(
        `INSERT INTO exercises (name, section, reps_range, total_reps, rest_seconds, top_weight, default_sets, start_weight, start_reps)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        ex.name, ex.section, ex.repsRange, ex.total, ex.rest, ex.top, ex.sets, ex.startW, ex.startR
      )
    }
  }
}

// Import the 295-row exercise library from the bundled JSON. Versioned, not
// "seed-if-empty": bumping LIBRARY_VERSION wipes and re-imports so the dataset
// can be re-tuned offline and shipped without a manual reset. The library has
// no dependents (set_logs references the demo `exercises` table), so a wipe is
// safe.
// Energy system an exercise belongs to. Explicit in the JSON for new conditioning
// entries; derived for the legacy strength library (carries are conditioning,
// mobility is recovery/NEAT, everything else is the resistance/muscle-coverage block).
export function energySystemOf(e) {
  if (e.energy_system) return e.energy_system
  if (e.set_type === 'carry') return 'anaerobic'
  if (e.set_type === 'mobility') return 'neat'
  return 'resistance'
}

async function syncLibrary(db) {
  const row = await db.getFirstAsync(`SELECT value FROM meta WHERE key = 'library_version'`)
  if (row && Number(row.value) === LIBRARY_VERSION) return

  const cols = [
    'name', 'requires_barbell', 'requires_gym_machine', 'set_type', 'unit_duration',
    ...MUSCLE_KEYS.map((m) => `m_${m}`),
    ...PHASE_KEYS.map((p) => `ph_${p}`),
    'general_intensity', 'energy_system', 'family',
  ]
  const placeholders = cols.map(() => '?').join(', ')
  const sql = `INSERT INTO exercise_library (${cols.join(', ')}) VALUES (${placeholders})`

  await db.withTransactionAsync(async () => {
    await db.execAsync('DELETE FROM exercise_library;')
    for (const e of LIBRARY) {
      await db.runAsync(
        sql,
        e.name,
        e.barbell ? 1 : 0,
        e.machine ? 1 : 0,
        e.set_type,
        e.unit_duration,
        ...MUSCLE_KEYS.map((m) => e.muscles[m] ?? 0),
        ...PHASE_KEYS.map((p) => e.phase[p] ?? 0),
        e.general_intensity ?? 0,
        energySystemOf(e),
        e.family ?? null
      )
    }
    await db.runAsync(
      `INSERT INTO meta (key, value) VALUES ('library_version', ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
      String(LIBRARY_VERSION)
    )
  })
}

// ─── Program config (macro tuning constants) ───

// Every key the schema exposes (dotted paths into the formula config).
function programParamKeys() {
  const keys = []
  FORMULA_PARAMS.forEach((g) => g.params.forEach((p) => keys.push(p.key)))
  return keys
}

// Seed the DB from the code defaults. On a version bump, wipe + re-seed (drops
// in-DB tuning); otherwise just insert any params not yet stored (new keys flow
// in, existing values — including the user's edits — persist).
async function seedProgramConfig(db) {
  const ver = await db.getFirstAsync(`SELECT value FROM meta WHERE key = 'program_config_version'`)
  const fresh = !ver || Number(ver.value) !== PROGRAM_CONFIG_VERSION
  const def = cloneFormula()
  await db.withTransactionAsync(async () => {
    if (fresh) await db.execAsync('DELETE FROM program_config;')
    const have = {}
    ;(await db.getAllAsync('SELECT key FROM program_config')).forEach((r) => { have[r.key] = true })
    for (const key of programParamKeys()) {
      if (have[key]) continue
      await db.runAsync('INSERT OR IGNORE INTO program_config (key, value) VALUES (?, ?)', key, JSON.stringify(getParam(def, key)))
    }
    await db.runAsync(
      `INSERT INTO meta (key, value) VALUES ('program_config_version', ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
      String(PROGRAM_CONFIG_VERSION)
    )
  })
}

// The full formula config = code defaults with every stored override applied.
export async function getProgramConfig() {
  const db = await getDb()
  const cfg = cloneFormula()
  const rows = await db.getAllAsync('SELECT key, value FROM program_config')
  rows.forEach((r) => { try { setParam(cfg, r.key, JSON.parse(r.value)) } catch (e) { /* skip bad row */ } })
  return cfg
}

// Upsert one tuned constant.
export async function setProgramConfigValue(key, value) {
  const db = await getDb()
  await db.runAsync(
    `INSERT INTO program_config (key, value) VALUES (?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
    key, JSON.stringify(value)
  )
}

// Reset all tuning back to the code defaults.
export async function resetProgramConfig() {
  const db = await getDb()
  await db.execAsync('DELETE FROM program_config;')
  await db.runAsync(`DELETE FROM meta WHERE key = 'program_config_version'`)
  await seedProgramConfig(db)
  return getProgramConfig()
}

// ─── Read API (rows mapped back to the app's data shapes) ───

export async function getExercises() {
  const db = await getDb()
  const rows = await db.getAllAsync('SELECT * FROM exercises ORDER BY id')
  return rows.map((r) => ({
    id: r.id, name: r.name, section: r.section,
    repsRange: r.reps_range, total: r.total_reps, rest: r.rest_seconds,
    top: r.top_weight, sets: r.default_sets, startW: r.start_weight, startR: r.start_reps,
  }))
}

export async function getSessions() {
  const db = await getDb()
  const rows = await db.getAllAsync('SELECT * FROM sessions ORDER BY id')
  return rows.map((r) => ({
    id: r.id, day: r.day, date: r.date, phase: r.phase, color: r.color,
    volume: r.volume, dur: r.duration, readiness: r.readiness,
    sets: r.sets, topSet: r.top_set, avgRpe: r.avg_rpe,
  }))
}

// Map an exercise_library row back to the engine's record shape (mirrors
// exercises.json, plus the row `id`).
function mapLibraryRow(r) {
  const muscles = {}
  MUSCLE_KEYS.forEach((m) => { muscles[m] = r[`m_${m}`] })
  const phase = {}
  PHASE_KEYS.forEach((p) => { phase[p] = r[`ph_${p}`] })
  return {
    id: r.id,
    name: r.name,
    barbell: !!r.requires_barbell,
    machine: !!r.requires_gym_machine,
    set_type: r.set_type,
    unit_duration: r.unit_duration,
    muscles,
    phase,
    general_intensity: r.general_intensity,
    energy_system: r.energy_system || 'resistance',
    family: r.family || null,
  }
}

// Commonality (0..10): how mainstream a movement is, used by the micro engine to
// favour common lifts over niche ones. The library has no seeded value, so derive
// a sensible default by name (competition lifts high, strongman/odd implements low,
// neutral otherwise); the user fine-tunes per exercise via an override.
const NEUTRAL_COMMONALITY = 5
function defaultCommonality(rec) {
  const n = (rec.name || '').toLowerCase()
  // niche / odd-implement / strongman work — uncommon in general training
  if (/\b(stone|atlas|yoke|log|axle|circus|keg|sandbag|farmer|sled|prowler|tire|hussafell|husafell|duck walk|viking|conan|fingal|frame carry|sledgehammer|battle rope)\b/.test(n)) return 3
  // competition lifts + close variants — the most common barbell work
  if (/\b(comp|competition)\b/.test(n) && /(squat|bench|deadlift|press)/.test(n)) return 10
  if (/(back squat|front squat|high bar|low bar|bench press|conventional deadlift|sumo deadlift|overhead press|\bohp\b|barbell row|\bbb row\b|romanian)/.test(n)) return 9
  // mainstream movements (machine + free-weight staples)
  if (/(squat|bench|deadlift|press|\brow\b|curl|extension|raise|pulldown|pull-?up|chin|\bdip\b|lunge|\bfly\b|push-?up|calf|leg press|hip thrust|pull ?over|lateral)/.test(n)) return 7
  return NEUTRAL_COMMONALITY
}

// Overlay a user-override row onto a base library record. Non-null override
// columns win; preference + commonality default to neutral/heuristic when unset.
function applyOverride(base, ov) {
  if (!ov) return { ...base, preference: NEUTRAL_PREFERENCE, commonality: defaultCommonality(base) }
  return {
    ...base,
    muscles: ov.muscles_json ? { ...base.muscles, ...JSON.parse(ov.muscles_json) } : base.muscles,
    phase: ov.phase_json ? { ...base.phase, ...JSON.parse(ov.phase_json) } : base.phase,
    general_intensity: ov.general_intensity != null ? ov.general_intensity : base.general_intensity,
    preference: ov.preference != null ? ov.preference : NEUTRAL_PREFERENCE,
    commonality: ov.commonality != null ? ov.commonality : defaultCommonality(base),
    energy_system: ov.energy_system != null ? ov.energy_system : base.energy_system,
    family: ov.family != null ? ov.family : base.family,
    edited: true,
  }
}

// The full exercise-library knowledge base (295 rows), as engine records,
// with any user overrides applied (incl. `preference`).
export async function getExerciseLibrary() {
  const db = await getDb()
  const rows = await db.getAllAsync('SELECT * FROM exercise_library ORDER BY name')
  const ovRows = await db.getAllAsync('SELECT * FROM exercise_overrides')
  const ov = {}
  ovRows.forEach((r) => { ov[r.name] = r })
  return rows.map((r) => applyOverride(mapLibraryRow(r), ov[r.name]))
}

export async function getLibraryExercise(id) {
  const db = await getDb()
  const r = await db.getFirstAsync('SELECT * FROM exercise_library WHERE id = ?', id)
  if (!r) return null
  const ov = await db.getFirstAsync('SELECT * FROM exercise_overrides WHERE name = ?', r.name)
  return applyOverride(mapLibraryRow(r), ov)
}

// ─── Exercise override write API (Profile → Exercises) ───

// Upsert a partial override. `patch` may contain any of:
//   preference (0..10), general_intensity (0..100), commonality (0..10),
//   muscles ({slug:0..100}), phase ({slug:0..100}), family (string)
export async function setExerciseOverride(name, patch) {
  const db = await getDb()
  const cur = (await db.getFirstAsync('SELECT * FROM exercise_overrides WHERE name = ?', name)) || {}
  const next = {
    preference: patch.preference != null ? patch.preference : (cur.preference != null ? cur.preference : null),
    general_intensity: patch.general_intensity != null ? patch.general_intensity : (cur.general_intensity != null ? cur.general_intensity : null),
    commonality: patch.commonality != null ? patch.commonality : (cur.commonality != null ? cur.commonality : null),
    energy_system: patch.energy_system != null ? patch.energy_system : (cur.energy_system != null ? cur.energy_system : null),
    family: patch.family != null ? patch.family : (cur.family != null ? cur.family : null),
    muscles_json: patch.muscles ? JSON.stringify(patch.muscles) : (cur.muscles_json || null),
    phase_json: patch.phase ? JSON.stringify(patch.phase) : (cur.phase_json || null),
  }
  await db.runAsync(
    `INSERT INTO exercise_overrides (name, preference, general_intensity, commonality, energy_system, family, muscles_json, phase_json)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(name) DO UPDATE SET
       preference = excluded.preference,
       general_intensity = excluded.general_intensity,
       commonality = excluded.commonality,
       energy_system = excluded.energy_system,
       family = excluded.family,
       muscles_json = excluded.muscles_json,
       phase_json = excluded.phase_json`,
    name, next.preference, next.general_intensity, next.commonality, next.energy_system, next.family, next.muscles_json, next.phase_json
  )
}

export function setExercisePreference(name, preference) {
  return setExerciseOverride(name, { preference })
}

// Clear all overrides for an exercise (back to the seeded library values).
export async function resetExerciseOverride(name) {
  const db = await getDb()
  await db.runAsync('DELETE FROM exercise_overrides WHERE name = ?', name)
}

// ─── RPE calibration (keyed by exercise name) ───

// One calibration row, or null if the exercise is uncalibrated.
export async function getExerciseCalibration(name) {
  const db = await getDb()
  return db.getFirstAsync('SELECT * FROM exercise_calibrations WHERE name = ?', name)
}

// All calibrations as a { name: row } map — consumed once when building a session.
export async function getCalibrations() {
  const db = await getDb()
  const rows = await db.getAllAsync('SELECT * FROM exercise_calibrations')
  const map = {}
  rows.forEach((r) => { map[r.name] = r })
  return map
}

// Upsert a committed calibration.
export async function setExerciseCalibration(name, { e1rm, rpe9_weight, rpe9_reps, confidence }) {
  const db = await getDb()
  await db.runAsync(
    `INSERT INTO exercise_calibrations (name, e1rm, rpe9_weight, rpe9_reps, confidence, calibrated_at)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(name) DO UPDATE SET
       e1rm = excluded.e1rm, rpe9_weight = excluded.rpe9_weight,
       rpe9_reps = excluded.rpe9_reps, confidence = excluded.confidence,
       calibrated_at = excluded.calibrated_at`,
    name, e1rm, rpe9_weight, rpe9_reps, confidence, Date.now()
  )
}

// Clear a calibration (force re-calibration).
export async function resetExerciseCalibration(name) {
  const db = await getDb()
  await db.runAsync('DELETE FROM exercise_calibrations WHERE name = ?', name)
}

// ─── Exercise recency (last-performed, keyed by name) ───

// All recency timestamps as a { name: last_at } map — consumed once per session
// build; the micro engine turns it into days-since for its staleness penalty.
export async function getRecency() {
  const db = await getDb()
  const rows = await db.getAllAsync('SELECT name, last_at FROM exercise_recency')
  const map = {}
  rows.forEach((r) => { map[r.name] = r.last_at })
  return map
}

// Stamp each named exercise as performed at `at`. Upsert; idempotent per name.
export async function recordExerciseUsage(names, at) {
  const db = await getDb()
  const ts = at || Date.now()
  for (const name of new Set(names || [])) {
    if (!name) continue
    await db.runAsync(
      `INSERT INTO exercise_recency (name, last_at) VALUES (?, ?)
       ON CONFLICT(name) DO UPDATE SET last_at = excluded.last_at`,
      name, ts
    )
  }
}

// ─── In-flight session (resume across navigation / restart) ───

// Upsert the single active-session row with the serialized session blob.
export async function saveActiveSession(data, at) {
  const db = await getDb()
  await db.runAsync(
    `INSERT INTO active_session (id, data, updated_at) VALUES (1, ?, ?)
     ON CONFLICT(id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at`,
    JSON.stringify(data), at || Date.now()
  )
}

// The stored in-flight session blob, or null if none / unparseable.
export async function getActiveSession() {
  const db = await getDb()
  const row = await db.getFirstAsync('SELECT data FROM active_session WHERE id = 1')
  if (!row) return null
  try { return JSON.parse(row.data) } catch (e) { return null }
}

export async function clearActiveSession() {
  const db = await getDb()
  await db.runAsync('DELETE FROM active_session WHERE id = 1')
}

// All logged sets since `sinceTs`, joined to the exercise name (so they can be
// mapped to library muscle profiles). Drives the home muscle-exhaustion trend.
export async function getMuscleLoadHistory(sinceTs = 0) {
  const db = await getDb()
  return db.getAllAsync(
    `SELECT e.name AS name, sl.reps AS reps, sl.weight AS weight, sl.rpe AS rpe, sl.performed_at AS performed_at
     FROM set_logs sl JOIN exercises e ON e.id = sl.exercise_id
     WHERE sl.performed_at >= ? ORDER BY sl.performed_at ASC`,
    sinceTs
  )
}

// Per-exercise history, newest first.
export async function getExerciseHistory(exerciseId, limit = 20) {
  const db = await getDb()
  return db.getAllAsync(
    'SELECT * FROM set_logs WHERE exercise_id = ? ORDER BY performed_at DESC LIMIT ?',
    exerciseId, limit
  )
}

export async function getExerciseHistoryByName(name, limit = 20) {
  const db = await getDb()
  return db.getAllAsync(
    `SELECT sl.* FROM set_logs sl JOIN exercises e ON e.id = sl.exercise_id
     WHERE e.name = ? ORDER BY sl.performed_at DESC LIMIT ?`,
    name, limit
  )
}

// ─── Write API ───

// Persist a finished workout: one sessions row + a set_logs row per completed set.
// `summary` = the sessions columns; `loggedSets` = [{ exerciseName, weight, reps, rpe }].
export async function logCompletedSession(summary, loggedSets) {
  const db = await getDb()
  const ts = summary.performed_at || Date.now()
  const res = await db.runAsync(
    `INSERT INTO sessions (day, date, phase, color, volume, duration, readiness, sets, top_set, avg_rpe, performed_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    summary.day, summary.date, summary.phase, summary.color, summary.volume,
    summary.dur, summary.readiness, summary.sets, summary.topSet, summary.avgRpe, ts
  )
  const sessionId = res.lastInsertRowId
  const exRows = await db.getAllAsync('SELECT id, name FROM exercises')
  const idByName = {}
  exRows.forEach((r) => { idByName[r.name] = r.id })
  const label = fmtDate(ts)
  for (const set of loggedSets || []) {
    // capture set_logs for the FULL library (not just the demo catalogue) — auto-add
    // a minimal exercises row for any unseen name, so the muscle-exhaustion history
    // (which joins set_logs → exercises.name → library muscle profile) is complete.
    let exId = idByName[set.exerciseName]
    if (!exId) {
      await db.runAsync('INSERT OR IGNORE INTO exercises (name) VALUES (?)', set.exerciseName)
      const r = await db.getFirstAsync('SELECT id FROM exercises WHERE name = ?', set.exerciseName)
      exId = r && r.id
      if (exId) idByName[set.exerciseName] = exId
    }
    if (!exId) continue
    await db.runAsync(
      `INSERT INTO set_logs (exercise_id, session_id, weight, reps, rpe, date_label, performed_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      exId, sessionId, set.weight, set.reps, set.rpe, label, ts
    )
  }
  // Stamp every performed exercise (by name) so the micro engine can rotate away
  // from recently-trained movements. Keyed by name -> spans the full library, not
  // just the demo `exercises` rows that set_logs references.
  await recordExerciseUsage((loggedSets || []).map((s) => s.exerciseName), ts)
  return sessionId
}

// Dev helper: wipe all data and re-seed from the static catalogue.
export async function resetDatabase() {
  const db = await getDb()
  await db.execAsync('DELETE FROM set_logs; DELETE FROM sessions; DELETE FROM exercises; DELETE FROM exercise_calibrations; DELETE FROM exercise_recency;')
  await seed(db)
}

// Full reset (Profile → Reset all data): the in-app equivalent of deleting
// forge.db. Wipes every user-state table — history, calibrations, recency,
// exercise overrides, program tuning, the in-flight session — and clears the
// version meta so the bundled library + program defaults re-seed, then re-seeds
// the demo catalogue. (AsyncStorage profile/plan blob is cleared separately by
// the caller, which then routes back to onboarding.)
export async function resetAllData() {
  const db = await getDb()
  await db.execAsync(`
    DELETE FROM set_logs;
    DELETE FROM sessions;
    DELETE FROM exercises;
    DELETE FROM exercise_calibrations;
    DELETE FROM exercise_recency;
    DELETE FROM exercise_overrides;
    DELETE FROM active_session;
    DELETE FROM program_config;
    DELETE FROM meta;
  `)
  await seed(db)              // re-seed demo exercises / sessions / set_logs
  await syncLibrary(db)       // meta cleared → re-import the library from JSON
  await seedProgramConfig(db) // meta cleared → re-seed program tuning defaults
}

// Counts for diagnostics.
export async function counts() {
  const db = await getDb()
  const ex = (await db.getFirstAsync('SELECT COUNT(*) AS n FROM exercises')).n
  const ses = (await db.getFirstAsync('SELECT COUNT(*) AS n FROM sessions')).n
  const logs = (await db.getFirstAsync('SELECT COUNT(*) AS n FROM set_logs')).n
  const lib = (await db.getFirstAsync('SELECT COUNT(*) AS n FROM exercise_library')).n
  const cal = (await db.getFirstAsync('SELECT COUNT(*) AS n FROM exercise_calibrations')).n
  const rec = (await db.getFirstAsync('SELECT COUNT(*) AS n FROM exercise_recency')).n
  return { exercises: ex, sessions: ses, setLogs: logs, library: lib, calibrations: cal, recency: rec }
}
