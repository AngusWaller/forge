import { c } from './theme'

// Exercise catalogue for today's session (Lower Power, Bridge W3 D1).
export const EXS = [
  { name: 'Pause High Bar Squat', section: 'Legs', last: { date: '12 Jun', reps: 3, weight: 100, rpe: 8 }, total: '15–20', repsRange: '4–6', rest: 180, top: 120, sets: 5, startW: 105, startR: 5 },
  { name: 'Romanian Deadlift', section: 'Legs', last: { date: '12 Jun', reps: 6, weight: 110, rpe: 7 }, total: '18–24', repsRange: '6–8', rest: 150, top: 130, sets: 3, startW: 115, startR: 6 },
  { name: 'Weighted Pull-up', section: 'Arms', last: { date: '10 Jun', reps: 5, weight: 20, rpe: 8 }, total: '16–20', repsRange: '4–6', rest: 150, top: 25, sets: 4, startW: 20, startR: 5 },
  { name: 'DB Cuban Press', section: 'Arms', last: { date: '10 Jun', reps: 12, weight: 12, rpe: 7 }, total: '30–36', repsRange: '10–12', rest: 90, top: 16, sets: 3, startW: 12, startR: 10 },
  { name: 'Hanging Leg Raise', section: 'Core', last: { date: '10 Jun', reps: 12, weight: 0, rpe: 7 }, total: '30–40', repsRange: '10–15', rest: 90, top: 0, sets: 3, startW: 0, startR: 12 },
]

// Readiness trace across the 120-day block (last value replaced by live readiness).
export const VALS = [19, 21, 22, 20, 17, 23, 24, 25, 22, 18, 24, 26, 25, 21, 16, 22, 25, 27, 24, 19, 23, 26, 25, 20, 22, 25, 27, 24]

// Logged sessions across the block (chronological). Volume = total kg lifted that day.
export const SESSIONS = [
  { day: 4, date: '25 Apr', phase: 'Hypertrophy', color: '#4b8fe0', volume: 6200, dur: 58, readiness: 19, sets: 18, topSet: '92.5 kg × 6', avgRpe: 7.5 },
  { day: 8, date: '29 Apr', phase: 'Hypertrophy', color: '#4b8fe0', volume: 6850, dur: 61, readiness: 21, sets: 19, topSet: '95 kg × 6', avgRpe: 7.6 },
  { day: 12, date: '03 May', phase: 'Hypertrophy', color: '#4b8fe0', volume: 7300, dur: 64, readiness: 22, sets: 20, topSet: '97.5 kg × 5', avgRpe: 7.8 },
  { day: 16, date: '07 May', phase: 'Hypertrophy', color: '#4b8fe0', volume: 6950, dur: 60, readiness: 20, sets: 18, topSet: '95 kg × 6', avgRpe: 7.4 },
  { day: 20, date: '11 May', phase: 'Hypertrophy', color: '#4b8fe0', volume: 7700, dur: 66, readiness: 17, sets: 21, topSet: '100 kg × 5', avgRpe: 8.2 },
  { day: 24, date: '15 May', phase: 'Hypertrophy', color: '#4b8fe0', volume: 8150, dur: 68, readiness: 23, sets: 22, topSet: '102.5 kg × 5', avgRpe: 8.0 },
  { day: 28, date: '19 May', phase: 'Hypertrophy', color: '#4b8fe0', volume: 8500, dur: 70, readiness: 24, sets: 22, topSet: '105 kg × 5', avgRpe: 8.1 },
  { day: 32, date: '23 May', phase: 'Hypertrophy', color: '#4b8fe0', volume: 8800, dur: 71, readiness: 25, sets: 23, topSet: '107.5 kg × 4', avgRpe: 8.3 },
  { day: 36, date: '27 May', phase: 'Hypertrophy', color: '#4b8fe0', volume: 8550, dur: 69, readiness: 22, sets: 22, topSet: '105 kg × 5', avgRpe: 8.0 },
  { day: 40, date: '31 May', phase: 'Hypertrophy', color: '#4b8fe0', volume: 9250, dur: 72, readiness: 18, sets: 24, topSet: '110 kg × 4', avgRpe: 8.6 },
  { day: 43, date: '03 Jun', phase: 'Bridge', color: '#2dd4bf', volume: 8400, dur: 64, readiness: 24, sets: 19, topSet: '105 kg × 5', avgRpe: 7.7 },
  { day: 46, date: '06 Jun', phase: 'Bridge', color: '#2dd4bf', volume: 9600, dur: 70, readiness: 26, sets: 21, topSet: '112.5 kg × 4', avgRpe: 8.1 },
  { day: 49, date: '09 Jun', phase: 'Bridge', color: '#2dd4bf', volume: 10100, dur: 73, readiness: 25, sets: 22, topSet: '115 kg × 3', avgRpe: 8.4 },
  { day: 52, date: '12 Jun', phase: 'Bridge', color: '#2dd4bf', volume: 10500, dur: 74, readiness: 21, sets: 22, topSet: '117.5 kg × 3', avgRpe: 8.7 },
  { day: 55, date: '15 Jun', phase: 'Bridge', color: '#2dd4bf', volume: 10850, dur: 75, readiness: 24, sets: 23, topSet: '120 kg × 3', avgRpe: 8.5 },
]

