import React from 'react'
import { View, ScrollView, ActivityIndicator, StyleSheet, AppState } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import AsyncStorage from '@react-native-async-storage/async-storage'
import * as DB from './db'
import { c } from './theme'
import {
  EXS, VALS, LEGEND, SECTION_COLOR,
  rdMeta, plates, plateChips, exercisesFor, buildSession,
} from './data'
import { planForBrief, POWERLIFT_TARGETS } from './macro'
import { generateDaily, checkinToReadiness, readinessFactor, readinessBreakdown, buildSessionFromPlan, buildExhaustionTrend } from './orchestrator'
import { calibStep, calibrationConfidence, defaultCalibrationReps, defaultWeight, estimate1RM, loadForRPE, CAL_CFG } from './rpe'
import { DEFAULT_PERIODIZATION, DEFAULT_WEEKDAYS, WEEKDAY_LABELS, VOLUME_MODELS, getParam, setParam, weekPattern, trainingCount } from './program'
import { formulaHandoff, buildFormulaProgram, formulaPhaseForDay, formulaTotalDays, formulaFromConfig } from './macroAdapter'
import { DEFAULT_FORMULA, FORMULA_PARAMS, cloneFormula } from './macroFormula'
import { attrsForFamily, tierOf, FAMILY_GROUPS, familyLabel } from './orderingSeeds'
import { splitLabel } from './split'

import AuroraBackground from './components/AuroraBackground'
import TabBar from './components/TabBar'
import RestTimer from './components/RestTimer'
import * as TimerAlert from './timerAlert'
import ConfirmModal from './components/ConfirmModal'

import OnboardingScreen from './screens/OnboardingScreen'
import HomeScreen from './screens/HomeScreen'
import TrainScreen from './screens/TrainScreen'
import InsightsScreen from './screens/InsightsScreen'
import ProfileScreen from './screens/ProfileScreen'
import SessionScreen from './screens/SessionScreen'
import SummaryScreen from './screens/SummaryScreen'
import ExWarmupScreen from './screens/ExWarmupScreen'
import CheckinScreen from './screens/CheckinScreen'
import MusclesScreen from './screens/MusclesScreen'
import WarmupScreen from './screens/WarmupScreen'
import PlanScreen from './screens/PlanScreen'
import ExercisesScreen from './screens/ExercisesScreen'
import ExerciseEditScreen from './screens/ExerciseEditScreen'
import PlanDebugScreen from './screens/PlanDebugScreen'
import RpeCalibrationScreen from './screens/RpeCalibrationScreen'

const SCALE = ['Low', 'Tired', 'Average', 'Great', 'Extra']
const SCALE_COLORS = ['#f08f6e', '#f3c66a', '#7ad0ee', '#7adfb0', '#a78bfa']
const MUSCLE_SCALE = ['Low', 'Tired', 'Normal', 'Great', 'Extra']
const MUSCLE_NAMES = ['Pecs / Shoulders / Triceps', 'Lats / Traps / Biceps', 'Lower Back', 'Glutes / Hamstrings', 'Quads']
// Compact labels for the readiness card's muscle bars (one per check-in group).
const WR_GROUP_LABELS = ['Push', 'Pull', 'Lower back', 'Glute / Ham', 'Quads']
const WARM_LIST = [
  ['Dead Bugs', '2 × 8 / side'], ['Glute Bridge', '2 × 12'], ['Bird Dogs', '2 × 8 / side'],
  ['Bear Crawl', '2 × 20 m'], ['Goblet Squat', '2 × 10 · light'], ['DB Cuban Press', '2 × 10 · light'],
]
const DIFF_WORDS = { 5: 'Easy', 6: 'Moderate', 7: 'Solid', 8: 'Hard', 9: 'Very hard', 10: 'Max effort' }

// Selectable training plans (only one for now).
const PLANS = [
  { id: 'powerlift', name: 'Powerlifts', desc: 'Squat · Bench · Deadlift — strength focus', icon: 'dumbbell' },
]

// Display labels + grouping for the per-muscle plan targets (engine slugs).
const MUSCLE_LABELS = {
  pecs: 'Chest', shoulders: 'Shoulders', triceps: 'Triceps', lats: 'Lats', traps: 'Traps',
  biceps: 'Biceps', lower_back: 'Lower back', glutes: 'Glutes', hamstrings: 'Hamstrings',
  quads: 'Quads', calves: 'Calves', tibialis: 'Tibialis', abs: 'Abs',
}
const PLAN_MUSCLE_GROUPS = [
  { title: 'Push', slugs: ['pecs', 'shoulders', 'triceps'] },
  { title: 'Pull', slugs: ['lats', 'traps', 'biceps'] },
  { title: 'Core', slugs: ['abs', 'lower_back'] },
  { title: 'Lower body', slugs: ['glutes', 'hamstrings', 'quads', 'calves', 'tibialis'] },
]
const MAX_TARGET = 10  // plan per-muscle target slider range
const PHASE_KEYS = ['hypertrophy', 'bridge', 'strength', 'peaking']

// Short plain-language intent for each derived phase role (read-only UI copy).
const PHASE_INTENT = {
  bridge: 'Acclimate to the new program — gentle on-ramp before accumulation.',
  hypertrophy: 'Ramp volume from MEV until systemic fatigue erodes usable MRV down to meet it → deload. Length is emergent.',
  strength: 'Volume tapers while weight climbs; ends on accumulated neural fatigue.',
  peak: 'Lowest volume, highest weight — shed fatigue so strength surfaces.',
}

// Map a 0..10 preference to a label + colour (5 = neutral).
function prefMeta(p) {
  if (p >= 8) return { label: 'Favourite', color: c.brandMint }
  if (p > 5) return { label: 'Favoured', color: c.brandMint }
  if (p === 5) return { label: 'Neutral', color: c.fgSecondary }
  if (p >= 3) return { label: 'Less often', color: c.brandAmber }
  if (p >= 1) return { label: 'Rarely', color: c.brandCoral }
  return { label: 'Avoid', color: c.brandCoral }
}
// Commonality (0..10): how mainstream the movement is. Drives micro selection bias.
function commonMeta(c2) {
  if (c2 == null) return { label: 'Common', color: c.fgSecondary }
  if (c2 >= 9) return { label: 'Staple', color: c.brandMint }
  if (c2 > 5) return { label: 'Common', color: c.brandMint }
  if (c2 === 5) return { label: 'Typical', color: c.fgSecondary }
  if (c2 >= 3) return { label: 'Uncommon', color: c.brandAmber }
  return { label: 'Niche', color: c.brandCoral }
}
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1)

// A fixed, fresh readiness scenario for the Plan preview, so the engine's
// output reflects the WEIGHTS being tuned rather than today's fatigue.
const FRESH_FATIGUE = Object.keys(MUSCLE_LABELS).reduce((o, m) => { o[m] = 10; return o }, {})
const PREVIEW_READINESS = { timeMin: 90, sleepH: 8, fatigue: FRESH_FATIGUE }

// Persisted app state (onboarding profile) key.
const STORAGE_KEY = 'forge.v1'

export default class Forge extends React.Component {
  constructor(props) {
    super(props)
    this.state = {
      hydrated: false,
      onboarded: false,
      profile: { name: '', weight: '', plan: 'powerlift' },
      planWeights: { ...POWERLIFT_TARGETS }, // per-muscle macro targets (tunable)
      planEnergyWeights: { anaerobic: 4, aerobic: 3, neat: 2 }, // spare-time split across energy systems (0 = off)
      sessionHours: 2,      // plan-level default gym-session length (hrs); seeds the per-session time picker
      changeoverMin: 5,     // assumed teardown/setup mins per barbell/machine movement (free exempt)
      exerciseSoftCap: 6,   // movements before the anti-sprawl count counter-weight kicks in
      periodization: { ...DEFAULT_PERIODIZATION, weekdays: [...DEFAULT_WEEKDAYS] }, // bridge + weekday config; phases derived
      library: [],          // exercise library (DB-backed, with overrides applied)
      calibrations: {},     // { exName: calibration row } — per-exercise RPE-9 reference (DB-backed)
      recency: {},          // { exName: last_at ms } — last-performed, feeds micro staleness (DB-backed)
      setHistory: [],       // logged sets (last ~30d) → home muscle-exhaustion trend (DB-backed)
      programConfig: null,  // DB-backed FORMULA config (landmarks/phases/k_f); null until loaded → DEFAULT_FORMULA
      exEdit: null,         // name of the exercise being edited
      exEditReturn: 'exercises', // screen the exercise editor's back button returns to
      exSearch: '',         // Exercises list search query
      sessions: [], // DB-backed completed-session history (empty until the athlete logs workouts)
      tab: 'home', screen: 'main', sessionStarted: false, lift: 'all',
      ciTime: 120, ciSleep: 8, ciMood: 2, ciRecovery: 2,   // ciTime seeded from sessionHours (2h); mood/recovery default 'Average'
      warmDone: {}, muscles: [2, 2, 2, 2, 2], wuDone: {}, confirmDel: null, confirmNewSession: false, confirmReset: false, // per-muscle readiness default 'Normal'
      sessComplete: true, sessDiff: 7, exIdx: 0, wuTarget: 120, wuBar: 20,
      restActive: false, restLeft: 0, restTotal: 0, restEndsAt: 0, openSession: null,
      // RPE calibration (session-local until committed)
      calibActive: false, calibExName: '', calibSets: [], calibReps: 5, calibRpe: 8, calibWeight: 0, calibReturn: null, calibConfirmOpen: false,
      session: buildSession(false),
    }
    this.ciNotes = ''
    this.summaryNotes = ''
    this._t = null
    this._appStateSub = null
  }

  async componentDidMount() {
    // The rest timer is wall-clock based (see startTimer); resync the moment we return
    // to the foreground, since JS timers are frozen while the app is backgrounded.
    this._appStateSub = AppState.addEventListener('change', this.handleAppState)
    this.loadDb()
    try {
      const raw = await AsyncStorage.getItem(STORAGE_KEY)
      if (raw) {
        const saved = JSON.parse(raw)
        this.setState((st) => {
          const sp = saved.periodization || {}
          // migrate a legacy numeric training-day count → explicit weekdays
          const weekdays = Array.isArray(sp.weekdays) && sp.weekdays.length === 7
            ? sp.weekdays
            : (sp.trainingDaysPerWeek ? weekPattern(sp.trainingDaysPerWeek) : st.periodization.weekdays)
          // Sets ('hypertrophy') is the default headline now; only the retired 'both'
          // overlay (or a missing value) falls back to the default — an explicit
          // 'load'/'exposures'/'hypertrophy' choice persists.
          const volumeModel = !sp.volumeModel || sp.volumeModel === 'both'
            ? DEFAULT_PERIODIZATION.volumeModel : sp.volumeModel
          return {
            profile: { ...st.profile, ...(saved.profile || {}) },
            planWeights: { ...st.planWeights, ...(saved.planWeights || {}) },
            planEnergyWeights: { ...st.planEnergyWeights, ...(saved.planEnergyWeights || {}) },
            sessionHours: saved.sessionHours != null ? saved.sessionHours : st.sessionHours,
            ciTime: Math.round((saved.sessionHours != null ? saved.sessionHours : st.sessionHours) * 60),
            changeoverMin: saved.changeoverMin != null ? saved.changeoverMin : st.changeoverMin,
            exerciseSoftCap: saved.exerciseSoftCap != null ? saved.exerciseSoftCap : st.exerciseSoftCap,
            periodization: { ...st.periodization, ...sp, weekdays, volumeModel },
            onboarded: !!saved.onboarded,
            hydrated: true,
          }
        })
        return
      }
    } catch (e) {
      // ignore corrupt/unavailable storage — fall through to a clean state
    }
    this.setState({ hydrated: true })
  }

