import React from 'react'
import Svg, { Path, Ellipse, G, Defs, LinearGradient, Stop } from 'react-native-svg'

// ============================================================
// Anatomical muscle figure (original art, 100×212 canvas, centred x=50).
// `c` = central muscle (drawn once); `l` = lateral (drawn left + mirrored
// across x=50). A subtle full-body base sits behind so the silhouette
// always reads as a human; the queried muscle group lights up in `color`.
// ============================================================

const VB_W = 100, VB_H = 212

// Faint full-body base (head handled separately).
const BASE_FRONT = [
  // torso
  'M37 39 Q50 35 63 39 Q66 52 63 70 Q61 86 57 100 Q50 105 43 100 Q39 86 37 70 Q34 52 37 39 Z',
  // upper + lower arms (lateral)
  { l: 'M38 41 Q28 44 25 57 Q22 74 24 92 Q25 104 29 112 Q33 112 34 104 Q33 90 35 74 Q37 58 41 50 Z' },
  // legs (lateral)
  { l: 'M43 100 Q38 128 40 158 Q41 180 43 198 Q47 200 50 198 L50 150 Q51 124 50 104 Q47 100 43 100 Z' },
]
const BASE_BACK = BASE_FRONT

// Front muscle bellies.
const FRONT = {
  trap: { c: 'M50 33 Q43 34 40 40 Q47 41 50 39 Q53 41 60 40 Q57 34 50 33 Z' },
  delt: { l: 'M41 41 Q30 42 26 54 Q33 59 41 51 Q45 45 41 41 Z' },
  pec: { l: 'M49 44 Q38 42 34 51 Q33 61 42 64 Q49 63 49 54 Z' },
  biceps: { l: 'M29 56 Q25 68 28 82 Q34 82 35 69 Q36 59 29 56 Z' },
  forearm: { l: 'M27 84 Q24 97 27 110 Q32 110 34 98 Q35 88 27 84 Z' },
  abs: { c: 'M44 65 Q50 63 56 65 L55 96 Q50 100 45 96 Z', detail: ['M50 65 L50 96', 'M44 74 L56 74', 'M44 83 L56 83'] },
  oblique: { l: 'M44 67 Q39 78 43 93 Q46 91 46 78 L46 67 Z' },
  quad: { l: 'M43 102 Q35 120 38 144 Q39 152 43 153 Q48 152 48 132 L49 106 Q47 102 43 102 Z' },
  shin: { l: 'M42 156 Q38 174 41 197 Q45 198 46 178 L47 158 Q45 156 42 156 Z' },
}

// Back muscle bellies.
const BACK = {
  trap: { c: 'M50 33 L40 41 Q37 55 48 66 L50 69 L52 66 Q63 55 60 41 Z' },
  delt: { l: 'M41 41 Q30 42 26 54 Q33 59 41 51 Q45 45 41 41 Z' },
  triceps: { l: 'M29 55 Q25 68 28 83 Q34 83 35 69 Q36 58 29 55 Z' },
  forearm: { l: 'M27 85 Q24 98 27 111 Q32 111 34 99 Q35 89 27 85 Z' },
  lat: { l: 'M49 49 Q37 52 36 70 Q38 86 49 80 L49 51 Z' },
  lowerback: { c: 'M45 82 Q50 80 55 82 L54 101 Q50 105 46 101 Z' },
  glute: { l: 'M49 100 Q37 100 35 115 Q39 130 49 125 Z' },
  ham: { l: 'M43 127 Q37 148 40 170 Q46 170 48 150 L49 131 Q47 127 43 127 Z' },
  calf: { l: 'M42 172 Q37 185 41 198 Q46 198 47 184 L48 174 Q45 172 42 172 Z' },
}

const ORDER_FRONT = ['trap', 'delt', 'pec', 'biceps', 'forearm', 'oblique', 'abs', 'quad', 'shin']
const ORDER_BACK = ['trap', 'delt', 'triceps', 'lat', 'forearm', 'lowerback', 'glute', 'ham', 'calf']

