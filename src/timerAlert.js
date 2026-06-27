// ============================================================
// Rest-timer alert — sound + haptic (in-app) and a scheduled local notification
// (for when the app is backgrounded / the phone is locked during rest).
//
// Why both: React Native's JS setInterval is frozen while the app is backgrounded,
// so the in-app countdown can't fire its 0-cue from the background. We therefore
// ALSO schedule an OS local notification for the rest-end wall-clock time. When the
// in-app timer reaches 0 in the foreground we play the sound+haptic AND cancel the
// pending notification (so it doesn't double-alert); if we were backgrounded, the JS
// 0-cue never runs and the OS notification fires instead.
//
// Lifecycle (driven from Forge.js):
//   arm(secs)  — rest STARTS: schedule the notification for `secs` from now (replaces
//                any pending one — used on start AND on +30s re-arm).
//   fire()     — in-app timer hit 0 (foreground): play sound+haptic, drop the notif.
//   cancel()   — rest skipped / session ended / unmounted: drop the notif silently.
//
// All entry points are defensive no-throw: a denied permission or a missing native
// module degrades to "no alert", never a crash. Local notifications are supported in
// Expo Go (only remote push was removed), so this needs no dev build.
// ============================================================
import * as Haptics from 'expo-haptics'
import * as Notifications from 'expo-notifications'
import { createAudioPlayer, setAudioModeAsync } from 'expo-audio'

const SOUND = require('../assets/rest-done.wav')

let player = null
let scheduledId = null
let handlerSet = false
let permAsked = false
let permGranted = false

// Show the banner + play the OS sound even when the app is foregrounded — though in
// practice we cancel the notification before it fires whenever we're in the foreground.
function ensureHandler() {
  if (handlerSet) return
  try {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldPlaySound: true, shouldSetBadge: false, shouldShowBanner: true, shouldShowList: true,
      }),
    })
  } catch (e) { /* module unavailable — degrade to no notification */ }
  handlerSet = true
}

// Ask once, lazily (on the first rest), so the OS prompt appears when it's relevant
// rather than at app launch.
async function ensurePermission() {
  if (permAsked) return permGranted
  permAsked = true
  try {
    let { status } = await Notifications.getPermissionsAsync()
    if (status !== 'granted') status = (await Notifications.requestPermissionsAsync()).status
    permGranted = status === 'granted'
  } catch (e) { permGranted = false }
  return permGranted
}

function ensurePlayer() {
  if (player) return player
  try {
    // play through the iOS silent switch — a timer cue should be heard
    setAudioModeAsync({ playsInSilentMode: true })
    player = createAudioPlayer(SOUND)
  } catch (e) { player = null }
  return player
}

// Rest started (or was extended): (re)schedule the OS notification for `secs` from now.
export async function arm(secs) {
  ensureHandler()
  await cancel()
  if (!(secs > 0)) return
  if (!(await ensurePermission())) return
  try {
    scheduledId = await Notifications.scheduleNotificationAsync({
      content: { title: 'Rest complete', body: 'Time for your next set.', sound: true },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: Math.max(1, Math.round(secs)), repeats: false },
    })
  } catch (e) { scheduledId = null }
}

// In-app timer reached 0 in the foreground: play the cue, drop the now-redundant notif.
export async function fire() {
  await cancel()
  try { Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success) } catch (e) { /* no haptics */ }
  try { const p = ensurePlayer(); if (p) { p.seekTo(0); p.play() } } catch (e) { /* no audio */ }
}

// Drop any pending rest-done notification (skip / finish / unmount).
export async function cancel() {
  if (!scheduledId) return
  const id = scheduledId
  scheduledId = null
  try { await Notifications.cancelScheduledNotificationAsync(id) } catch (e) { /* already gone */ }
}
