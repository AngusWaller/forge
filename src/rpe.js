// ============================================================
// RPE calibration — the per-exercise strength model.
//
// The first time an exercise is performed we climb load across a few sets,
// recording RPE (5–10) after each, and project the load that lands at RPE 9
// ("maybe one more"). The projection rides on a RIR-adjusted Epley estimate of
// 1RM (RIR = reps in reserve = 10 − RPE; the macro engine already speaks RIR),
// which is closed-form and trivially invertible — so the next-load suggestion is
// deterministic and never overshoots the modelled RPE-9 load.
//
// Pure, side-effect-free (like program.js / engine.js). This is a LEAF module:
// `defaultWeight` lives here so orchestrator depends on rpe, never the reverse.
// ============================================================

export const RPE_MIN = 5.0
export const RPE_MAX = 10.0
const EPLEY_DIV = 30        // Epley denominator: 1RM = w·(1 + reps/30)
const RTF_CAP = 12          // reps-to-failure cap — Epley overpredicts past ~12

export const CAL_CFG = {
  targetRpe: 9.0,
  plateStep: 2.5,           // kg granularity for suggested loads
  kgPerRpeFrac: 0.033,      // kg bumped per RPE-point of gap = %1RM-per-RPE × e1RM (auto per-exercise)
  maxStepFrac: 0.25,        // safety rail: a single step never exceeds ±25% of the last load
  bracketRpe: 8.0,          // once a set ≥ this, trust the e1RM and don't climb past its RPE-9 load
  coldStartRpe: 6.0,        // first suggested load aims for an easy ~RPE 6 opener
  confidenceThreshold: 0.7, // ≥ → Continue commits silently; < → confirm modal
  restBase: 180,            // base rest (s) between calibration sets (near-limit work)
}

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v))
const roundToPlate = (w, step = CAL_CFG.plateStep) => Math.round(w / step) * step

// RIR (reps in reserve). RPE 10 = 0 RIR (failure); RPE 9 ≈ 1 RIR.
export const rirFromRpe = (rpe) => clamp(10 - rpe, 0, 10)

// One observation (weight, reps, rpe) → estimated 1RM via RIR-adjusted Epley.
//   reps_to_failure = reps + RIR ; e1RM = w · (1 + reps_to_failure/30)
export function estimate1RM(w, reps, rpe) {
  if (!(w > 0) || !(reps > 0)) return 0
  const rtf = Math.min(reps + rirFromRpe(clamp(rpe, RPE_MIN, RPE_MAX)), RTF_CAP)
  return w * (1 + rtf / EPLEY_DIV)
}

// Inverse: the load that lands at `targetRpe` for `reps` reps, given an e1RM.
export function loadForRPE(e1rm, reps, targetRpe = CAL_CFG.targetRpe) {
  if (!(e1rm > 0) || !(reps > 0)) return 0
  const rtf = Math.min(reps + rirFromRpe(targetRpe), RTF_CAP)
  return e1rm / (1 + rtf / EPLEY_DIV)
}

// Harder sets sit nearer the modelled failure point and are far less noisy, so
// they dominate the projection (RPE5→1, RPE8→16, RPE9→25, RPE10→36).
const setWeight = (rpe) => Math.pow(clamp(rpe, RPE_MIN, RPE_MAX) - 4, 2)

// Confidence-weighted mean of the per-set e1RM estimates (robust to one
// mis-tapped easy set; converges to the top set as RPE → 9).
export function projectE1RM(obs) {
  const pts = (obs || [])
    .map((o) => ({ e: estimate1RM(o.w, o.reps, o.rpe), wt: setWeight(o.rpe) }))
    .filter((p) => p.e > 0)
  if (!pts.length) return 0
  const sw = pts.reduce((a, p) => a + p.wt, 0)
  return pts.reduce((a, p) => a + p.e * p.wt, 0) / sw
}

// Next load to attempt. The step is the kg that closes the RPE gap to 9, sized
// PER EXERCISE from the running e1RM: one RPE point ≈ a fixed %1RM of the strength
// curve, so kg-per-RPE-point ≈ kgPerRpeFrac · e1RM — a strong lift (e1RM 150) jumps
// ~20 kg at RPE 5, a small isolation (e1RM 30) only ~4 kg, and the step shrinks to a
// nudge as RPE approaches 9. A NEGATIVE gap (overshoot, e.g. RPE 10) yields a negative
// step → back off to re-probe and gather confidence. A safety rail caps any single
// step at ±maxStepFrac of the last load so a noisy early e1RM can't lurch wildly.
export function suggestNextLoad(obs, repTarget, confidence = 0, cfg = CAL_CFG) {
  if (!obs || !obs.length || !(repTarget > 0)) return 0
  const last = obs[obs.length - 1]
  if (!(last.w > 0)) return 0
  const e1rm = projectE1RM(obs)
  if (!(e1rm > 0)) return roundToPlate(last.w, cfg.plateStep)
  const gap = cfg.targetRpe - clamp(last.rpe, RPE_MIN, RPE_MAX) // >0 climb · <0 back off
  const cap = cfg.maxStepFrac * last.w
  const delta = Math.max(-cap, Math.min(cap, cfg.kgPerRpeFrac * e1rm * gap))
  let next = last.w + delta
  // once a hard set (≥ bracketRpe) makes the e1RM trustworthy, don't climb past its RPE-9 load
  const bracketed = Math.max(...obs.map((o) => clamp(o.rpe, RPE_MIN, RPE_MAX))) >= cfg.bracketRpe
  if (gap > 0 && bracketed) next = Math.min(next, loadForRPE(e1rm, repTarget, cfg.targetRpe))
  return roundToPlate(Math.max(next, cfg.plateStep), cfg.plateStep)
}