// Which view + muscles light up for each muscle-readiness group (by index).
export const MUSCLE_VIEW_CFG = [
  { view: 'front', on: ['pec', 'delt', 'biceps'] },
  { view: 'back', on: ['trap', 'lat', 'triceps'] },
  { view: 'back', on: ['lowerback'] },
  { view: 'back', on: ['glute', 'ham'] },
  { view: 'front', on: ['quad'] },
]

const BASE_FILL = 'rgba(255,255,255,0.045)'
const BASE_STROKE = 'rgba(255,255,255,0.12)'
const NEU_FILL = 'rgba(255,255,255,0.07)'
const NEU_STROKE = 'rgba(255,255,255,0.2)'

function renderShape(d, key, style, mirror) {
  const el = <Path d={d} strokeLinejoin="round" {...style} />
  if (!mirror) return React.cloneElement(el, { key })
  return <G key={key} transform="translate(100,0) scale(-1,1)">{el}</G>
}

export default function MuscleFigure({ view = 'front', on = [], color = '#7ad0ee', height = 132 }) {
  const art = view === 'front' ? FRONT : BACK
  const base = view === 'front' ? BASE_FRONT : BASE_BACK
  const order = view === 'front' ? ORDER_FRONT : ORDER_BACK
  const width = (height * VB_W) / VB_H
  const gid = `lit_${view}_${color.replace(/[^a-z0-9]/gi, '')}`

  const baseStyle = { fill: BASE_FILL, stroke: BASE_STROKE, strokeWidth: 1 }
  const neuStyle = { fill: NEU_FILL, stroke: NEU_STROKE, strokeWidth: 0.9 }
  const litStyle = { fill: `url(#${gid})`, stroke: color, strokeWidth: 1, strokeOpacity: 0.95 }

  // Base body (behind everything) for cohesion.
  const baseEls = []
  base.forEach((b, i) => {
    if (typeof b === 'string') baseEls.push(renderShape(b, 'bc' + i, baseStyle, false))
    else { baseEls.push(renderShape(b.l, 'bl' + i, baseStyle, false)); baseEls.push(renderShape(b.l, 'br' + i, baseStyle, true)) }
  })

  // Muscle bellies — neutral first, lit drawn last so they sit on top.
  const neuEls = []
  const litEls = []
  const detailEls = []
  order.forEach((region) => {
    const p = art[region]; if (!p) return
    const lit = on.indexOf(region) >= 0
    const style = lit ? litStyle : neuStyle
    const bucket = lit ? litEls : neuEls
    if (p.c) bucket.push(renderShape(p.c, region + 'c', style, false))
    if (p.l) { bucket.push(renderShape(p.l, region + 'l', style, false)); bucket.push(renderShape(p.l, region + 'r', style, true)) }
    if (p.detail) {
      const dStyle = { fill: 'none', stroke: lit ? 'rgba(4,16,31,0.45)' : 'rgba(255,255,255,0.14)', strokeWidth: 0.8, strokeLinecap: 'round' }
      p.detail.forEach((d, j) => detailEls.push(renderShape(d, region + 'd' + j, dStyle, false)))
    }
  })

  return (
    <Svg width={width} height={height} viewBox={`0 0 ${VB_W} ${VB_H}`}>
      <Defs>
        <LinearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0%" stopColor="#ffffff" stopOpacity="0.4" />
          <Stop offset="22%" stopColor={color} stopOpacity="0.98" />
          <Stop offset="100%" stopColor={color} stopOpacity="0.78" />
        </LinearGradient>
      </Defs>
      {/* head + neck */}
      <Ellipse cx={50} cy={16} rx={8.5} ry={10.5} fill={BASE_FILL} stroke={BASE_STROKE} strokeWidth={1} />
      <Path d="M44 27 L56 27 L57 37 Q50 40 43 37 Z" fill={BASE_FILL} stroke={BASE_STROKE} strokeWidth={1} strokeLinejoin="round" />
      {baseEls}
      {neuEls}
      {litEls}
      {detailEls}
    </Svg>
  )
}