  componentWillUnmount() {
    clearInterval(this._t)
    TimerAlert.cancel()
    if (this._appStateSub) { this._appStateSub.remove(); this._appStateSub = null }
  }

  // Foreground/background transitions for the rest timer. While backgrounded the JS
  // setInterval is frozen, so the visible countdown can't advance and `fire()` can't run;
  // the OS notification armed in markDone covers the rest-end cue instead. On return we
  // resync from the wall clock: if rest already elapsed, clear it silently (the notification
  // already alerted — don't double-fire the sound); otherwise correct the display and resume.
  handleAppState = (next) => {
    if (next === 'active') {
      if (!this.state.restActive) return
      const left = Math.ceil((this.state.restEndsAt - Date.now()) / 1000)
      if (left <= 0) {
        clearInterval(this._t)
        TimerAlert.cancel()
        this.setState({ restActive: false, restLeft: 0 })
      } else {
        this.setState({ restLeft: left })
        this.startTimer()
      }
    } else if (next === 'background') {
      clearInterval(this._t)
    }
  }

  // ─── Local database (exercises + history) ───
  async loadDb() {
    try {
      await DB.getDb() // opens + creates schema + seeds on first run
      const sessions = await DB.getSessions()
      this.setState({ sessions: sessions || [] })
      const library = await DB.getExerciseLibrary()
      if (library && library.length) this.setState({ library })
      const calibrations = await DB.getCalibrations()
      if (calibrations) this.setState({ calibrations })
      const recency = await DB.getRecency()
      if (recency) this.setState({ recency })
      const setHistory = await DB.getMuscleLoadHistory(Date.now() - 30 * 86400000)
      if (setHistory) this.setState({ setHistory })
      const programConfig = await DB.getProgramConfig()
      if (programConfig) this.setState({ programConfig })
      // restore an in-flight session (started but not finished) so it survives an
      // app restart and can be resumed from Train
      const active = await DB.getActiveSession()
      if (active && active.session && active.session.active) {
        this.setState({ session: active.session, sessionStarted: !!active.sessionStarted })
      }
    } catch (e) {
      // keep the static defaults if the DB is unavailable
    }
  }

  // Persist the in-flight session (only while one is active) so navigating away or
  // restarting the app doesn't lose it. Called after every set mutation + on start.
  saveActive() {
    const ss = this.state.session
    if (ss && ss.active) DB.saveActiveSession({ session: ss, sessionStarted: this.state.sessionStarted }).catch(() => {})
  }

  refreshLibrary() {
    return DB.getExerciseLibrary().then((library) => { if (library) this.setState({ library }) }).catch(() => {})
  }

  refreshCalibrations() {
    return DB.getCalibrations().then((calibrations) => { if (calibrations) this.setState({ calibrations }) }).catch(() => {})
  }

  refreshRecency() {
    return DB.getRecency().then((recency) => { if (recency) this.setState({ recency }) }).catch(() => {})
  }
  refreshSetHistory() {
    return DB.getMuscleLoadHistory(Date.now() - 30 * 86400000).then((h) => { if (h) this.setState({ setHistory: h }) }).catch(() => {})
  }

  // { exName: daysSinceLastPerformed } from the stored last-performed timestamps.
  // Date.now() stays here (the view layer), never inside the pure micro engine —
  // it receives precomputed days so the same brief is deterministic.
  recencyDays(recency) {
    const now = Date.now()
    const out = {}
    Object.keys(recency || {}).forEach((name) => { out[name] = (now - recency[name]) / 86400000 })
    return out
  }

  // ─── Onboarding ───
  completeOnboarding({ bridgeEnabled, bridgeWeeks, weekdays, ...profile }) {
    const merged = { ...this.state.profile, ...profile }
    const wd = Array.isArray(weekdays) && weekdays.length === 7 && weekdays.some(Boolean) ? [...weekdays] : this.state.periodization.weekdays
    const periodization = {
      ...this.state.periodization,
      bridgeEnabled: !!bridgeEnabled,
      bridgeWeeks: Math.max(1, Math.min(12, Math.round(bridgeWeeks != null ? bridgeWeeks : this.state.periodization.bridgeWeeks))),
      weekdays: [...wd],
    }
    this.setState({ profile: merged, periodization, onboarded: true, tab: 'home', screen: 'main' })
    this.persist({ onboarded: true, profile: merged, planWeights: this.state.planWeights, planEnergyWeights: this.state.planEnergyWeights, sessionHours: this.state.sessionHours, changeoverMin: this.state.changeoverMin, exerciseSoftCap: this.state.exerciseSoftCap, periodization })
  }

