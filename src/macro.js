// ============================================================
// STAND-IN macro (program) engine — placeholder.
// Port of the stand-in in demo2.py.
//
// In the real app this layer owns phase progression + load management and
// emits the daily BRIEF. It is also the layer to POC three ways (global /
// per-area / objective goals) behind the engine's stable interface — none of
// those experiments touch engine.js.
//
// Here: emphasis = the static phase-weight column; targets = a global
// develop/maintain value applied to every muscle.
// ============================================================
import { MUSCLES, buildPlan } from './engine'

const GOAL_TARGET = { development: 4.0, maintenance: 1.5 }

// Fabricate the daily brief from a phase + a global goal.
export function standinMacro(exercises, phase, goal) {
  const emphasis = {}
  for (const e of exercises) emphasis[e.name] = e.phase[phase]   // advisory weight per exercise
  const targets = {}
  for (const m of MUSCLES) targets[m] = GOAL_TARGET[goal]        // global goal -> per-muscle target
  return { emphasis, targets, repRegime: phase }                 // regime times the sets
}

// Convenience: run the stand-in macro then the micro engine.
// readiness = { timeMin, sleepH, fatigue, availableEquipment?, cfg? }
export function planFor(exercises, { phase, goal, ...readiness }) {
  const { emphasis, targets, repRegime } = standinMacro(exercises, phase, goal)
  return buildPlan(exercises, { emphasis, targets, repRegime, ...readiness })
}

// Plan-driven brief: emphasis from the phase column; targets are the user's
// tunable per-muscle volume targets for the active plan (Profile → Plan).
// This generalises the stand-in's single global goal to a per-muscle vector.
export function planBrief(exercises, phase, planWeights) {
  const emphasis = {}
  for (const e of exercises) emphasis[e.name] = e.phase[phase]
  const targets = {}
  for (const m of MUSCLES) targets[m] = planWeights[m] != null ? planWeights[m] : 0
  return { emphasis, targets, repRegime: phase }
}

// Default per-muscle targets for the "Powerlifts" plan: arms (biceps/triceps)
// and core (abs/lower_back) elevated; calves/tibialis low; everything else a
// moderate baseline. Tunable in the UI.
export const POWERLIFT_TARGETS = {
  pecs: 4, shoulders: 4, triceps: 6, lats: 4, traps: 4, biceps: 6,
  lower_back: 6, glutes: 4, hamstrings: 4, quads: 4, calves: 2, tibialis: 2, abs: 6,
}

// Run the plan macro then the micro engine.
export function planForBrief(exercises, { phase, planWeights, ...readiness }) {
  const { emphasis, targets, repRegime } = planBrief(exercises, phase, planWeights)
  return buildPlan(exercises, { emphasis, targets, repRegime, ...readiness })
}