export const PHASE_DEFS = [
  ['Hypertrophy', 'Hyp', 0, 42, '#4b8fe0'],
  ['Bridge', 'Bridge', 42, 63, '#2dd4bf'],
  ['Strength', 'Str', 63, 91, '#f59e0b'],
  ['Peaking', 'Peak', 91, 120, '#f43f5e'],
]

export const LEGEND = [
  { label: 'Hypertrophy', color: '#4b8fe0' },
  { label: 'Bridge', color: '#2dd4bf' },
  { label: 'Strength', color: '#f59e0b' },
  { label: 'Peaking', color: '#f43f5e' },
]

export const SECTION_COLOR = { Legs: c.brandCyan, Arms: c.brandMint, Core: c.brandAmber }

export function rdMeta(v) {
  if (v >= 24) return { label: 'Primed', color: c.brandMint, bg: 'rgba(122,223,176,0.16)', border: 'rgba(122,223,176,0.45)' }
  if (v >= 17) return { label: 'Steady', color: c.brandCyan, bg: 'rgba(122,208,238,0.16)', border: 'rgba(122,208,238,0.45)' }
  return { label: 'Fatigued', color: c.brandCoral, bg: 'rgba(240,143,110,0.16)', border: 'rgba(240,143,110,0.45)' }
}

// Plate maths (per side). base = bar/anchor weight already on the bar.
export function plates(w, base) {
  let add = Math.max(0, Math.round((w - base) / 1.25) * 1.25)
  const out = []
  ;[20, 10, 5, 2.5, 1.25].forEach((p) => {
    const n = Math.floor(add / p + 1e-9)
    if (n > 0) { out.push(n + ' × ' + p); add = +(add - n * p).toFixed(2) }
  })
  return out.length ? out.join('   ') : 'no plates'
}

const PLATE_SPEC = {
  20: { bg: '#4b8fe0', fg: '#fff', h: 38, wpx: 21 },
  10: { bg: '#2dd4bf', fg: '#04101f', h: 32, wpx: 19 },
  5: { bg: '#e8eef5', fg: '#04101f', h: 26, wpx: 17 },
  2.5: { bg: '#f08f6e', fg: '#04101f', h: 21, wpx: 15 },
  1.25: { bg: '#fcd34d', fg: '#04101f', h: 17, wpx: 14 },
}

export function plateChips(w, base) {
  let add = Math.max(0, Math.round((w - base) / 1.25) * 1.25)
  const out = []
  ;[20, 10, 5, 2.5, 1.25].forEach((p) => {
    let n = Math.floor(add / p + 1e-9)
    while (n-- > 0) out.push({ kg: p, label: p === 1.25 ? '1.25' : '' + p, ...PLATE_SPEC[p] })
    add = +(add - Math.floor(add / p + 1e-9) * p).toFixed(2)
  })
  return out
}

// Derived "exercises" for an expanded historical session card.
export function exercisesFor(ss) {
  const sm = parseFloat(ss.topSet) || 100
  const sets = [5, 3, 4, 3, 3]
  let extra = Math.max(0, ss.sets - 18)
  for (let j = 0; extra > 0; j = (j + 1) % 5) { sets[j]++; extra-- }
  const rpeOff = [0, -0.5, 0.4, -1, -1.2]
  return EXS.map((ex, i) => {
    let maxStr
    if (i === 0) maxStr = sm + ' kg'
    else if (i === 1) maxStr = Math.round((sm * 1.08) / 2.5) * 2.5 + ' kg'
    else if (i === 2) maxStr = '+' + Math.round((sm * 0.2) / 2.5) * 2.5 + ' kg'
    else if (i === 3) maxStr = Math.round((sm * 0.12) / 2) * 2 + ' kg'
    else maxStr = 'BW'
    const rpe = Math.max(5, Math.min(10, ss.avgRpe + rpeOff[i]))
    return { name: ex.name, dot: SECTION_COLOR[ex.section] || c.brandCyan, sub: sets[i] + ' sets × ' + maxStr, rpe: 'RPE ' + rpe.toFixed(1) }
  })
}

export function buildSession(active) {
  return {
    active: !!active,
    startedAt: active ? Date.now() : null,
    exercises: EXS.map((ex) => ({
      name: ex.name, section: ex.section, last: ex.last, total: ex.total, repsRange: ex.repsRange,
      rest: ex.rest, top: ex.top, startW: ex.startW, startR: ex.startR, baseSets: ex.sets,
      sets: Array.from({ length: ex.sets }, () => ({ weight: ex.startW, reps: ex.startR, rpe: 8, done: false, open: false })),
    })),
  }
}