  persist(data) {
    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(data)).catch(() => {})
  }

  // ─── Reset all data (Profile) — confirm-gated full wipe ───
  requestReset() { this.setState({ confirmReset: true }) }
  cancelReset() { this.setState({ confirmReset: false }) }
  // Clear the persisted profile/plan blob + every DB table, then drop in-memory
  // state back to a clean first-run and route to onboarding (mirrors deleting the
  // local DB). loadDb() re-reads the freshly re-seeded demo data.
  async performReset() {
    this.setState({ confirmReset: false })
    try { await AsyncStorage.removeItem(STORAGE_KEY) } catch (e) { /* ignore */ }
    try { await DB.resetAllData() } catch (e) { /* ignore */ }
    this.setState({
      onboarded: false,
      profile: { name: '', weight: '', plan: 'powerlift' },
      planWeights: { ...POWERLIFT_TARGETS },
      planEnergyWeights: { anaerobic: 4, aerobic: 3, neat: 2 },
      sessionHours: 2, ciTime: 120, ciSleep: 8, ciMood: 2, ciRecovery: 2,
      changeoverMin: 5, exerciseSoftCap: 6,
      periodization: { ...DEFAULT_PERIODIZATION, weekdays: [...DEFAULT_WEEKDAYS] },
      calibrations: {}, recency: {}, setHistory: [],
      session: buildSession(false), sessionStarted: false,
      restActive: false, restLeft: 0, restTotal: 0,
      tab: 'home', screen: 'main',
    }, () => this.loadDb())
  }

  // Persist the full state blob (profile + plan weights + session knobs + periodization config).
  persistAll() {
    const { onboarded, profile, planWeights, planEnergyWeights, sessionHours, changeoverMin, exerciseSoftCap, periodization } = this.state
    this.persist({ onboarded, profile, planWeights, planEnergyWeights, sessionHours, changeoverMin, exerciseSoftCap, periodization })
  }

  // ─── Plan macro weights (Profile → Plan) ───
  // Live update during a slider drag (drives the preview); persistence is
  // deferred to commitPlanWeights() on slide-complete to avoid write spam.
  setPlanWeight(slug, value) {
    this.setState((st) => ({ planWeights: { ...st.planWeights, [slug]: value } }))
  }

  commitPlanWeights() { this.persistAll() }

  resetPlanWeights() {
    this.setState({ planWeights: { ...POWERLIFT_TARGETS } }, () => this.persistAll())
  }

  // ─── Energy-system weights (Profile → Plan) — how spare session time is split
  // across Anaerobic / Aerobic / NEAT conditioning. 0 = that system is off. ───
  setEnergyWeight(slug, value) {
    this.setState((st) => ({ planEnergyWeights: { ...st.planEnergyWeights, [slug]: value } }))
  }
  commitEnergyWeights() { this.persistAll() }

  // ─── Config ───
  // progCfg = the PERIODIZATION inputs (weekdays + recoverability + bridge toggle/weeks).
  // formulaCfg = the DB-tuned base formula (landmarks/phases/k_f). resolvedFormula folds
  // the periodization onto the base (recovery_capacity from the slider, bridge weeks/toggle).
  progCfg() { return { ...DEFAULT_PERIODIZATION, ...this.state.periodization } }
  formulaCfg() { return this.state.programConfig || DEFAULT_FORMULA }
  resolvedFormula() { return formulaFromConfig(this.formulaCfg(), this.progCfg()) }

  // ─── Plan-debug: live-edit a formula constant (state for the graph, DB to persist) ───
  changeProgramParam(key, value) {
    this.setState((st) => {
      const cfg = st.programConfig ? JSON.parse(JSON.stringify(st.programConfig)) : cloneFormula()
      setParam(cfg, key, value)
      return { programConfig: cfg }
    })
    DB.setProgramConfigValue(key, value).catch(() => {})
  }

  resetProgramConfig() {
    DB.resetProgramConfig().then((cfg) => this.setState({ programConfig: cfg })).catch(() => {})
  }

  // Step one constant by ±step (reads current state so rapid taps don't go stale).
  stepProgramParam(p, dir) {
    const cur = getParam(this.formulaCfg(), p.key)
    let v = (cur != null ? cur : p.def) + dir * p.step
    v = Math.max(p.min, Math.min(p.max, v))
    v = p.int ? Math.round(v) : Math.round(v * 1000) / 1000
    this.changeProgramParam(p.key, v)
  }

  goPlanDebug() { this.setState({ screen: 'plandebug' }) }

  setBridgeEnabled(v) {
    this.setState((st) => ({ periodization: { ...st.periodization, bridgeEnabled: !!v } }), () => this.persistAll())
  }

  setBridgeWeeks(delta) {
    this.setState((st) => ({
      periodization: { ...st.periodization, bridgeWeeks: Math.max(1, Math.min(12, st.periodization.bridgeWeeks + delta)) },
    }), () => this.persistAll())
  }

  // Toggle a weekday on/off (Mon=0 … Sun=6). Keep at least 1 training day.
  toggleWeekday(i) {
    this.setState((st) => {
      const weekdays = st.periodization.weekdays.slice()
      const next = weekdays[i] ? 0 : 1
      if (!next && trainingCount(weekdays) <= 1) return null // don't allow zero
      weekdays[i] = next
      return { periodization: { ...st.periodization, weekdays } }
    }, () => this.persistAll())
  }

  setVolumeModel(m) {
    this.setState((st) => ({ periodization: { ...st.periodization, volumeModel: m } }), () => this.persistAll())
  }

  // athlete recovery headroom (0..1) — drives emergent accumulation length.
  setRecoverability(v) {
    this.setState((st) => ({ periodization: { ...st.periodization, recoverability: Math.max(0, Math.min(1, v)) } }))
  }
  commitRecoverability() { this.persistAll() }

  resetPeriodization() {
    this.setState({ periodization: { ...DEFAULT_PERIODIZATION, weekdays: [...DEFAULT_WEEKDAYS] } }, () => this.persistAll())
  }

  // ─── Exercise overrides (Profile → Exercises) ───
  setExSearch(q) { this.setState({ exSearch: q }) }
  // ret = screen to return to (e.g. 'session' when opened via the info pill on a
  // session card, 'exercises' when opened from the exercise list).
  goExerciseEdit(name, ret = 'exercises') { this.setState({ screen: 'exerciseedit', exEdit: name, exEditReturn: ret }) }
  exEditBack() { this.setState((st) => ({ screen: st.exEditReturn || 'exercises' })) }

  // Optimistically patch the in-memory record so the editor updates instantly,
  // then persist to the DB (the local merge mirrors what the DB will return).
  patchLocalExercise(name, patch) {
    this.setState((st) => ({
      library: st.library.map((e) => {
        if (e.name !== name) return e
        return {
          ...e,
          preference: patch.preference != null ? patch.preference : e.preference,
          general_intensity: patch.general_intensity != null ? patch.general_intensity : e.general_intensity,
          commonality: patch.commonality != null ? patch.commonality : e.commonality,
          muscles: patch.muscles ? { ...e.muscles, ...patch.muscles } : e.muscles,
          phase: patch.phase ? { ...e.phase, ...patch.phase } : e.phase,
          family: patch.family != null ? patch.family : e.family,
          edited: true,
        }
      }),
    }))
  }

  setExPreference(name, value) {
    this.patchLocalExercise(name, { preference: value })
    DB.setExercisePreference(name, value).catch(() => {})
  }

  setExScore(name, patch) {
    this.patchLocalExercise(name, patch)
    DB.setExerciseOverride(name, patch).catch(() => {})
  }

  resetExercise(name) {
    DB.resetExerciseOverride(name).then(() => this.refreshLibrary()).catch(() => {})
  }

  // ─── Immutable set mutation helper ───
  mutSets(ei, fn) {
    this.setState((st) => {
      const session = { ...st.session }
      session.exercises = session.exercises.map((ex, i) => {
        if (i !== ei) return ex
        const nex = { ...ex }
        nex.sets = fn(ex.sets.map((s) => ({ ...s })), nex)
        return nex
      })
      return { session }
    }, () => this.saveActive())   // persist the in-flight session after every set change
  }

  // ─── Navigation ───
  // Tab/back navigation no longer kills the rest timer — it floats above the navbar
  // and keeps ticking while you move around the app (and the session persists).
  setTab(t) { this.setState({ tab: t, screen: 'main' }) }
  back() { this.setState({ screen: 'main' }) }
  goTrain() { this.setState({ tab: 'train', screen: 'main' }) }
  // Plan-level default session length (hrs). Updating it also seeds the per-session
  // time picker (ciTime) so the home preview + check-in reflect the new default.
  setSessionHours(delta) {
    this.setState((st) => {
      const sessionHours = Math.max(0.5, Math.min(4, Math.round((st.sessionHours + delta) * 2) / 2))
      return { sessionHours, ciTime: Math.round(sessionHours * 60) }
    }, () => this.persistAll())
  }

  // Per-movement changeover (teardown/setup) minutes for barbell/machine lifts.
  setChangeoverMin(delta) {
    this.setState((st) => ({ changeoverMin: Math.max(0, Math.min(15, Math.round((st.changeoverMin + delta) * 2) / 2)) }), () => this.persistAll())
  }
  // Movements allowed before the anti-sprawl count counter-weight starts.
  setExerciseSoftCap(delta) {
    this.setState((st) => ({ exerciseSoftCap: Math.max(2, Math.min(14, st.exerciseSoftCap + delta)) }), () => this.persistAll())
  }

  // Entering the pre-session check-in: seed the time picker with the plan default,
  // so each session starts from "expected hours" and the user adjusts for today.
  goCheckin() { this.setState((st) => ({ screen: 'checkin', ciTime: Math.round(st.sessionHours * 60) })) }
  goMuscles() { this.setState({ screen: 'muscles' }) }
  goWarmup() { this.setState({ screen: 'warmup' }) }
  goPlan() { this.setState({ screen: 'plan' }) }
  goExercises() { this.setState({ screen: 'exercises' }) }
  totalDays() { return formulaTotalDays(this.resolvedFormula()) }
  curDay() { return Math.max(1, Math.min(this.totalDays(), this.props.currentDay != null ? this.props.currentDay : 1)) }

  // Generate today's session from the macro→micro loop (falls back to the
  // static catalogue until the library is loaded).
  buildTodaySession(st) {
    if (!st.library || !st.library.length) return buildSession(true)
    const readiness = checkinToReadiness(st)
    const recency = this.recencyDays(st.recency)
    const micro = { changeoverMin: st.changeoverMin, exerciseSoftCap: st.exerciseSoftCap }
    const gen = generateDaily(st.library, { day: this.curDay(), formula: this.resolvedFormula(), weekdays: this.progCfg().weekdays, planWeights: st.planWeights, readiness, recency, micro, energyWeights: st.planEnergyWeights })
    const session = buildSessionFromPlan(gen.plan, st.library, gen.macro.regime, undefined, {
      calibrations: st.calibrations || {}, macro: gen.macro, readinessFactor: gen.readinessFactor,
    })
    if (!session.exercises.length) return buildSession(true)
    // carry the micro engine's session-fit read-out for the banner (coverage/slack/deficits)
    // plus the day's split + chosen anchor (the coverage layer's skeleton).
    session.fit = { used: gen.plan.used_min, slack: gen.plan.slack_min, deficits: gen.plan.deficits, split: gen.plan.split }
    // carry the expected fatigue/exhaustion this planned session imposes, for the
    // readiness card's per-group + per-energy-system load bars.
    session.groupLoad = gen.groupLoad
    session.energyLoad = gen.energyLoad
    return session
  }

  // End of the check-in flow ("Start lifting"): build today's session if one isn't
  // already in-flight, then persist it so it can be resumed.
  goSession() {
    this.setState((st) => ({
      screen: 'session', sessionStarted: false,
      session: st.session.active ? st.session : this.buildTodaySession(st),
    }), () => this.saveActive())
  }
  // Re-enter the in-flight session (from Train) without rebuilding it.
  resumeSession() { this.setState({ screen: 'session' }) }
  // "Start a new session" while one is in-flight → confirm (it discards logged work).
  requestNewSession() {
    if (this.state.session && this.state.session.active) this.setState({ confirmNewSession: true })
    else this.goCheckin()
  }
  startFreshSession() {
    clearInterval(this._t); TimerAlert.cancel()
    DB.clearActiveSession().catch(() => {})
    this.setState({ confirmNewSession: false, session: buildSession(false), sessionStarted: false, restActive: false, restLeft: 0 }, () => this.goCheckin())
  }
  backToSession() { this.setState({ screen: 'session' }) }
  backToTrain() { this.setState({ screen: 'main', tab: 'train' }) }
  goSummary() { clearInterval(this._t); TimerAlert.cancel(); this.setState({ screen: 'summary', restActive: false, restLeft: 0 }) }
  finishSession() {
    clearInterval(this._t); TimerAlert.cancel()
    const { summary, loggedSets } = this.buildSessionSummary()
    if (loggedSets.length) {
      DB.logCompletedSession(summary, loggedSets)
        .then(() => DB.getSessions())
        .then((sessions) => this.setState({ sessions: sessions || [] }))
        .then(() => this.refreshRecency())   // performed lifts are now "fresh" → next session rotates away
        .then(() => this.refreshSetHistory()) // today's sets now feed the exhaustion trend
        .catch(() => {})
    }
    DB.clearActiveSession().catch(() => {})   // session finished → no longer in-flight
    this.setState({ screen: 'main', tab: 'home', sessionStarted: false, restActive: false, restLeft: 0, session: buildSession(false) })
  }

  // Build a sessions-row + set_logs payload from the completed sets.
  buildSessionSummary() {
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
    const loggedSets = []
    let volume = 0, rpeSum = 0, top = null
    let rpeCount = 0
    this.state.session.exercises.forEach((ex) => {
      ex.sets.forEach((st) => {
        if (!st.done) return
        // conditioning sets (cardio/duration) have no weight×reps — log them at 0 so
        // recency still records them, but keep them out of the volume/top-set/RPE math.
        const reps = st.reps || 0
        const weight = st.weight || 0
        loggedSets.push({ exerciseName: ex.name, weight, reps, rpe: st.rpe || 0 })
        volume += weight * reps
        if (st.rpe != null && reps > 0) { rpeSum += st.rpe; rpeCount++ }
        if (reps > 0 && (!top || weight > top.weight)) top = { weight, reps }
      })
    })
    const cd = this.curDay()
    const cr = Math.max(10, Math.min(30, this.props.currentReadiness != null ? Number(this.props.currentReadiness) : 24.86))
    const ph = formulaPhaseForDay(this.resolvedFormula(), cd, { planWeights: this.state.planWeights, weekdays: this.progCfg().weekdays })
    const now = Date.now()
    const d = new Date(now)
    const n = loggedSets.length
    const summary = {
      day: cd, date: `${d.getDate()} ${months[d.getMonth()]}`, phase: ph.name, color: ph.color,
      volume: Math.round(volume), dur: Math.round((n * 195 + 600) / 60), readiness: Math.round(cr),
      sets: n,
      topSet: top ? (top.weight ? `${top.weight} kg × ${top.reps}` : `BW × ${top.reps}`) : '—',
      avgRpe: rpeCount ? Math.round((rpeSum / rpeCount) * 10) / 10 : 0,
      performed_at: now,
    }
    return { summary, loggedSets }
  }

  // ─── Check-in form ───
  setTime(v) { this.setState({ ciTime: Math.round(v) }) }
  setSleep(v) { this.setState({ ciSleep: Math.round(v) }) }
  setMood(i) { this.setState({ ciMood: i }) }
  setRecovery(i) { this.setState({ ciRecovery: i }) }
  setNotes(text) { this.ciNotes = text }
  setMuscle(g, i) { this.setState((st) => { const m = st.muscles.slice(); m[g] = i; return { muscles: m } }) }

  // ─── Warm-up (whole-body) ───
  toggleWarm(i) { this.setState((st) => ({ warmDone: { ...st.warmDone, [i]: !st.warmDone[i] } })) }

  // ─── Per-exercise warm-up calculator ───
  openExWarmup(i) { const ex = this.state.session.exercises[i] || EXS[i] || EXS[0]; this.setState({ screen: 'exwarmup', exIdx: i, wuTarget: ex.top || ex.startW || 60, wuBar: 20, wuDone: {} }) }
  toggleWuSet(i) { this.setState((st) => ({ wuDone: { ...st.wuDone, [i]: !st.wuDone[i] } })) }
  setWuTarget(text) { this.setState({ wuTarget: parseInt(text, 10) || 0 }) }
  setWuBar(text) { this.setState({ wuBar: parseInt(text, 10) || 0 }) }

  // ─── Live session ───
  setLift(l) { this.setState({ lift: l }) }
  toggleSession(i) { this.setState((st) => ({ openSession: st.openSession === i ? null : i })) }
  addSet(ei) {
    this.mutSets(ei, (sets, ex) => {
      // clone the last set's SHAPE so duration/cardio sets stay duration/cardio
      const last = sets[sets.length - 1] || { weight: ex.startW, reps: ex.startR, rpe: 8 }
      sets.push({ ...last, done: false, open: false })
      return sets
    })
  }
  requestRemove(ei, si) { this.setState({ confirmDel: { ei, si } }) }
  cancelRemove() { this.setState({ confirmDel: null }) }
  confirmRemove() {
    const cd = this.state.confirmDel
    if (!cd) { this.setState({ confirmDel: null }); return }
    this.mutSets(cd.ei, (sets) => { sets.splice(cd.si, 1); return sets })
    this.setState({ confirmDel: null })
  }
  togglePerf(ei, si) { this.mutSets(ei, (sets) => { sets[si].open = !sets[si].open; return sets }) }
  adjSet(ei, si, field, delta, min, max) {
    const step = Math.abs(delta)
    this.mutSets(ei, (sets) => { let v = Math.round((sets[si][field] + delta) / step) * step; sets[si][field] = Math.max(min, Math.min(max, v)); return sets })
  }
  restFor(ei, si) {
    const ex = this.state.session.exercises[ei] || {}
    const base = ex.rest || 120
    const st = (ex.sets && ex.sets[si]) || {}
    const rpe = st.rpe || 8
    const extra = Math.max(0, Math.round(rpe - 7)) * 30
    return base + extra
  }
  markDone(ei, si) {
    const rest = this.restFor(ei, si)
    this.mutSets(ei, (sets) => { sets[si].done = true; sets[si].open = false; return sets })
    this.setState({ restActive: true, restLeft: rest, restTotal: rest, restEndsAt: Date.now() + rest * 1000 })
    this.startTimer()
    TimerAlert.arm(rest)   // schedule the rest-done notification (alerts even if backgrounded)
  }
  // Wall-clock based: each tick derives the remaining seconds from the absolute end time
  // (restEndsAt) rather than decrementing a counter. So when the app is backgrounded — which
  // freezes setInterval — no time is lost: the next tick after we return shows the true
  // remaining time (and handleAppState resyncs immediately on foreground).
  startTimer() {
    clearInterval(this._t)
    this._t = setInterval(() => {
      let done = false
      this.setState((st) => {
        if (!st.restActive) return null
        const l = Math.ceil((st.restEndsAt - Date.now()) / 1000)
        if (l <= 0) { clearInterval(this._t); done = true; return { restLeft: 0, restActive: false } }
        return { restLeft: l }
      }, () => { if (done) TimerAlert.fire() })   // hit 0 in the foreground → sound + haptic (+ drop the notif)
    }, 1000)
  }
  skipRest() { clearInterval(this._t); TimerAlert.cancel(); this.setState({ restActive: false, restLeft: 0 }) }
  // +30s: extend the visible rest AND (for a session rest, not calibration) re-arm the
  // notification for the new end time.
  addRest() { this.setState((st) => ({ restLeft: st.restLeft + 30, restTotal: st.restTotal + 30, restEndsAt: (st.restEndsAt || Date.now()) + 30000 }), () => { if (!this.state.calibActive) TimerAlert.arm(this.state.restLeft) }) }

  // ─── RPE calibration ───
  libRec(name) { return (this.state.library || []).find((e) => e.name === name) || null }
  priorE1rm(name) { const cal = (this.state.calibrations || {})[name]; return cal && cal.e1rm > 0 ? cal.e1rm : 0 }
  restForCalib(rpe) { return CAL_CFG.restBase + Math.max(0, Math.round(rpe - 7)) * 30 }
  // ret = { mode: 'session', ei } (resume the session) | { mode: 'list' } (back to editor)
  openCalibration(name, ret) {
    const rec = this.libRec(name)
    const reps0 = defaultCalibrationReps(rec) || 5
    const w0 = calibStep([], rec, this.priorE1rm(name)).suggestedLoad
    clearInterval(this._t)
    this.setState({
      screen: 'rpecalib', calibActive: true, calibExName: name, calibSets: [],
      calibReps: reps0, calibRpe: 8, calibWeight: w0, calibReturn: ret || { mode: 'list' },
      calibConfirmOpen: false, restActive: false, restLeft: 0,
    })
  }
  incCalibReps() { this.setState((st) => ({ calibReps: Math.min(30, st.calibReps + 1) })) }
  decCalibReps() { this.setState((st) => ({ calibReps: Math.max(1, st.calibReps - 1) })) }
  setCalibRpe(d) { this.setState((st) => ({ calibRpe: Math.max(5, Math.min(10, Math.round((st.calibRpe + d) * 2) / 2)) })) }
  // the weight is the suggestion by default, but the user can override it (e.g. drop harder
  // after repeated RPE 10s — a manual override the gentle auto-downtrend can't match)
  setCalibWeight(d) { this.setState((st) => ({ calibWeight: Math.max(0, Math.round((st.calibWeight + d) / CAL_CFG.plateStep) * CAL_CFG.plateStep) })) }
  logCalibSet() {
    const st = this.state
    if (st.restActive) return
    const w = st.calibWeight // the actual weight lifted (suggestion or the user's override)
    const sets = [...st.calibSets, { w, reps: st.calibReps, rpe: st.calibRpe, e1rm: Math.round(estimate1RM(w, st.calibReps, st.calibRpe) * 10) / 10 }]
    const rest = this.restForCalib(st.calibRpe)
    // pre-fill the next weight with the fresh suggestion (still overridable)
    const nextW = calibStep(sets, this.libRec(st.calibExName), this.priorE1rm(st.calibExName)).suggestedLoad
    this.setState({ calibSets: sets, calibWeight: nextW, restActive: true, restLeft: rest, restTotal: rest, restEndsAt: Date.now() + rest * 1000 })
    this.startTimer()
  }
  continueCalib() {
    const st = this.state
    if (!st.calibSets.length) { this.setState({ calibConfirmOpen: true }); return }
    if (calibrationConfidence(st.calibSets) < CAL_CFG.confidenceThreshold) { this.setState({ calibConfirmOpen: true }); return }
    this.commitCalibration()
  }
  cancelCalibConfirm() { this.setState({ calibConfirmOpen: false }) }
  confirmCalibContinue() { this.setState({ calibConfirmOpen: false }); this.commitCalibration() }
  commitCalibration() {
    const st = this.state
    const ret = st.calibReturn || { mode: 'list' }
    const step = calibStep(st.calibSets, this.libRec(st.calibExName), this.priorE1rm(st.calibExName))
    const row = step.e1rm > 0 && st.calibSets.length
      ? {
          name: st.calibExName, e1rm: step.e1rm,
          rpe9_weight: Math.round(loadForRPE(step.e1rm, step.targetReps, 9) / CAL_CFG.plateStep) * CAL_CFG.plateStep,
          rpe9_reps: step.targetReps, confidence: Math.round(calibrationConfidence(st.calibSets) * 100) / 100,
          calibrated_at: Date.now(),
        }
      : null
    if (row) DB.setExerciseCalibration(row.name, row).catch(() => {})
    clearInterval(this._t)
    this.setState((prev) => {
      const calibrations = row ? { ...prev.calibrations, [row.name]: row } : prev.calibrations
      const base = { calibrations, calibActive: false, calibConfirmOpen: false, restActive: false, restLeft: 0 }
      if (ret.mode === 'session') {
        // re-price ONLY this exercise in place (preserving any completed sets on others),
        // so calibrating mid-session never wipes logged work.
        const session = row && ret.ei != null ? this.applyCalibratedWeight(prev.session, ret.ei, row.e1rm) : prev.session
        return { ...base, screen: 'session', session }
      }
      return { ...base, screen: 'exerciseedit', exEdit: row ? row.name : prev.calibExName }
    })
  }
  // Recompute one session exercise's working weight from a fresh calibration (e1RM × today's
  // %1RM × readiness, plate-rounded), updating only its not-yet-done sets.
  applyCalibratedWeight(session, ei, e1rm) {
    if (!session || !session.exercises[ei]) return session
    // use the formula's DERIVED intensity (same source the session was built from) so a
    // mid-session recalibration stays coherent with the prescribed weights.
    const macro = formulaHandoff(this.resolvedFormula(), this.curDay(), { planWeights: this.state.planWeights, weekdays: this.progCfg().weekdays })
    const rf = readinessFactor(checkinToReadiness(this.state))
    const w = Math.round((e1rm * (macro.intensity != null ? macro.intensity : 1) * rf) / 2.5) * 2.5
    const exercises = session.exercises.map((ex, i) => (
      i !== ei ? ex : {
        ...ex, startW: w, top: w || ex.top,
        sets: ex.sets.map((set) => (set.done ? set : { ...set, weight: w })),
      }
    ))
    return { ...session, exercises }
  }
  cancelCalibration() {
    clearInterval(this._t)
    const ret = this.state.calibReturn
    const target = ret && ret.mode === 'session' ? 'session' : 'main'
    this.setState({ screen: target, calibActive: false, calibConfirmOpen: false, restActive: false, restLeft: 0 })
  }

  // ─── Summary ───
  toggleComplete() { this.setState((st) => ({ sessComplete: !st.sessComplete })) }
  setDiff(v) { this.setState({ sessDiff: Math.round(v) }) }
  setSummaryNotes(text) { this.summaryNotes = text }

  // ─── Derived view-model (mirrors the design's renderVals) ───
  buildVM() {
    const s = this.state
    const prof = s.profile || {}
    const fullName = prof.name && prof.name.trim()
      ? prof.name.trim()
      : (this.props.athleteName != null ? this.props.athleteName + ' Kerr' : 'Alex Kerr')
    const name = fullName.split(/\s+/)[0]
    const bodyWeight = prof.weight ? `${prof.weight} kg` : '—'
    const planDef = PLANS.find((p) => p.id === prof.plan) || PLANS[0]
    const planName = planDef.name
    const progCfg = this.progCfg()
    const program = buildFormulaProgram(this.resolvedFormula(), { planWeights: s.planWeights, weekdays: progCfg.weekdays })
    const totalDays = program.totalDays
    const cd = Math.max(1, Math.min(totalDays, this.props.currentDay != null ? this.props.currentDay : 1))
    const cr = Math.max(10, Math.min(30, this.props.currentReadiness != null ? Number(this.props.currentReadiness) : 24.86))
    const initials = name.trim().slice(0, 2).toUpperCase() || 'AK'

    const phases = program.phases.map((p) => {
      const pct = cd >= p.d1 ? 1 : cd <= p.d0 ? 0 : (cd - p.d0) / (p.d1 - p.d0)
      return { name: p.name, short: p.short, days: p.d1 - p.d0, start: p.d0, end: p.d1, color: p.color, pct, now: cd > p.d0 && cd < p.d1 }
    })
    const nowPhase = phases.find((p) => p.now) || phases[phases.length - 1]
    const overallPct = Math.round((cd / totalDays) * 100)
    const rd = rdMeta(cr)

    const phaseList = phases.map((p) => {
      const status = p.pct >= 1 ? 'Done' : p.now ? 'In progress' : 'Upcoming'
      const statusColor = p.pct >= 1 ? c.brandMint : p.now ? c.brandCyan : c.fgMuted
      const w0 = Math.round(p.start / 7) + 1
      const w1 = Math.round(p.end / 7)
      return { name: p.name, dot: p.color, pctStr: Math.round(p.pct * 100) + '%', status, statusColor, weeksLabel: `Wk ${w0}–${w1} · ${Math.round(p.days / 7)} wks`, borderActive: p.now }
    })

    const dnames = ['M', 'T', 'W', 'T', 'F', 'S', 'S']
    const todayIdx = 2
    const weekDots = dnames.map((d, i) => ({
      label: d, mark: i < todayIdx ? '✓' : '',
      bg: i < todayIdx ? c.brandMint : i === todayIdx ? 'rgba(122,208,238,0.12)' : 'rgba(255,255,255,0.05)',
      fg: i < todayIdx ? '#04101f' : c.brandCyan,
      ringActive: i === todayIdx,
    }))

    // Live session exercises
    const COND_LABELS = { anaerobic: 'Anaerobic', aerobic: 'Aerobic', neat: 'NEAT' }
    const sessionExercises = s.session.exercises.map((ex, ei) => {
      const setType = ex.setType || 'rep'
      const mode = setType === 'cardio' ? 'cardio' : (setType === 'carry' || setType === 'hold') ? 'duration' : 'reps'
      const kind = ex.kind || 'resistance'
      const setCount = ex.sets.length
      const setRows = []
      for (let si = 0; si < setCount; si++) {
        const d = ex.sets[si]
        const open = !!d.open
        const isDone = !!d.done
        const row = {
          num: si + 1, open, isDone, notDone: !isDone, mode,
          label: (mode === 'cardio' ? 'Block' : 'Set ' + (si + 1)) + (si >= ex.baseSets ? ' · added' : ''),
          perfLabel: open ? 'Hide' : 'Log',
          perfBg: open ? 'rgba(122,208,238,0.14)' : 'rgba(255,255,255,0.05)',
          perfColor: open ? c.brandCyan : c.fgSecondary,
          chipBg: isDone ? c.brandMint : 'rgba(255,255,255,0.06)',
          chipColor: isDone ? '#04101f' : c.fgSecondary,
          restStr: (() => { const t = this.restFor(ei, si), m = Math.floor(t / 60), ss = t % 60; return m + ':' + (ss < 10 ? '0' : '') + ss })(),
          toggle: () => this.togglePerf(ei, si),
          markDone: () => this.markDone(ei, si),
          removeWhenOpen: open && setCount > 1, requestRemove: () => this.requestRemove(ei, si),
        }
        if (mode === 'cardio') {
          const dm = d.durationMin || ex.durationMin || 10
          Object.assign(row, {
            target: dm + ' min target', durMinStr: dm + ' min',
            incM: () => this.adjSet(ei, si, 'durationMin', 1, 1, 120),
            decM: () => this.adjSet(ei, si, 'durationMin', -1, 1, 120),
          })
        } else if (mode === 'duration') {
          const ds = d.durationSec || ex.durationSec || 40
          Object.assign(row, {
            target: (ex.startW ? ex.startW + ' kg' : 'BW') + ' × ' + ds + 's',
            weightStr: d.weight ? d.weight + ' kg' : 'BW', durationStr: ds + 's', rpeStr: (d.rpe != null ? d.rpe : 8).toFixed(1),
            plateChips: plateChips(d.weight, 20), hasPlates: d.weight > 20, noPlates: d.weight <= 20,
            incW: () => this.adjSet(ei, si, 'weight', 2.5, 0, 500), decW: () => this.adjSet(ei, si, 'weight', -2.5, 0, 500),
            incT: () => this.adjSet(ei, si, 'durationSec', 5, 5, 600), decT: () => this.adjSet(ei, si, 'durationSec', -5, 5, 600),
            incP: () => this.adjSet(ei, si, 'rpe', 0.5, 5, 10), decP: () => this.adjSet(ei, si, 'rpe', -0.5, 5, 10),
          })
        } else {
          Object.assign(row, {
            target: (ex.startW ? ex.startW + ' kg' : 'BW') + ' × ' + ex.startR,
            weightStr: d.weight ? d.weight + ' kg' : 'BW', repsStr: '' + d.reps, rpeStr: d.rpe.toFixed(1),
            plateChips: plateChips(d.weight, 20), hasPlates: d.weight > 20, noPlates: d.weight <= 20,
            incW: () => this.adjSet(ei, si, 'weight', 2.5, 0, 500), decW: () => this.adjSet(ei, si, 'weight', -2.5, 0, 500),
            incR: () => this.adjSet(ei, si, 'reps', 1, 0, 50), decR: () => this.adjSet(ei, si, 'reps', -1, 0, 50),
            incP: () => this.adjSet(ei, si, 'rpe', 0.5, 5, 10), decP: () => this.adjSet(ei, si, 'rpe', -0.5, 5, 10),
          })
        }
        setRows.push(row)
      }
      const conditioning = kind === 'conditioning'
      return {
        name: ex.name, isAnchor: !!ex.isAnchor, section: ex.section, sectionColor: SECTION_COLOR[ex.section] || (conditioning ? c.brandMint : c.brandCyan),
        kind, conditioning, setType, mode, energySystem: ex.energySystem, condLabel: COND_LABELS[ex.energySystem] || 'Conditioning',
        histPrefix: ex.last ? 'Last set · ' + ex.last.date : (conditioning ? COND_LABELS[ex.energySystem] || 'Conditioning' : 'New · engine pick'),
        lastLine: ex.last
          ? ex.last.reps + ' × ' + (ex.last.weight ? ex.last.weight + ' kg' : 'BW') + ' @ RPE ' + ex.last.rpe
          : mode === 'cardio'
            ? ex.total + ' to start'
            : mode === 'duration'
              ? (ex.durationSec || 40) + 's' + (ex.startW ? ' @ ' + ex.startW + ' kg' : '') + ' to start'
              : ex.startR + ' reps @ ' + (ex.startW ? ex.startW + ' kg' : 'BW') + ' to start',
        totalReps: mode === 'reps' ? ex.total + ' total reps' : ex.total, repsRange: ex.repsRange + (mode === 'reps' ? ' / set' : ''), rest: ex.rest + 's rest',
        showMeta: !conditioning, showWarmup: kind === 'resistance' && mode === 'reps',
        setRows, warmup: () => this.openExWarmup(ei), addSet: () => this.addSet(ei),
        // info pill → open the per-exercise editor, returning to the session on back
        hasInfo: !!this.libRec(ex.name), onInfo: () => this.goExerciseEdit(ex.name, 'session'),
        // uncalibrated weight-bearing RESISTANCE lift → prompt to calibrate RPE for real weights
        needsCalib: (() => { if (conditioning) return false; const r = this.libRec(ex.name); return !!r && defaultWeight(r) > 0 && !(s.calibrations || {})[ex.name] })(),
        onCalibrate: () => this.openCalibration(ex.name, { mode: 'session', ei }),
      }
    })
    const exercisePills = sessionExercises.map((x) => ({ name: x.name, color: x.sectionColor }))

    // Workout-readiness card: per group/system it tracks READINESS (incoming
    // freshness, from the check-in — same values the engine acts on) AND the
    // EXPECTED LOAD/exhaustion today's planned session imposes (from the engine,
    // stashed on the session). Readiness colour = fresh→tired; load colour = how
    // close to the recoverable limit (coral = maxed).
    const readyColor = (v) => (v >= 0.78 ? c.brandMint : v >= 0.6 ? c.brandCyan : v >= 0.4 ? c.brandAmber : c.brandCoral)
    const loadColor = (v, over) => (over ? c.brandCoral : v >= 0.85 ? c.brandAmber : v >= 0.5 ? c.brandCyan : c.fgMuted)
    const pcOf = (v) => Math.round(Math.max(0, Math.min(1, v)) * 100)
    const readyCell = (v) => ({ score: pcOf(v), pct: pcOf(v) + '%', color: readyColor(v) })
    const loadCell = (v, over) => ({ score: pcOf(v), pct: pcOf(v) + '%', color: loadColor(v, over), over })
    const rb = readinessBreakdown(s)
    const gLoad = (s.session && s.session.groupLoad) || null
    const eLoad = (s.session && s.session.energyLoad) || null
    const workoutReadiness = {
      muscles: WR_GROUP_LABELS.map((label, g) => ({
        label,
        ready: readyCell(rb.groups[g] ? rb.groups[g].score : 0.5),
        load: gLoad && gLoad[g] ? loadCell(gLoad[g].exhaustion, gLoad[g].max >= 0.999) : null,
      })),
      energy: [['anaerobic', 'Anaerobic'], ['aerobic', 'Aerobic'], ['neat', 'NEAT']].map(([k, label]) => ({
        label,
        ready: readyCell(rb.energy[k]),
        load: eLoad && eLoad[k] != null ? loadCell(eLoad[k], false) : null,
      })),
    }

    // Home muscle-exhaustion trend (replaces the readiness gauge): whole-body
    // fatigue %, built from logged history and decayed over the last ~2 weeks.
    const exhTrend = buildExhaustionTrend(s.library, s.setHistory, { nowTs: Date.now() })
    const exhCur = Math.round(exhTrend.current)
    const exhaustion = {
      hasData: exhTrend.samples > 0, // no logged training in the window → show an empty state
      current: exhCur, series: exhTrend.series, days: exhTrend.days,
      color: exhCur >= 75 ? c.brandCoral : exhCur >= 55 ? c.brandAmber : exhCur >= 35 ? c.brandCyan : c.brandMint,
      label: exhCur >= 75 ? 'Cooked' : exhCur >= 55 ? 'High' : exhCur >= 35 ? 'Moderate' : exhCur >= 18 ? 'Light' : 'Fresh',
    }

    // Session-fit read-out from the micro engine (coverage / slack / deficits).
    const fit = s.session && s.session.fit
    let sessionFit = null
    if (fit) {
      const pretty = (m) => m.replace(/_/g, ' ').replace(/\b\w/g, (ch) => ch.toUpperCase())
      const short = (fit.deficits || []).slice(0, 2).map((d) => pretty(d.muscle))
      const onTarget = short.length === 0
      const slackTxt = fit.slack >= 1 ? `${Math.round(fit.slack)} min spare` : `${Math.round(fit.used)} min full`
      sessionFit = {
        ok: onTarget,
        color: onTarget ? c.brandMint : c.brandAmber,
        split: fit.split ? splitLabel(fit.split) : null,
        label: (fit.split ? splitLabel(fit.split) + ' · ' : '') + (onTarget ? 'All targets met' : 'Short on ' + short.join(', ')) + ' · ' + slackTxt,
      }
    }

    // Insights — session history
    const fmtKg = (v) => v.toLocaleString('en-US') + ' kg'
    const fmtDur = (m) => (m >= 60 ? Math.floor(m / 60) + 'h ' + (m % 60 < 10 ? '0' : '') + (m % 60) + 'm' : m + 'm')
    const sessions = s.sessions || []
    const sessionCards = sessions.slice().reverse().map((ss, idx) => {
      const realIdx = sessions.length - 1 - idx
      const rm = rdMeta(ss.readiness)
      return {
        phase: ss.phase, phaseColor: ss.color, date: ss.date,
        volume: fmtKg(ss.volume), duration: fmtDur(ss.dur),
        readiness: ss.readiness, readinessColor: rm.color,
        sets: ss.sets + ' sets', topSet: ss.topSet, avgRpe: 'RPE ' + ss.avgRpe.toFixed(1), exercises: exercisesFor(ss),
        open: s.openSession === realIdx, chevron: s.openSession === realIdx ? 'chevronUp' : 'chevronDown',
        toggle: () => this.toggleSession(realIdx),
      }
    })
    const blockVolume = fmtKg(sessions.reduce((a, x) => a + x.volume, 0))

    // Per-exercise warm-up calculator
    const wex = s.session.exercises[s.exIdx] || EXS[s.exIdx] || EXS[0]
    const wuSets = [{ num: 1, detail: (s.wuBar || 20) + ' kg × 8', note: 'Empty bar', plate: 'bar / dumbbell only', chips: [] }]
    ;[0.4, 0.55, 0.7, 0.82, 0.9].forEach((p) => {
      const w = Math.round((s.wuTarget * p) / 2.5) * 2.5
      if (w > s.wuBar && w < s.wuTarget) wuSets.push({ num: wuSets.length + 1, detail: w + ' kg × ' + (p < 0.6 ? 5 : p < 0.8 ? 3 : 2), note: '', plate: plates(w, s.wuBar), chips: plateChips(w, s.wuBar) })
    })
    wuSets.forEach((w, i) => {
      w.hasChips = w.chips && w.chips.length > 0; w.noChips = !w.hasChips
      const done = !!s.wuDone[i]; w.done = done; w.notDone = !done
      w.chipBg = done ? c.brandMint : 'rgba(255,255,255,0.06)'; w.chipColor = done ? '#04101f' : c.brandCyan
      w.rowBorder = done ? 'rgba(122,223,176,0.4)' : c.borderCard
      w.toggle = () => this.toggleWuSet(i)
    })

    // Summary
    const totalSets = s.session.exercises.reduce((a, ex) => a + ex.sets.length, 0)
    const estSecs = totalSets * 195 + 600
    const sLenH = Math.floor(estSecs / 3600), sLenM = Math.round((estSecs % 3600) / 60)
    const sessLength = (sLenH ? sLenH + 'h ' : '') + sLenM + 'm'
    const diffLabel = DIFF_WORDS[s.sessDiff] || ''
    const diffColor = s.sessDiff >= 9 ? c.brandCoral : s.sessDiff >= 7 ? c.brandAmber : c.brandMint
    const diffPct = ((s.sessDiff - 5) / 5) * 100 + '%'
    const completeCount = s.session.exercises.reduce((a, ex) => a + ex.sets.filter((st) => st.done).length, 0)

    const rfmt = (x) => { const m = Math.floor(x / 60), ss = x % 60; return m + ':' + (ss < 10 ? '0' : '') + ss }
    const restLabel = rfmt(Math.max(0, s.restLeft))
    const restPct = (s.restTotal ? (s.restLeft / s.restTotal) * 100 : 0) + '%'

    // vm-driven confirm overlay — shared by remove-set (coral) and low-confidence calibration (cyan)
    const delReq = s.confirmDel
    const confirm = delReq
      ? {
          open: true, tone: 'coral', icon: 'trash', cta: 'Remove',
          title: 'Remove Set ' + (delReq.si + 1) + '?',
          body: 'This deletes the set from ' + ((s.session.exercises[delReq.ei] || EXS[delReq.ei] || {}).name || 'this exercise') + '. Logged data for it will be lost.',
          accept: () => this.confirmRemove(), cancel: () => this.cancelRemove(),
        }
      : s.calibConfirmOpen
        ? {
            open: true, tone: 'cyan', icon: 'info', cta: 'Continue anyway',
            title: 'Not confident yet',
            body: "We haven't pinned down your RPE 9 for this lift yet. You can keep going (overloading is fine) — or do another set or two to sharpen it.",
            accept: () => this.confirmCalibContinue(), cancel: () => this.cancelCalibConfirm(),
          }
        : s.confirmNewSession
          ? {
              open: true, tone: 'coral', icon: 'info', cta: 'Start new',
              title: 'Start a new session?',
              body: 'Your in-progress session will be discarded, including any sets you have already logged.',
              accept: () => this.startFreshSession(), cancel: () => this.setState({ confirmNewSession: false }),
            }
          : s.confirmReset
            ? {
                open: true, tone: 'coral', icon: 'trash', cta: 'Reset everything',
                title: 'Reset all data?',
                body: 'This permanently clears your profile, plan tuning, logged history, calibrations and any in-progress session — returning Forge to a fresh setup. This cannot be undone.',
                accept: () => this.performReset(), cancel: () => this.cancelReset(),
              }
            : { open: false }

    // ─── RPE calibration screen ───
    const calib = s.calibActive ? calibStep(s.calibSets, this.libRec(s.calibExName), this.priorE1rm(s.calibExName)) : null
    const calibConfColor = !calib ? c.fgMuted : calib.confidenceLabel === 'High' ? c.brandMint : calib.confidenceLabel === 'Building' ? c.brandAmber : c.brandCoral

    const editedCount = s.library.filter((e) => e.edited).length

    // ─── Plan-debug: every tunable FORMULA constant with its current vs default value ───
    const defCfg = cloneFormula()
    const fCfg = this.formulaCfg()
    let programTuned = 0
    const programGroups = FORMULA_PARAMS.map((g) => ({
      group: g.group,
      accent: g.accent,
      params: g.params.map((p) => {
        const value = getParam(fCfg, p.key)
        const def = getParam(defCfg, p.key)
        const isDefault = Math.abs((value != null ? value : 0) - def) < 1e-9
        if (!isDefault) programTuned += 1
        const disp = p.int ? String(Math.round(value)) : (Math.round(value * 1000) / 1000).toString()
        return { key: p.key, label: p.label, value, def, isDefault, display: disp, min: p.min, max: p.max, step: p.step, int: !!p.int }
      }),
    }))

    const settings = [
      { label: 'Body weight', value: bodyWeight },
      { label: 'Plan', value: planName, onPress: () => this.goPlan() },
      { label: 'Exercises', value: s.library.length ? String(s.library.length) + (editedCount ? ' · ' + editedCount + ' tuned' : '') : '…', onPress: () => this.goExercises() },
      { label: 'Plan debug', value: programTuned ? `${programTuned} tuned` : 'Tune weights', onPress: () => this.goPlanDebug() },
      { label: 'Current block', value: '120-day Powerbuild' },
      { label: 'Units', value: 'Kilograms (kg)' },
      { label: 'Notifications', value: 'On' },
      { label: 'About Forge', value: '' },
    ]

    const daysOut = totalDays - cd
    const md = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
    const wd = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
    const meet = new Date(2026, 5, 18 + daysOut)
    const targetDate = wd[meet.getDay()] + ' ' + meet.getDate() + ' ' + md[meet.getMonth()] + ' ' + meet.getFullYear()

    // Check-in scales
    const tm = s.ciTime, th = Math.floor(tm / 60), tmm = tm % 60
    const timeLabel = ((th ? th + 'h' : '') + (tmm ? (th ? ' ' : '') + tmm + 'm' : '')) || '0m'
    const sleepLabel = s.ciSleep + ' h'
    const mkScale = (sel, kind) => SCALE.map((l, i) => ({
      label: l,
      color: i === sel ? SCALE_COLORS[i] : c.fgMuted,
      bg: i === sel ? 'rgba(255,255,255,0.07)' : 'transparent',
      border: i === sel ? SCALE_COLORS[i] : c.borderCard,
      onPress: () => (kind === 'mood' ? this.setMood(i) : this.setRecovery(i)),
    }))
    const moodOpts = mkScale(s.ciMood, 'mood')
    const recOpts = mkScale(s.ciRecovery, 'recovery')
    const muscleGroups = MUSCLE_NAMES.map((nm, g) => ({
      name: nm, g, color: SCALE_COLORS[s.muscles[g]],
      opts: MUSCLE_SCALE.map((l, i) => {
        const sel = s.muscles[g] === i
        return { label: l, color: sel ? SCALE_COLORS[i] : c.fgMuted, bg: sel ? 'rgba(255,255,255,0.07)' : 'transparent', border: sel ? SCALE_COLORS[i] : c.borderCard, onPress: () => this.setMuscle(g, i) }
      }),
    }))

    const warmups = WARM_LIST.map((w, i) => {
      const done = !!s.warmDone[i]
      return { num: i + 1, name: w[0], scheme: w[1], done, ringBg: done ? c.brandMint : 'transparent', ringBorder: done ? c.brandMint : 'rgba(255,255,255,0.25)', onPress: () => this.toggleWarm(i) }
    })
    const warmDoneCount = warmups.filter((w) => w.done).length

    const tc = (k) => (s.screen === 'main' && s.tab === k ? c.brandCyan : c.fgMuted)
    const tabs = [
      { key: 'home', label: 'Home', icon: 'home', color: tc('home'), onPress: () => this.setTab('home') },
      { key: 'train', label: 'Train', icon: 'train', color: tc('train'), onPress: () => this.setTab('train') },
      { key: 'insights', label: 'Insights', icon: 'insights', color: tc('insights'), onPress: () => this.setTab('insights') },
      { key: 'profile', label: 'Profile', icon: 'profile', color: tc('profile'), onPress: () => this.setTab('profile') },
    ]

    const lc = (k) => (s.lift === k ? c.fgPrimary : c.fgMuted)
    const liftTabs = [
      { key: 'all', label: 'All', color: lc('all'), onPress: () => this.setLift('all') },
      { key: 'squat', label: 'Squat', color: lc('squat'), onPress: () => this.setLift('squat') },
      { key: 'bench', label: 'Bench', color: lc('bench'), onPress: () => this.setLift('bench') },
      { key: 'deadlift', label: 'Deadlift', color: lc('deadlift'), onPress: () => this.setLift('deadlift') },
    ]

    // ─── Profile → Plan: per-muscle target editor + live engine preview ───
    const planRegime = nowPhase.name.toLowerCase()
    const planGroups = PLAN_MUSCLE_GROUPS.map((g) => ({
      title: g.title,
      rows: g.slugs.map((slug) => {
        const value = s.planWeights[slug] != null ? s.planWeights[slug] : 0
        return { slug, label: MUSCLE_LABELS[slug], value, pct: (value / MAX_TARGET) * 100 + '%' }
      }),
    }))
    // Energy-system weights: how spare session time is split across conditioning systems.
    const energyRows = [
      ['anaerobic', 'Anaerobic', 'sleds, carries, HIIT, calisthenics'],
      ['aerobic', 'Aerobic', 'Zone 2 cardio'],
      ['neat', 'NEAT', 'walking, mobility, light activity'],
    ].map(([slug, label, hint]) => {
      const value = s.planEnergyWeights[slug] != null ? s.planEnergyWeights[slug] : 0
      return { slug, label, hint, value, pct: (value / MAX_TARGET) * 100 + '%', off: value === 0 }
    })
    let planPreview = null
    if (s.screen === 'plan' && s.library.length) {
      const res = planForBrief(s.library, { phase: planRegime, planWeights: s.planWeights, ...PREVIEW_READINESS })
      planPreview = {
        regime: nowPhase.name, used: res.used_min, budget: res.budget_min, count: res.plan.length,
        rows: res.plan.map((p) => ({
          name: p.exercise, detail: p.sets + ' sets · ~' + p.est_min + 'm',
          muscles: p.top_muscles.map(([m]) => MUSCLE_LABELS[m] || m).join(' · '),
        })),
      }
    }

    // ─── Profile → Exercises: searchable list ───
    const q = s.exSearch.trim().toLowerCase()
    const matched = s.library.filter((e) => !q || e.name.toLowerCase().includes(q))
    const exCap = q ? 120 : 50
    const exList = matched.slice(0, exCap).map((e) => {
      const pm = prefMeta(e.preference)
      return {
        name: e.name,
        tags: cap(e.set_type) + ' · ' + (e.barbell ? 'Barbell' : e.machine ? 'Machine' : 'Free'),
        prefLabel: pm.label, prefColor: pm.color, edited: !!e.edited,
        // calibration status: only flag weight-bearing lifts that aren't calibrated yet
        needsCalib: defaultWeight(e) > 0 && !(s.calibrations || {})[e.name],
        onPress: () => this.goExerciseEdit(e.name),
      }
    })
    const exListTotal = s.library.length
    const exListShown = exList.length
    const exListTruncated = matched.length > exList.length

    // ─── Profile → Exercise edit ───
    let exEditVm = null
    const ee = s.exEdit && s.library.find((x) => x.name === s.exEdit)
    if (ee) {
      const pm = prefMeta(ee.preference)
      const cal = (s.calibrations || {})[ee.name]
      // movement family → the ordering layer's tier + attributes (resistance only)
      const fattr = ee.family ? attrsForFamily(ee.family) : null
      exEditVm = {
        name: ee.name,
        setType: cap(ee.set_type),
        equipment: ee.barbell ? 'Barbell' : ee.machine ? 'Machine' : 'Free weight / bodyweight',
        // RPE calibration status + entry (only weight-bearing lifts are calibratable)
        calibratable: defaultWeight(ee) > 0,
        calibrated: !!cal,
        calibLabel: cal ? `RPE 9 ≈ ${cal.rpe9_weight} kg × ${cal.rpe9_reps} · est 1RM ${Math.round(cal.e1rm)} kg` : 'Not calibrated yet',
        calibrate: () => this.openCalibration(ee.name, { mode: 'list' }),
        preference: ee.preference, prefLabel: pm.label, prefColor: pm.color, edited: !!ee.edited,
        commonality: ee.commonality, commonLabel: commonMeta(ee.commonality).label, commonColor: commonMeta(ee.commonality).color,
        generalIntensity: ee.general_intensity,
        muscles: Object.keys(MUSCLE_LABELS).map((slug) => ({ slug, label: MUSCLE_LABELS[slug], value: ee.muscles[slug] || 0 })),
        phases: PHASE_KEYS.map((p) => ({ slug: p, label: cap(p), value: ee.phase[p] || 0 })),
        // movement family (drives the daily ordering layer)
        family: ee.family || null,
        familyName: familyLabel(ee.family),
        familyTier: ee.family ? tierOf(ee) : null,
        familyAttrs: fattr ? { axial: fattr.axialLoad, cns: fattr.cnsDemand, stability: fattr.stability, compound: fattr.isCompound, explosive: fattr.isExplosive } : null,
        familyGroups: FAMILY_GROUPS.map((g) => ({ label: g.label, families: g.families.map((f) => ({ slug: f, name: familyLabel(f) })) })),
        setFamily: (slug) => this.setExScore(ee.name, { family: slug }),
        setPref: (v) => this.setExPreference(ee.name, v),
        setCommonality: (v) => this.setExScore(ee.name, { commonality: v }),
        setMuscle: (slug, v) => this.setExScore(ee.name, { muscles: { [slug]: v } }),
        setPhase: (slug, v) => this.setExScore(ee.name, { phase: { [slug]: v } }),
        setIntensity: (v) => this.setExScore(ee.name, { general_intensity: v }),
        reset: () => this.resetExercise(ee.name),
      }
    }

    // ─── Profile → Plan: derived periodization (read-only) + config ───
    const weekdays = s.periodization.weekdays
    const trainingDaysPerWeek = trainingCount(weekdays)
    const rng = (a, b) => (Math.round(a) === Math.round(b) ? `${Math.round(a)}` : `${Math.round(a)}→${Math.round(b)}`)
    const periodizationVm = {
      totalWeeks: Math.round(totalDays / 7), totalDays,
      bridgeEnabled: s.periodization.bridgeEnabled, bridgeWeeks: s.periodization.bridgeWeeks,
      recoverability: s.periodization.recoverability,
      recoverabilityLabel: s.periodization.recoverability <= 0.34 ? 'Advanced · fast fatigue' : s.periodization.recoverability >= 0.67 ? 'Beginner · high recovery' : 'Intermediate',
      trainingDays: trainingDaysPerWeek, offDays: 7 - trainingDaysPerWeek,
      weekDays: weekdays.map((train, i) => ({ label: WEEKDAY_LABELS[i], train: !!train })),
      // proportional schedule strip (one segment per emergent phase)
      strip: program.phases.map((p) => ({ color: p.color, widthPct: ((p.d1 - p.d0) / totalDays) * 100 + '%', label: p.short })),
      phases: program.phases.map((p) => {
        const pw = program.weeks.filter((w) => w.phaseIndex === p.index)
        const usable0 = pw[0].usable
        const usable1 = pw[pw.length - 1].usable
        return {
          index: p.index, type: p.type, color: p.color, weeks: p.weeks,
          weekRange: (() => { const a = Math.round(p.d0 / 7) + 1, b = Math.round(p.d1 / 7); return a === b ? `Wk ${a}` : `Wk ${a}–${b}` })(),
          mev: `${Math.round(pw[0].mev)}`,
          mrv: rng(usable0, usable1),
          intent: PHASE_INTENT[p.role] || '',
          active: cd > p.d0 && cd <= p.d1,
        }
      }),
    }

    // ─── Today: the macro→micro generated session (one coherent plan) ───
    let today = null
    if (s.library.length) {
      const gen = generateDaily(s.library, { day: cd, formula: this.resolvedFormula(), weekdays: progCfg.weekdays, planWeights: s.planWeights, readiness: checkinToReadiness(s), recency: this.recencyDays(s.recency), micro: { changeoverMin: s.changeoverMin, exerciseSoftCap: s.exerciseSoftCap }, energyWeights: s.planEnergyWeights })
      const m = gen.macro
      const COND_LBL = { anaerobic: 'Anaerobic', aerobic: 'Aerobic', neat: 'NEAT' }
      const exs = gen.plan.plan.map((p) => ({
        name: p.exercise, sets: p.sets, conditioning: p.kind === 'conditioning', color: p.kind === 'conditioning' ? c.brandMint : m.color,
        // conditioning items have no top_muscles — show their energy system / duration instead
        muscles: p.kind === 'conditioning'
          ? (COND_LBL[p.energy_system] || 'Conditioning') + (p.durationMin ? ' · ' + p.durationMin + ' min' : p.sets ? ' · ' + p.sets + ' sets' : '')
          : (p.top_muscles || []).map(([mm]) => MUSCLE_LABELS[mm] || mm).join(' · '),
      }))
      today = {
        phase: m.phase, phaseShort: m.short, color: m.color, regime: cap(m.regime),
        deload: m.deload, statusLabel: m.deload ? 'Deload' : 'Build',
        loadPct: Math.round(m.load * 100), intensityPct: Math.round(m.intensity * 100),
        // relative intensity (%1RM) + effort (RIR); expressible strength floats with readiness
        rirLabel: m.rir <= 0.4 ? '0' : m.rir.toFixed(0),
        strengthPct: Math.round(gen.expressedPct),
        readinessDelta: Math.round((gen.readinessFactor - 1) * 100),
        weekLabel: `Wk ${m.weekInPhase + 1}/${m.weeks}`,
        mev: m.mev, mrv: m.mrv, weeklySets: Math.round(m.weeklySets),
        volumeLabel: `${Math.round(m.weeklySets)} sets/wk · MEV ${m.mev}–MRV ${m.mrv}`,
        model: cap(m.model),
        estMin: Math.round(gen.plan.used_min), count: exs.length,
        title: m.deload ? `${m.phase} · deload` : `${m.phase} session`,
        subtitle: `${cap(m.regime)} regime · ${exs.length} exercises · ~${Math.round(gen.plan.used_min)} min`,
        exercises: exs,
        pills: exs.slice(0, 4).map((e) => ({ name: e.name, color: e.color })),
        moreCount: Math.max(0, exs.length - 4),
      }
    }

    return {
      name, initials, fullName, bodyWeight, planName,
      today, program, totalDays,
      periodizationVm,
      planGroups, energyRows, planPreview, planRegime,
      sessionHours: s.sessionHours, sessionHoursLabel: (s.sessionHours % 1 === 0 ? s.sessionHours : s.sessionHours.toFixed(1)) + ' h',
      setSessionHours: (d) => this.setSessionHours(d),
      changeoverMin: s.changeoverMin, changeoverLabel: (s.changeoverMin % 1 === 0 ? s.changeoverMin : s.changeoverMin.toFixed(1)) + ' min',
      setChangeoverMin: (d) => this.setChangeoverMin(d),
      exerciseSoftCap: s.exerciseSoftCap, exerciseSoftCapLabel: String(s.exerciseSoftCap),
      setExerciseSoftCap: (d) => this.setExerciseSoftCap(d),
      exList, exListTotal, exListShown, exListTruncated, exSearch: s.exSearch, exEditVm,
      maxTarget: MAX_TARGET,
      goPlan: () => this.goPlan(), goExercises: () => this.goExercises(), exEditBack: () => this.exEditBack(),
      onResetState: () => this.requestReset(),
      programDebug: { groups: programGroups, tuned: programTuned },
      stepParam: (p, dir) => this.stepProgramParam(p, dir),
      resetParam: (p) => this.changeProgramParam(p.key, p.def),
      resetProgramConfig: () => this.resetProgramConfig(),
      goPlanDebug: () => this.goPlanDebug(),
      setPlanWeight: (slug, v) => this.setPlanWeight(slug, v), commitPlanWeights: () => this.commitPlanWeights(),
      setEnergyWeight: (slug, v) => this.setEnergyWeight(slug, v), commitEnergyWeights: () => this.commitEnergyWeights(),
      resetPlanWeights: () => this.resetPlanWeights(),
      setBridgeEnabled: (v) => this.setBridgeEnabled(v), setBridgeWeeks: (d) => this.setBridgeWeeks(d),
      toggleWeekday: (i) => this.toggleWeekday(i),
      setRecoverability: (v) => this.setRecoverability(v), commitRecoverability: () => this.commitRecoverability(),
      resetPeriodization: () => this.resetPeriodization(),
      volumeModel: s.periodization.volumeModel,
      volumeToggle: VOLUME_MODELS.map((m) => ({ ...m, active: m.id === s.periodization.volumeModel, onPress: () => this.setVolumeModel(m.id) })),
      setExSearch: (t) => this.setExSearch(t),
      dateLine: 'Wed 18 Jun · ' + nowPhase.name + ' phase', todayShort: 'Wed 18 Jun',
      cr, cd, lift: s.lift,
      readiness: cr.toFixed(2), readinessLabel: rd.label, readinessColor: rd.color, readinessChipBg: rd.bg, readinessChipBorder: rd.border,
      dayNum: cd, overallPct, phaseName: nowPhase.name,
      daysOut, targetDate, legend: LEGEND, liftTabs,
      phaseList, weekDots, settings, tabs,
      sessionExercises, exercisePills, workoutReadiness, sessionFit, exhaustion,
      wuSets, exWarmupName: wex.name, wuTarget: s.wuTarget, wuBar: s.wuBar,
      sessLength, sessComplete: s.sessComplete, sessDiff: s.sessDiff, diffLabel, diffColor, diffPct, completeCount, totalSets,
      completeBorder: s.sessComplete ? 'rgba(122,223,176,0.4)' : c.borderCard,
      completeBg: s.sessComplete ? c.brandMint : 'rgba(255,255,255,0.06)',
      completeBorderBox: s.sessComplete ? c.brandMint : 'rgba(255,255,255,0.25)',
      restActive: s.restActive, restLabel, restPct,
      confirmOpen: confirm.open, confirmTitle: confirm.title, confirmBody: confirm.body,
      confirmCta: confirm.cta, confirmTone: confirm.tone, confirmIcon: confirm.icon,
      onConfirmAccept: confirm.accept, onConfirmCancel: confirm.cancel,
      // RPE calibration — calibWeight is the editable load to lift (suggestion by default)
      calibExName: s.calibExName,
      calibWeightLabel: s.calibWeight ? s.calibWeight + ' kg' : 'BW',
      calibWeightStr: s.calibWeight ? s.calibWeight + ' kg' : 'BW',
      calibSuggestedHint: calib && calib.suggestedLoad !== s.calibWeight ? 'suggested ' + (calib.suggestedLoad ? calib.suggestedLoad + ' kg' : 'BW') : '',
      calibTargetReps: calib ? calib.targetReps : 5,
      calibRepsStr: String(s.calibReps),
      calibRpeStr: s.calibRpe.toFixed(1),
      calibE1rmStr: calib && calib.e1rm ? calib.e1rm + ' kg' : '—',
      calibConfidencePct: (calib ? Math.round(calib.confidence * 100) : 0) + '%',
      calibConfidenceLabel: calib ? calib.confidenceLabel : 'Low',
      calibConfidenceColor: calibConfColor,
      calibPlateChips: s.calibWeight > 20 ? plateChips(s.calibWeight, 20) : [],
      calibSets: s.calibSets.map((o, i) => ({ num: i + 1, line: (o.w ? o.w + ' kg' : 'BW') + ' × ' + o.reps + ' → RPE ' + o.rpe.toFixed(1), e1rmStr: o.e1rm ? Math.round(o.e1rm) + ' kg' : '—' })),
      calibNextRestStr: rfmt(this.restForCalib(s.calibRpe)),
      incCalibReps: () => this.incCalibReps(), decCalibReps: () => this.decCalibReps(),
      incCalibRpe: () => this.setCalibRpe(0.5), decCalibRpe: () => this.setCalibRpe(-0.5),
      incCalibWeight: () => this.setCalibWeight(2.5), decCalibWeight: () => this.setCalibWeight(-2.5),
      logCalibSet: () => this.logCalibSet(), continueCalib: () => this.continueCalib(),
      calibBack: () => this.cancelCalibration(),
      timeLabel, sleepLabel, ciTime: s.ciTime, ciSleep: s.ciSleep, moodOpts, recOpts, muscleGroups,
      warmups, warmDoneCount, warmTotal: warmups.length,
      blockVolume, sessionCards, sessions,
      sessionStarted: s.sessionStarted, notStarted: !s.sessionStarted,
      // handlers
      goTrain: () => this.goTrain(), goCheckin: () => this.goCheckin(), goMuscles: () => this.goMuscles(),
      goWarmup: () => this.goWarmup(), goSession: () => this.goSession(), back: () => this.back(),
      // in-flight session resume (Train tab)
      activeSession: !!(s.session && s.session.active),
      activeSessionNote: (() => {
        if (!(s.session && s.session.active)) return ''
        const exs = s.session.exercises || []
        const done = exs.reduce((a, ex) => a + ex.sets.filter((st) => st.done).length, 0)
        const total = exs.reduce((a, ex) => a + ex.sets.length, 0)
        return done + ' of ' + total + ' sets logged'
      })(),
      resumeSession: () => this.resumeSession(), startNewSession: () => this.requestNewSession(),
      backToTrain: () => this.backToTrain(), backToSession: () => this.backToSession(),
      goSummary: () => this.goSummary(), finishSession: () => this.finishSession(),
      toggleComplete: () => this.toggleComplete(), setDiff: (v) => this.setDiff(v), setSummaryNotes: (t) => this.setSummaryNotes(t),
      setTime: (v) => this.setTime(v), setSleep: (v) => this.setSleep(v), setNotes: (t) => this.setNotes(t),
      setWuTarget: (t) => this.setWuTarget(t), setWuBar: (t) => this.setWuBar(t),
      skipRest: () => this.skipRest(), addRest: () => this.addRest(),
      confirmRemove: () => this.confirmRemove(), cancelRemove: () => this.cancelRemove(),
    }
  }

  renderScreen(vm) {
    const { screen, tab } = this.state
    if (screen === 'session') return <SessionScreen vm={vm} />
    if (screen === 'summary') return <SummaryScreen vm={vm} />
    if (screen === 'exwarmup') return <ExWarmupScreen vm={vm} />
    if (screen === 'checkin') return <CheckinScreen vm={vm} />
    if (screen === 'muscles') return <MusclesScreen vm={vm} />
    if (screen === 'warmup') return <WarmupScreen vm={vm} />
    if (screen === 'plan') return <PlanScreen vm={vm} />
    if (screen === 'exercises') return <ExercisesScreen vm={vm} />
    if (screen === 'exerciseedit') return <ExerciseEditScreen vm={vm} />
    if (screen === 'plandebug') return <PlanDebugScreen vm={vm} />
    if (screen === 'rpecalib') return <RpeCalibrationScreen vm={vm} />
    if (tab === 'train') return <TrainScreen vm={vm} />
    if (tab === 'insights') return <InsightsScreen vm={vm} />
    if (tab === 'profile') return <ProfileScreen vm={vm} />
    return <HomeScreen vm={vm} />
  }

  render() {
    if (!this.state.hydrated) {
      return (
        <View style={styles.root}>
          <AuroraBackground />
          <SafeAreaView style={[styles.safe, { alignItems: 'center', justifyContent: 'center' }]} edges={['top', 'left', 'right']}>
            <ActivityIndicator color={c.brandCyan} />
          </SafeAreaView>
        </View>
      )
    }
    if (!this.state.onboarded) {
      return (
        <View style={styles.root}>
          <AuroraBackground />
          <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
            <OnboardingScreen plans={PLANS} initial={this.state.profile} periodization={this.state.periodization} onComplete={(p) => this.completeOnboarding(p)} />
          </SafeAreaView>
        </View>
      )
    }
    const vm = this.buildVM()
    // bottom nav is accessible at all times (every screen), so you can jump tabs
    // mid-session and resume — the in-flight session is persisted.
    const showTabs = true
    // screens that manage their own scroll (e.g. a pinned header + scrolling body)
    const selfScroll = this.state.screen === 'plandebug'
    // leave room for the always-present tab bar (+ the rest timer docked above it)
    const bottomPad = vm.restActive ? 206 : 110
    return (
      <View style={styles.root}>
        <AuroraBackground />
        <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
          {selfScroll ? (
            this.renderScreen(vm)
          ) : (
            <ScrollView
              style={styles.scroll}
              contentContainerStyle={{ paddingHorizontal: 18, paddingTop: 6, paddingBottom: bottomPad }}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              {this.renderScreen(vm)}
            </ScrollView>
          )}
        </SafeAreaView>
        {/* bottom dock: rest timer stacks directly above the persistent tab bar */}
        <View style={styles.dock} pointerEvents="box-none">
          {vm.restActive && <RestTimer vm={vm} />}
          {showTabs && <TabBar tabs={vm.tabs} />}
        </View>
        {vm.confirmOpen && <ConfirmModal vm={vm} />}
      </View>
    )
  }
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: c.bgPage },
  safe: { flex: 1 },
  scroll: { flex: 1 },
  dock: { position: 'absolute', left: 0, right: 0, bottom: 0 },
})