// First suggested load (no observations yet): use any prior knowledge to land an
// easy opener, else fall back to the static equipment default.
export function coldStartLoad(rec, repTarget, priorE1rm = 0, cfg = CAL_CFG) {
  if (defaultWeight(rec) === 0) return 0 // bodyweight / hold / carry / mobility — not weight-calibrated
  if (priorE1rm > 0 && repTarget > 0) return roundToPlate(loadForRPE(priorE1rm, repTarget, cfg.coldStartRpe), cfg.plateStep)
  return roundToPlate(defaultWeight(rec), cfg.plateStep)
}

// 0..1 confidence the RPE-9 projection is trustworthy. AND-gated across three
// signals so any one being poor keeps it low:
//   sufficiency (enough sets) · bracketing (a genuinely hard set) · agreement (tight cluster).
export function calibrationConfidence(obs) {
  const n = obs ? obs.length : 0
  if (!n) return 0
  const cN = clamp(n / 3, 0, 1) // saturates at 3 sets
  const maxRpe = Math.max(...obs.map((o) => clamp(o.rpe, RPE_MIN, RPE_MAX)))
  const cBracket = clamp((maxRpe - 7.0) / 2.0, 0, 1) // 0 at ≤RPE7, 1 at ≥RPE9 — needs a hard set
  // agreement: spread of the recent per-set e1RMs. Loose gate + a 0.3 floor so a
  // clean climb (whose lighter early sets legitimately estimate lower) isn't
  // punished for converging upward — bracketing + sufficiency carry the signal.
  const recent = obs.slice(-3).map((o) => estimate1RM(o.w, o.reps, o.rpe)).filter((e) => e > 0)
  let cAgree = 1
  if (recent.length >= 2) {
    const mean = recent.reduce((a, e) => a + e, 0) / recent.length
    const cv = Math.sqrt(recent.reduce((a, e) => a + (e - mean) ** 2, 0) / recent.length) / mean
    cAgree = clamp(1 - cv / 0.15, 0.3, 1)
  }
  return cN * cBracket * cAgree
}

export function confidenceLabel(conf) {
  if (conf >= CAL_CFG.confidenceThreshold) return 'High'
  if (conf >= 0.4) return 'Building'
  return 'Low'
}

// Every exercise needs a calibration rep count. No per-exercise field exists and
// there's no compound/isolation flag — derive from equipment + general_intensity.
export function defaultCalibrationReps(rec) {
  if (!rec || rec.set_type !== 'rep') return null // holds/carries/mobility aren't weight-calibrated
  if (rec.barbell) return 5                        // compound barbell → heavy triple/quintuple
  if (rec.machine) return 8                        // machines → moderate
  if (rec.general_intensity != null && rec.general_intensity >= 60) return 6 // heavy free-weight
  return 8                                          // dumbbell / isolation default
}

// Static equipment default (moved here from orchestrator — leaf module). The
// per-exercise working weight when no calibration exists.
export function defaultWeight(rec) {
  if (!rec) return 0
  if (rec.set_type === 'hold' || rec.set_type === 'carry' || rec.set_type === 'mobility') return 0
  if (rec.barbell) return 60
  if (rec.machine) return 40
  const n = (rec.name || '').toLowerCase()
  if (n.includes('db ') || n.includes('dumbbell') || n.includes('kb ') || n.includes('kettlebell')) return 20
  return 0 // bodyweight
}

// UI-facing aggregator so the screen stays math-free. Given the running
// observations (and any prior e1RM for a cold start), returns everything the
// calibration screen renders.
export function calibStep(obs, rec, priorE1rm = 0) {
  const targetReps = defaultCalibrationReps(rec) || 5
  const confidence = calibrationConfidence(obs)
  const e1rm = projectE1RM(obs)
  const suggestedLoad = obs && obs.length
    ? suggestNextLoad(obs, targetReps, confidence)
    : coldStartLoad(rec, targetReps, priorE1rm)
  return {
    suggestedLoad,
    targetReps,
    e1rm: e1rm ? Math.round(e1rm * 10) / 10 : 0,
    confidence,
    confidenceLabel: confidenceLabel(confidence),
  }
}
