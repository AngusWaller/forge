// ============================================================
// SPLIT concept — which movement PATTERNS (and which muscles) a given training
// day is built around. The macro produces WEEKLY per-muscle volume but no named
// split; this module assigns each training day a split from a frequency-keyed
// rotation, exposes the §3 required-pattern template the coverage selector
// consumes, and reports per-muscle weekly training frequency so weekly volume
// lands on the days that actually train each muscle (not the old even ÷spw).
//
// See docs/micro-selection-coverage-handoff.md §2–§3. Pure & deterministic.
// ============================================================
import { trainingCount, DEFAULT_WEEKDAYS } from './program'

// 13 tracked muscles (mirrors micro.MUSCLE_LIST / engine.MUSCLES).
const ALL_MUSCLES = [
  'pecs', 'shoulders', 'triceps', 'lats', 'traps', 'biceps', 'lower_back',
  'glutes', 'hamstrings', 'quads', 'calves', 'tibialis', 'abs',
]
const UPPER = ['pecs', 'shoulders', 'triceps', 'lats', 'traps', 'biceps']
const LOWER = ['glutes', 'hamstrings', 'quads', 'calves', 'tibialis']

// Muscles in scope for each split. `abs` (core) trains on any day; `lower_back`
// is posterior-chain, trained on hinge-bearing days (lower / pull / full).
export const SPLIT_MUSCLES = {
  full_body: ALL_MUSCLES,
  upper: [...UPPER, 'abs'],
  lower: [...LOWER, 'lower_back', 'abs'],
  push: ['pecs', 'shoulders', 'triceps', 'abs'],
  pull: ['lats', 'traps', 'biceps', 'lower_back', 'abs'],
}

// §3 required movement patterns per split. A string is a required pattern; an
// array is "at least one of" (a|b). isolation_fill is never required — it is what
// the FILL phase tops up with. Templates are verbatim from the handoff.
export const REQUIRED_PATTERNS = {
  // full_body requires squat AND hinge as separate slots (fixes r2 §R3): they are not
  // substitutes (different prime movers), so a "one of" let the whole posterior chain
  // vanish. R2's bilateral anchor reclaims the budget this extra compound needs.
  full_body: ['squat', 'hinge', 'horizontal_push', 'horizontal_pull', ['vertical_push', 'vertical_pull']],
  upper: ['horizontal_push', 'vertical_push', 'horizontal_pull', 'vertical_pull'],
  lower: ['squat', 'hinge', ['squat', 'hinge']], // 3rd = a second leg movement
  push: ['horizontal_push', 'vertical_push'],
  pull: ['horizontal_pull', 'vertical_pull'],
}

// Movement patterns (compounds) a split may draw from. isolation_fill is NOT listed
// here — single-joint/unpatterned work is gated by dominant muscle instead (so a
// curl lands on upper/pull, a calf raise on lower), which keeps the gate robust to
// a movement's pattern being right even when its muscle scores are noisy. `power`
// rides with the lower / full-body days.
const ALL_PATTERNS = ['squat', 'hinge', 'horizontal_push', 'vertical_push', 'horizontal_pull', 'vertical_pull', 'power']
export const ALLOWED_PATTERNS = {
  full_body: ALL_PATTERNS,
  upper: ['horizontal_push', 'vertical_push', 'horizontal_pull', 'vertical_pull'],
  lower: ['squat', 'hinge', 'power'],
  push: ['horizontal_push', 'vertical_push'],
  pull: ['horizontal_pull', 'vertical_pull'],
}

// Rotation by sessions-per-week. Each rotation spans ALL muscles across the week
// (so no muscle with weekly volume goes untrained). Resets every week.
export const SPLIT_ROTATION = {
  1: ['full_body'],
  2: ['upper', 'lower'],
  3: ['upper', 'lower', 'full_body'],
  4: ['upper', 'lower', 'upper', 'lower'],
  5: ['upper', 'lower', 'upper', 'lower', 'full_body'],
  6: ['push', 'pull', 'lower', 'push', 'pull', 'lower'],
  7: ['push', 'pull', 'lower', 'push', 'pull', 'lower', 'full_body'],
}

const clampSpw = (spw) => Math.max(1, Math.min(7, spw | 0))
export const rotationFor = (spw) => SPLIT_ROTATION[clampSpw(spw)] || ['full_body']

// Per-muscle weekly training frequency for a given sessions-per-week: how many of
// the week's training days train each muscle. Used to land weekly volume.
export function muscleFrequency(spw) {
  const rotation = rotationFor(spw)
  const freq = {}
  for (const m of ALL_MUSCLES) freq[m] = 0
  for (const s of rotation) for (const m of SPLIT_MUSCLES[s]) freq[m] += 1
  return freq
}

// Which training session of the week `day` is (0-based), or -1 on a rest day.
// weekdays: 7-bool array, Mon=0 … Sun=6.
function sessionIndexInWeek(day, weekdays) {
  const wd = (((day | 0) % 7) + 7) % 7
  if (!weekdays[wd]) return -1
  let idx = 0
  for (let i = 0; i < wd; i++) if (weekdays[i]) idx++
  return idx
}

// The split for a given global day index. Returns the split name, its muscle set,
// the §3 required-pattern template, and the week's per-muscle frequency map.
export function splitForDay(day, weekdays = DEFAULT_WEEKDAYS) {
  const spw = clampSpw(trainingCount(weekdays))
  const rotation = rotationFor(spw)
  const idx = sessionIndexInWeek(day, weekdays)
  // rest day (idx -1) shouldn't reach a session build; fall back to full body.
  const split = idx >= 0 ? rotation[idx % rotation.length] : 'full_body'
  return {
    split,
    muscles: new Set(SPLIT_MUSCLES[split]),
    patterns: new Set(ALLOWED_PATTERNS[split]),
    requiredPatterns: REQUIRED_PATTERNS[split],
    frequency: muscleFrequency(spw),
    sessionsPerWeek: spw,
    rotation,
    indexInWeek: idx,
  }
}

// Human label for a split slug ('full_body' → 'Full body').
export function splitLabel(s) {
  if (!s) return '—'
  const t = s.replace(/_/g, ' ')
  return t.charAt(0).toUpperCase() + t.slice(1)
}
