import React, { useEffect, useRef, useMemo, useState } from 'react'
import { View, Text, Pressable, Animated, Dimensions, Easing, StyleSheet } from 'react-native'
import Svg, { Path, Line, Circle, Rect, G, Ellipse, Defs, LinearGradient as SvgGrad, Stop, Text as SvgText } from 'react-native-svg'
import { c, tnum } from '../theme'
import { buildProgram, liftFactor } from '../program'
import EChart from './EChart'

// Distinct, bright neutral for the intensity line (won't clash with phase hues).
export const INTENSITY_COLOR = '#e3eaf4'
// The two MRV ceilings, plotted as distinct series so short- vs long-period can
// be told apart: SYSTEMIC usable MRV (warm caution-red, the eroded active limit)
// and MICROCYCLE MRV (cool blue, the fresh weekly ceiling). Gap between = debt.
export const MRV_COLOR = '#f0876e'
export const MICRO_MRV_COLOR = '#7ec8f2'
export const CAPACITY_COLOR = 'rgba(240,135,110,0.4)' // legacy (unused)
export const MEV_COLOR = '#8fa6c4'
// Strength state (right %-axis, as % of the cycle ceiling): expressible 1RM
// (what you can lift today — dips under fatigue, peaks at the taper) and the
// underlying potential (the saturating ceiling approach — diminishing returns).
export const STRENGTH_COLOR = '#5fd0a0'
export const POTENTIAL_COLOR = '#b9e6cf'
// The (tissue-raised) strength ceiling — climbs as hypertrophy banks tissue; potential P chases it.
export const CEILING_COLOR = '#e7c46b'
// Slow (neural/connective) fatigue trace — the lingering component, default-hidden on the load view.
export const SLOW_FAT_COLOR = '#c2708f'
// Heavy-exposures currency (top sets / lift) — distinct violet.
export const EXPOSURE_COLOR = '#a78bfa'

// Content width inside a screen-padded card (screen pad 18 + card pad 18, both sides).
export const CARD_INNER = Dimensions.get('window').width - 72
// Full card width (screen pad 18 both sides) — for full-bleed art inside a card.
export const SCREEN_CARD = Dimensions.get('window').width - 36

// hex (#rrggbb) → rgba string at the given alpha (for ghost/outlined bars).
function withAlpha(hex, a) {
  const h = hex.replace('#', '')
  const r = parseInt(h.slice(0, 2), 16), g = parseInt(h.slice(2, 4), 16), b = parseInt(h.slice(4, 6), 16)
  return `rgba(${r},${g},${b},${a})`
}

// Rounded-top bar path.
function barPath(x, baseY, topY, bw, r) {
  r = Math.min(bw / 2, r)
  return `M${x.toFixed(1)} ${baseY.toFixed(1)} V ${(topY + r).toFixed(1)} Q ${x.toFixed(1)} ${topY.toFixed(1)} ${(x + r).toFixed(1)} ${topY.toFixed(1)} H ${(x + bw - r).toFixed(1)} Q ${(x + bw).toFixed(1)} ${topY.toFixed(1)} ${(x + bw).toFixed(1)} ${(topY + r).toFixed(1)} V ${baseY.toFixed(1)} Z`
}

// Scale a viewBox-space chart to the available pixel width, preserving aspect.
function Chart({ vbW, vbH, width = CARD_INNER, children }) {
  return (
    <Svg width={width} height={(width * vbH) / vbW} viewBox={`0 0 ${vbW} ${vbH}`}>
      {children}
    </Svg>
  )
}

// ─── Program chart (Apache ECharts) ───
// One bar PER WEEK. `volumeModel` switches which currency the bars express:
//   'load'        — weekly training LOAD (fatigue), the conserved currency —
//                   phases sit in one band; capacity + usable-MRV lines overlaid
//                   (the gap between them is systemic fatigue debt). DEFAULT.
//   'hypertrophy' — sets/muscle, with the MEV→MRV band (collapses with intensity)
//   'exposures'   — top sets/lift (heavy exposures), with a neural ceiling
// In every mode a dotted INTENSITY line sits on the right % axis, with a dashed
// "today" marker + intensity readout.
function buildProgramOption({ cd, lift, big, program, volumeModel = 'load', hidden = {} }) {
  const prog = program || buildProgram()
  const bars = prog.bars
  const r1 = (x) => Math.round(x * 10) / 10
  // Per-week lifecycle relative to today (cd). A week i spans days (i*7, (i+1)*7]:
  //   done    → already trained  → solid phase fill
  //   current → the in-progress week → solid fill + bright cyan ring (matches the "today" marker)
  //   future  → not started yet → outlined "ghost" bar: faint fill + phase-colour border
  const NOW_RING = '#7ad0ee' // brandCyan — same hue as the dashed today markLine
  const weekStatus = (i) => (cd > (i + 1) * 7 ? 'done' : cd > i * 7 ? 'current' : 'future')

  const intensityAtDay = (day) => {
    let v = prog.intensity[0].value, best = Infinity
    prog.intensity.forEach((p) => { const d = Math.abs(p.day - day); if (d < best) { best = d; v = p.value } })
    return v
  }

  const phaseCats = bars.map((b) => b.phase)
  const barOf = (val, i) => {
    const v = r1(val * liftFactor(lift, i)), base = bars[i].color, st = weekStatus(i)
    if (st === 'current') return { value: v, itemStyle: { color: base, opacity: 1, borderColor: NOW_RING, borderWidth: big ? 2.4 : 2 } }
    if (st === 'done') return { value: v, itemStyle: { color: base, opacity: 0.92 } }
    return { value: v, itemStyle: { color: withAlpha(base, 0.5), borderColor: withAlpha(base, 0.5), borderWidth: 1.3 } } // future = filled (0.5) + border
  }
  const loadData = bars.map((b, i) => barOf(b.load, i))
  const loadCapData = bars.map((b) => r1(b.loadCapacity))     // weekly capacity (load)
  const loadUsableData = bars.map((b) => r1(b.loadUsable))    // usable = capacity − fatigue (load)
  const slowFatData = bars.map((b) => r1(b.fatigueSlow != null ? b.fatigueSlow : 0)) // slow (neural/connective) trace
  const volData = bars.map((b, i) => barOf(b.sets, i))
  const expBarData = bars.map((b, i) => barOf(b.exposures, i))
  const expLineData = bars.map((b) => r1(b.exposures))
  const mevData = bars.map((b) => r1(b.mev))
  const usableData = bars.map((b) => r1(b.usableMRV)) // systemic MRV (baseline − debt), sets
  const capacityData = bars.map((b) => r1(b.microMRV)) // microcycle MRV (weekly baseline), sets
  const intData = bars.map((b) => Math.round(intensityAtDay(b.day) * 100))
  const strengthData = bars.map((b) => r1(b.strengthPct))   // expressible 1RM, % of genetic ceiling
  const potentialData = bars.map((b) => r1(b.potentialPct)) // strength potential, % of genetic ceiling
  const ceilingData = bars.map((b) => r1(b.ceilingPct != null ? b.ceilingPct : 100)) // tissue-raised ceiling, % of Cmax
  const rirData = bars.map((b) => b.rir)
  const setsMax = Math.ceil((prog.maxMrv || 20) * 1.12)
  const loadMax = Math.ceil((prog.maxLoad || 80) * 1.1)
  const expMax = Math.ceil((prog.maxExposures || 9) * 1.25)

  let todayIdx = 0, best = Infinity
  bars.forEach((b, i) => { const d = Math.abs(b.day - cd); if (d < best) { best = d; todayIdx = i } })
  const todayInt = intData[todayIdx]

  const axisLabelColor = 'rgba(227,234,244,0.45)'
  const isLoad = volumeModel === 'load'
  const isExp = volumeModel === 'exposures'
  const leftMax = isExp ? expMax : isLoad ? loadMax : setsMax
  const leftName = isExp ? 'top sets' : isLoad ? 'load' : 'sets'

  const todayMarkLine = {
    silent: true, symbol: 'none',
    lineStyle: { color: 'rgba(122,208,238,0.55)', type: 'dashed', width: 1 },
    data: [{ xAxis: todayIdx }], label: { show: false },
  }
  const intensitySeries = {
    // linear (not spline) so the weekly wave — humps, deload troughs, realization descent —
    // renders instead of being averaged away by smoothing.
    type: 'line', name: 'Intensity', data: intData, yAxisIndex: 1,
    smooth: false, symbol: 'none', z: 4, color: INTENSITY_COLOR,
    lineStyle: { color: INTENSITY_COLOR, width: big ? 2.6 : 2.2, type: 'dotted' },
    markPoint: {
      symbol: 'circle', symbolSize: big ? 9 : 7,
      data: [{ coord: [todayIdx, todayInt], itemStyle: { color: INTENSITY_COLOR } }],
      label: { show: true, formatter: `${todayInt}%`, position: 'top', color: INTENSITY_COLOR, fontSize: big ? 11 : 10, fontWeight: 'bold' },
    },
  }

  // The two MRV ceilings as distinct series. MICROCYCLE = the fresh weekly ceiling
  // (cool, dotted); SYSTEMIC = the usable limit eroded by the fatigue trace (warm,
  // dashed). The gap between them at any week IS the current fatigue.
  const microMrvLine = (data) => ({ type: 'line', name: 'Micro MRV', data, yAxisIndex: 0, symbol: 'none', z: 2, color: MICRO_MRV_COLOR, lineStyle: { color: MICRO_MRV_COLOR, width: 1.5, type: 'dotted' } })
  const sysMrvLine = (data) => ({ type: 'line', name: 'Systemic MRV', data, yAxisIndex: 0, symbol: 'none', z: 3, color: MRV_COLOR, lineStyle: { color: MRV_COLOR, width: 1.9, type: 'dashed', opacity: 0.98 } })

  // strength state on the right %-axis: expressible 1RM (bright) + potential (faint).
  // gap between them = fatigue masking; both as % of the cycle ceiling.
  const strengthSeries = { type: 'line', name: 'Strength', data: strengthData, yAxisIndex: 1, smooth: true, symbol: 'none', z: 4, color: STRENGTH_COLOR, lineStyle: { color: STRENGTH_COLOR, width: big ? 2.4 : 2 } }
  const potentialSeries = { type: 'line', name: 'Potential', data: potentialData, yAxisIndex: 1, smooth: true, symbol: 'none', z: 3, color: POTENTIAL_COLOR, lineStyle: { color: POTENTIAL_COLOR, width: 1.3, type: 'dashed', opacity: 0.85 } }
  // the tissue-raised ceiling P is chasing — rises through hypertrophy as tissue banks
  const ceilingSeries = { type: 'line', name: 'Ceiling', data: ceilingData, yAxisIndex: 1, smooth: true, symbol: 'none', z: 2, color: CEILING_COLOR, lineStyle: { color: CEILING_COLOR, width: 1.2, type: 'dotted', opacity: 0.8 } }

  // neutral marker for the (phase-coloured) bar series
  const NEUTRAL_BAR = 'rgba(174,191,212,0.9)'
  const barLegendStyle = { color: NEUTRAL_BAR }

  // Build [series, legend-colour] pairs, then split into the echarts series array
  // (omitting hidden series) and the chip legend rendered BELOW the graph.
  const defs = []
  const add = (s, color) => defs.push({ name: s.name, color, series: s })
  if (isLoad) {
    add({ type: 'bar', name: 'Training load', data: loadData, yAxisIndex: 0, barWidth: '64%', z: 1, itemStyle: barLegendStyle, markLine: todayMarkLine }, NEUTRAL_BAR)
    add(microMrvLine(loadCapData), MICRO_MRV_COLOR)
    add(sysMrvLine(loadUsableData), MRV_COLOR)
    // slow (neural/connective) fatigue trace — decomposes the systemic-MRV gap; default-hidden
    add({ type: 'line', name: 'Slow fatigue', data: slowFatData, yAxisIndex: 0, symbol: 'none', z: 2, color: SLOW_FAT_COLOR, lineStyle: { color: SLOW_FAT_COLOR, width: 1.3, type: 'dotted', opacity: 0.85 } }, SLOW_FAT_COLOR)
  } else if (isExp) {
    add({ type: 'bar', name: 'Heavy exposures', data: expBarData, yAxisIndex: 0, barWidth: '62%', z: 1, itemStyle: barLegendStyle, markLine: todayMarkLine }, EXPOSURE_COLOR)
  } else {
    add({ type: 'bar', name: 'Hypertrophy volume', data: volData, yAxisIndex: 0, barWidth: '62%', z: 1, itemStyle: barLegendStyle, markLine: todayMarkLine }, NEUTRAL_BAR)
    if (volumeModel === 'hypertrophy') {
      add(microMrvLine(capacityData), MICRO_MRV_COLOR)
      add(sysMrvLine(usableData), MRV_COLOR)
      add({ type: 'line', name: 'MEV', data: mevData, yAxisIndex: 0, symbol: 'none', z: 2, lineStyle: { color: MEV_COLOR, width: 1.4, type: 'dashed', opacity: 0.9 } }, MEV_COLOR)
    } else { // legacy 'both' — overlay heavy-exposures line (shares the sets axis)
      add({ type: 'line', name: 'Heavy exposures', data: expLineData, yAxisIndex: 0, smooth: true, symbol: 'none', z: 3, lineStyle: { color: EXPOSURE_COLOR, width: big ? 2.6 : 2.2 } }, EXPOSURE_COLOR)
    }
  }
  add(intensitySeries, INTENSITY_COLOR)
  // strength state (rising ceiling ← potential ← expressible 1RM) overlays the load & sets views
  if (!isExp) { add(ceilingSeries, CEILING_COLOR); add(potentialSeries, POTENTIAL_COLOR); add(strengthSeries, STRENGTH_COLOR) }

  const legend = defs.map((d) => ({ name: d.name, color: d.color, hidden: !!hidden[d.name] }))
  const series = defs.filter((d) => !hidden[d.name]).map((d) => d.series)

  const option = {
    animation: false,
    backgroundColor: 'transparent',
    // No in-chart legend — series are toggled from RN chips rendered below the
    // chart (see ProgramChart); `hidden` simply omits a series here.
    grid: { left: 26, right: 30, top: 14, bottom: 6, containLabel: false },
    tooltip: {
      trigger: 'axis',
      // The native renderer has no DOM, so echarts draws the tooltip itself in
      // richText mode — HTML/`<br/>` doesn't render here. Lines are `\n`-joined and
      // styled via the `rich` map below (phase-coloured header + label/value cols).
      renderMode: 'richText',
      backgroundColor: 'rgba(6,22,56,0.94)', borderColor: 'rgba(255,255,255,0.16)', borderWidth: 1,
      padding: [9, 11],
      axisPointer: { type: 'line', lineStyle: { color: 'rgba(255,255,255,0.25)' } },
      textStyle: {
        color: '#e8eef5', fontSize: 11,
        rich: {
          // header coloured to match the phase's bars
          Bridge: { color: '#2dd4bf', fontSize: 12.5, fontWeight: 'bold', lineHeight: 20 },
          Hypertrophy: { color: '#4b8fe0', fontSize: 12.5, fontWeight: 'bold', lineHeight: 20 },
          Strength: { color: '#f59e0b', fontSize: 12.5, fontWeight: 'bold', lineHeight: 20 },
          Peaking: { color: '#f43f5e', fontSize: 12.5, fontWeight: 'bold', lineHeight: 20 },
          title: { color: '#ffffff', fontSize: 12.5, fontWeight: 'bold', lineHeight: 20 },
          // wuba's richText ignores per-segment `width`, so columns are aligned with
          // a plain-space gap baked into the formatter rather than a width column.
          lbl: { color: 'rgba(227,234,244,0.55)', fontSize: 10, lineHeight: 16 },
          val: { color: '#e8eef5', fontSize: 11, fontWeight: 'bold', lineHeight: 16 },
        },
      },
      formatter: (ps) => {
        const p0 = Array.isArray(ps) ? ps[0] : ps
        const idx = p0 ? p0.dataIndex : 0
        const b = bars[idx]
        if (!b) return ''
        const ph = b.phase
        const key = (ph === 'Bridge' || ph === 'Hypertrophy' || ph === 'Strength' || ph === 'Peaking') ? ph : 'title'
        const stage = b.deload ? 'Deload' : 'Build'
        const vol = isExp ? `${r1(b.exposures)} top sets / lift`
          : isLoad ? `${r1(b.load)} load`
            : `${r1(b.sets)} sets / muscle`
        const rir = rirData[idx]
        const lines = [
          `{${key}|Week ${idx + 1} · ${ph} · ${stage}}`,
          `{lbl|Volume}   {val|${vol}}`,
          `{lbl|Intensity}   {val|${intData[idx]}% 1RM · RIR ${rir != null ? rir.toFixed(1) : '–'}}`,
        ]
        if (!isExp && strengthData[idx] != null) lines.push(`{lbl|Strength}   {val|${r1(strengthData[idx])}% of ceiling}`)
        return lines.join('\n')
      },
    },
    xAxis: {
      type: 'category', data: phaseCats, boundaryGap: true,
      axisLine: { show: false }, axisTick: { show: false }, axisLabel: { show: false }, splitLine: { show: false },
    },
    yAxis: [
      {
        type: 'value', min: 0, max: leftMax, position: 'left',
        axisLabel: { color: axisLabelColor, fontSize: 9, showMinLabel: false, margin: 4 },
        splitLine: { show: false }, axisLine: { show: false }, axisTick: { show: false },
        name: leftName, nameTextStyle: { color: axisLabelColor, fontSize: 8, align: 'left' }, nameGap: 6,
      },
      {
        type: 'value', min: 0, max: 100, position: 'right',
        axisLabel: { formatter: '{value}%', color: axisLabelColor, fontSize: 9, showMinLabel: false },
        splitLine: { show: false }, axisLine: { show: false }, axisTick: { show: false },
      },
    ],
    series,
  }
  return { option, legend }
}

// Static legend OUTSIDE the chart = phase colours only (the bar categories). The
// data series now live in the tappable chips below the chart (ProgramChart).
// `volumeModel` is kept in the signature for call-site compatibility.
export function programLegend(base, volumeModel = 'load') {
  return [...base]
}

export function ProgramChart({ cd, lift = 'all', big = false, program, volumeModel = 'load' }) {
  const width = CARD_INNER
  const height = big ? 210 : 165
  // Which data series are hidden (toggled from the chips below the graph).
  // Slow-fatigue starts hidden — it's a debug decomposition, and the chart is already busy.
  const [hidden, setHidden] = useState({ 'Slow fatigue': true })
  const { option, legend } = useMemo(
    () => buildProgramOption({ cd, lift, big, program, volumeModel, hidden }),
    [cd, lift, big, program, volumeModel, hidden]
  )
  const toggle = (name) => setHidden((h) => ({ ...h, [name]: !h[name] }))
  return (
    <View>
      {/* fixed-height wrapper so the WebView sizes correctly even outside a ScrollView */}
      <View style={{ height }}>
        <EChart option={option} width={width} height={height} />
      </View>
      <View style={styles.legendRow}>
        {legend.map((s) => (
          <Pressable key={s.name} onPress={() => toggle(s.name)} hitSlop={6} style={({ pressed }) => [styles.legendChip, { opacity: pressed ? 0.55 : 1 }]}>
            <View style={[styles.legendDot, { backgroundColor: s.color }, s.hidden && styles.legendDotOff]} />
            <Text style={[styles.legendTxt, s.hidden && styles.legendTxtOff]}>{s.name}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  )
}

// ─── Training-load volume bar chart (with smoothed progress line + projection) ───
export function VolumeChart({ sessions = [] }) {
  const S = sessions || []
  const W = 322, H = 214, padX = 6, padT = 14, padB = 30
  const plotH = H - padT - padB, baseY = padT + plotH
  // need at least two sessions to draw a trend — otherwise an empty state
  if (S.length < 2) {
    const grid0 = [0.33, 0.66, 1].map((f) => baseY - f * plotH)
    return (
      <Chart vbW={W} vbH={H}>
        {grid0.map((gy, i) => <Line key={'g' + i} x1={padX} x2={W - padX} y1={gy} y2={gy} stroke="rgba(255,255,255,0.05)" strokeWidth={1} />)}
        <Line x1={padX} x2={W - padX} y1={baseY} y2={baseY} stroke="rgba(255,255,255,0.12)" strokeWidth={1} />
        <SvgText x={W / 2} y={baseY - plotH / 2} textAnchor="middle" fill="rgba(255,255,255,0.4)" fontSize={11}>Log a couple of sessions to see your training load</SvgText>
      </Chart>
    )
  }
  const maxV = Math.max(...S.map((s) => s.volume)) * 1.08
  const n = S.length
  const slot = (W - 2 * padX) / n, bw = Math.max(4, slot * 0.6)
  const bars = S.map((s, i) => {
    const bh = Math.max(2, (s.volume / maxV) * plotH)
    const x = padX + slot * i + (slot - bw) / 2
    return { d: barPath(x, baseY, baseY - bh, bw, 2.6), color: s.color }
  })
  const ema = []; let prev = S[0].volume; const a = 0.45
  S.forEach((s) => { prev = a * s.volume + (1 - a) * prev; ema.push(prev) })
  const pts = ema.map((v, i) => ({ x: padX + slot * i + slot / 2, y: baseY - (v / maxV) * plotH }))
  const smooth = (p) => {
    if (p.length < 2) return ''
    let d = 'M' + p[0].x.toFixed(1) + ' ' + p[0].y.toFixed(1)
    for (let i = 0; i < p.length - 1; i++) {
      const p0 = p[i - 1] || p[i], p1 = p[i], p2 = p[i + 1], p3 = p[i + 2] || p2
      const c1x = p1.x + (p2.x - p0.x) / 6, c1y = p1.y + (p2.y - p0.y) / 6
      const c2x = p2.x - (p3.x - p1.x) / 6, c2y = p2.y - (p3.y - p1.y) / 6
      d += ' C' + c1x.toFixed(1) + ' ' + c1y.toFixed(1) + ' ' + c2x.toFixed(1) + ' ' + c2y.toFixed(1) + ' ' + p2.x.toFixed(1) + ' ' + p2.y.toFixed(1)
    }
    return d
  }
  const last = pts[n - 1], prevP = pts[n - 2] || last
  const projX = Math.min(W - padX, last.x + slot * 1.3)
  const projY = Math.max(padT + 4, last.y + (last.y - prevP.y) * 1.3)
  const grid = [0.33, 0.66, 1].map((f) => baseY - f * plotH)
  return (
    <Chart vbW={W} vbH={H}>
      {grid.map((gy, i) => (
        <Line key={'g' + i} x1={padX} x2={W - padX} y1={gy} y2={gy} stroke="rgba(255,255,255,0.05)" strokeWidth={1} />
      ))}
      <Line x1={padX} x2={W - padX} y1={baseY} y2={baseY} stroke="rgba(255,255,255,0.12)" strokeWidth={1} />
      {bars.map((b, i) => <Path key={'b' + i} d={b.d} fill={b.color} fillOpacity={0.9} />)}
      <Path d={smooth(pts)} fill="none" stroke="#fff" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" opacity={0.92} />
      <Path d={`M${last.x.toFixed(1)} ${last.y.toFixed(1)} L ${projX.toFixed(1)} ${projY.toFixed(1)}`} fill="none" stroke="#fff" strokeWidth={2} strokeLinecap="round" strokeDasharray="2 4" opacity={0.5} />
      <Circle cx={last.x} cy={last.y} r={3.4} fill="#fff" />
      <Circle cx={projX} cy={projY} r={2.6} fill="#fff" opacity={0.5} />
      {S.map((s, i) => (i % 3 === 0 || i === n - 1) ? (
        <SvgText key={'t' + i} x={padX + slot * i + slot / 2} y={baseY + 16} textAnchor="middle" fill="rgba(255,255,255,0.4)" fontSize={9}>{s.date}</SvgText>
      ) : null)}
    </Chart>
  )
}

// Catmull-Rom → cubic-bezier smoothing for a sequence of {x,y} points.
function smoothPath(p) {
  if (!p || p.length < 2) return p && p.length ? `M${p[0].x} ${p[0].y}` : ''
  let d = 'M' + p[0].x.toFixed(1) + ' ' + p[0].y.toFixed(1)
  for (let i = 0; i < p.length - 1; i++) {
    const p0 = p[i - 1] || p[i], p1 = p[i], p2 = p[i + 1], p3 = p[i + 2] || p2
    const c1x = p1.x + (p2.x - p0.x) / 6, c1y = p1.y + (p2.y - p0.y) / 6
    const c2x = p2.x - (p3.x - p1.x) / 6, c2y = p2.y - (p3.y - p1.y) / 6
    d += ' C' + c1x.toFixed(1) + ' ' + c1y.toFixed(1) + ' ' + c2x.toFixed(1) + ' ' + c2y.toFixed(1) + ' ' + p2.x.toFixed(1) + ' ' + p2.y.toFixed(1)
  }
  return d
}

const MON3 = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

// ─── Muscle-exhaustion trend (smoothed area over the last ~2 weeks) ───
// series: [{ ts, exhaustion 0..100 }] oldest→today. `color` tints the line+fill.
export function ExhaustionChart({ series = [], color = '#7ad0ee', width = SCREEN_CARD, height = 150 }) {
  const W = 320, H = 150, padX = 10, padT = 12, padB = 22
  const plotH = H - padT - padB, baseY = padT + plotH
  const n = series.length
  const clamp = (v) => Math.max(0, Math.min(100, v))
  const grid = [0.25, 0.5, 0.75, 1].map((f) => baseY - f * plotH)
  if (n < 2) {
    return (
      <Chart vbW={W} vbH={H}>
        {grid.map((gy, i) => <Line key={'g' + i} x1={padX} x2={W - padX} y1={gy} y2={gy} stroke="rgba(255,255,255,0.05)" strokeWidth={1} />)}
        <SvgText x={W / 2} y={baseY - plotH / 2} textAnchor="middle" fill="rgba(255,255,255,0.4)" fontSize={11}>Log a few sessions to see your trend</SvgText>
      </Chart>
    )
  }
  const xAt = (i) => padX + (W - 2 * padX) * (i / (n - 1))
  const yAt = (v) => baseY - (clamp(v) / 100) * plotH
  const pts = series.map((p, i) => ({ x: xAt(i), y: yAt(p.exhaustion) }))
  const line = smoothPath(pts)
  const area = line + ` L ${pts[n - 1].x.toFixed(1)} ${baseY} L ${pts[0].x.toFixed(1)} ${baseY} Z`
  const last = pts[n - 1]
  // ~4 evenly-spaced date labels
  const lblIdx = [0, Math.round((n - 1) / 3), Math.round((2 * (n - 1)) / 3), n - 1]
  return (
    <Chart vbW={W} vbH={H}>
      <Defs>
        <SvgGrad id="exhFill" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={color} stopOpacity={0.34} />
          <Stop offset="1" stopColor={color} stopOpacity={0.02} />
        </SvgGrad>
      </Defs>
      {grid.map((gy, i) => <Line key={'g' + i} x1={padX} x2={W - padX} y1={gy} y2={gy} stroke="rgba(255,255,255,0.05)" strokeWidth={1} />)}
      <Path d={area} fill="url(#exhFill)" />
      <Path d={line} fill="none" stroke={color} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" />
      <Circle cx={last.x} cy={last.y} r={3.6} fill={color} />
      <Circle cx={last.x} cy={last.y} r={6.5} fill={color} fillOpacity={0.25} />
      {lblIdx.map((i, k) => {
        const d = new Date(series[i].ts)
        return <SvgText key={'t' + k} x={xAt(i)} y={baseY + 15} textAnchor={k === 0 ? 'start' : k === lblIdx.length - 1 ? 'end' : 'middle'} fill="rgba(255,255,255,0.4)" fontSize={9}>{d.getDate() + ' ' + MON3[d.getMonth()]}</SvgText>
      })}
    </Chart>
  )
}

// ─── Anatomical muscle-group icon (front/back silhouette with lit regions) ───
const FRONT = {
  torso: { c: 'M44 62 Q42 92 47 120 Q50 140 52 150 L68 150 Q70 140 73 120 Q78 92 76 62 Q60 56 44 62 Z' },
  delt: { l: 'M44 63 Q28 64 25 82 Q34 90 45 81 Q49 70 44 63 Z' },
  pec: { l: 'M59 70 Q45 63 36 71 Q32 82 41 91 Q51 95 59 88 Z' },
  biceps: { l: 'M27 85 Q20 101 25 119 Q34 117 35 101 Q36 89 27 85 Z' },
  forearm: { l: 'M25 121 Q19 140 25 160 Q34 158 35 139 Q35 125 25 121 Z' },
  abs: { c: 'M53 97 Q60 95 67 97 L66 137 Q60 143 54 137 Z' },
  oblique: { l: 'M52 101 Q45 117 51 137 Q55 133 56 117 L56 101 Z' },
  quad: { l: 'M53 152 Q44 180 51 206 Q60 205 60 185 L60 156 Q57 152 53 152 Z' },
}
const BACK = {
  torso: { c: 'M44 62 Q42 92 47 120 Q50 140 52 152 L68 152 Q70 140 73 120 Q78 92 76 62 Q60 56 44 62 Z' },
  traps: { c: 'M60 49 L43 56 Q40 70 51 80 L60 88 L69 80 Q80 70 77 56 Z' },
  delt: { l: 'M43 61 Q28 63 26 80 Q35 87 45 78 Q49 68 43 61 Z' },
  triceps: { l: 'M27 82 Q20 99 25 117 Q34 115 35 99 Q36 87 27 82 Z' },
  lat: { l: 'M59 74 Q45 76 45 94 Q47 106 59 102 Z' },
  lowerback: { c: 'M54 106 Q60 104 66 106 L65 126 Q60 130 55 126 Z' },
  glute: { l: 'M59 126 Q44 126 42 142 Q47 156 59 151 Z' },
  ham: { l: 'M53 158 Q45 184 51 207 Q60 206 60 187 L60 162 Q57 158 53 158 Z' },
  calf: { l: 'M51 186 Q46 198 51 209 Q59 208 58 198 L58 188 Z' },
}
const NEU_STROKE = 'rgba(255,255,255,0.22)'
const NEU_FILL = 'rgba(255,255,255,0.05)'

export function MuscleIcon({ g, color, width = 54, height = 96 }) {
  const cfg = [
    { view: 'front', on: ['pec', 'delt', 'biceps'] },
    { view: 'back', on: ['traps', 'lat', 'triceps'] },
    { view: 'back', on: ['lowerback'] },
    { view: 'back', on: ['glute', 'ham'] },
    { view: 'front', on: ['quad'] },
  ][g]
  const art = cfg.view === 'front' ? FRONT : BACK
  const order = cfg.view === 'front'
    ? ['torso', 'delt', 'pec', 'biceps', 'forearm', 'oblique', 'abs', 'quad']
    : ['torso', 'traps', 'delt', 'triceps', 'lat', 'lowerback', 'glute', 'ham', 'calf']
  const props = (region) => {
    const lit = cfg.on.indexOf(region) >= 0
    if (region === 'torso') return { fill: 'rgba(255,255,255,0.04)', stroke: NEU_STROKE, strokeWidth: 0.9 }
    return lit
      ? { fill: color, fillOpacity: 0.85, stroke: color, strokeWidth: 1, strokeOpacity: 0.95 }
      : { fill: NEU_FILL, stroke: NEU_STROKE, strokeWidth: 0.9 }
  }
  const paths = []
  order.forEach((region) => {
    const p = art[region]; if (!p) return
    const pr = props(region)
    if (p.c) paths.push(<Path key={region + 'c'} d={p.c} strokeLinejoin="round" {...pr} />)
    if (p.l) {
      paths.push(<Path key={region + 'l'} d={p.l} strokeLinejoin="round" {...pr} />)
      paths.push(<G key={region + 'r'} transform="translate(120,0) scale(-1,1)"><Path d={p.l} strokeLinejoin="round" {...pr} /></G>)
    }
  })
  return (
    <Svg width={width} height={height} viewBox="0 0 120 214">
      <Ellipse cx={60} cy={22} rx={12.5} ry={14.5} fill="rgba(255,255,255,0.04)" stroke={NEU_STROKE} strokeWidth={0.9} />
      <Path d="M53 35 L67 35 L69 49 L51 49 Z" fill="rgba(255,255,255,0.04)" stroke={NEU_STROKE} strokeWidth={0.9} strokeLinejoin="round" />
      {paths}
    </Svg>
  )
}

// ─── Animated water-level readiness gauge ───
function wavePath(surfaceY, amp, phase, cardH, close) {
  let p = ''
  for (let x = 0; x <= 1200; x += 12) {
    const y = surfaceY + amp * Math.sin((2 * Math.PI * x) / 300 + phase)
    p += (x === 0 ? 'M' : 'L') + x + ' ' + y.toFixed(1) + ' '
  }
  return close ? p + 'L1200 ' + cardH + ' L0 ' + cardH + ' Z' : p
}

function WaveLayer({ duration, opacity, width, cardH, children }) {
  const tx = useRef(new Animated.Value(0)).current
  useEffect(() => {
    const loop = Animated.loop(
      Animated.timing(tx, { toValue: -width, duration, easing: Easing.linear, useNativeDriver: true })
    )
    loop.start()
    return () => loop.stop()
  }, [duration, width])
  return (
    <Animated.View style={{ position: 'absolute', top: 0, left: 0, width: width * 2, height: cardH, opacity, transform: [{ translateX: tx }] }}>
      {children}
    </Animated.View>
  )
}

export function WaterGauge({ cr, width = CARD_INNER, height = 210 }) {
  const level = Math.max(0.08, Math.min(0.95, cr / 30))
  const surfaceY = (1 - level) * height
  const front = wavePath(surfaceY, 8, 0, height, true)
  const back = wavePath(surfaceY, 6, 2.1, height, true)
  const crest = wavePath(surfaceY, 8, 0, height, false)
  // The svg uses a 1200-unit periodic wave; render at 2× width so the -width
  // translate loops seamlessly.
  const svgW = width * 2
  const Waves = ({ kind }) => (
    <Svg width={svgW} height={height} viewBox={`0 0 2400 ${height}`} preserveAspectRatio="none">
      <Defs>
        <SvgGrad id="wgBack" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0%" stopColor="#3a78c8" stopOpacity="0.8" />
          <Stop offset="100%" stopColor="#0a2f5e" stopOpacity="0.4" />
        </SvgGrad>
        <SvgGrad id="wgFront" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0%" stopColor="#4b8fe0" />
          <Stop offset="55%" stopColor="#1f5b9e" />
          <Stop offset="100%" stopColor="#0a2f5e" />
        </SvgGrad>
      </Defs>
      <G>
        <Path d={kind === 'back' ? back : front} fill={kind === 'back' ? 'url(#wgBack)' : 'url(#wgFront)'} />
        <Path d={kind === 'back' ? back : front} transform="translate(1200,0)" fill={kind === 'back' ? 'url(#wgBack)' : 'url(#wgFront)'} />
        {kind === 'front' && (
          <>
            <Path d={crest} fill="none" stroke="#7ad0ee" strokeWidth={2.4} strokeLinecap="round" />
            <Path d={crest} transform="translate(1200,0)" fill="none" stroke="#7ad0ee" strokeWidth={2.4} strokeLinecap="round" />
          </>
        )}
      </G>
    </Svg>
  )
  return (
    <View style={[styles.gaugeWaves, { height }]} pointerEvents="none">
      <WaveLayer duration={12000} opacity={0.55} width={width} cardH={height}><Waves kind="back" /></WaveLayer>
      <WaveLayer duration={7500} opacity={1} width={width} cardH={height}><Waves kind="front" /></WaveLayer>
    </View>
  )
}

// ─── Plate stack (per-side colour-coded plate chips) ───
export function PlateStack({ chips, gap = 3 }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', gap }}>
      {chips.map((pl, i) => (
        <View key={i} style={{ width: pl.wpx, height: pl.h, borderRadius: 3, backgroundColor: pl.bg, alignItems: 'center', justifyContent: 'center', borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.25)' }}>
          <Text style={[{ color: pl.fg, fontSize: 9.5, fontWeight: '700' }, tnum]}>{pl.label}</Text>
        </View>
      ))}
    </View>
  )
}

const styles = StyleSheet.create({
  gaugeWaves: { position: 'absolute', left: 0, right: 0, top: 0, overflow: 'hidden' },
  // tappable series legend below the program chart
  legendRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', marginTop: 8, gap: 6 },
  legendChip: { flexDirection: 'row', alignItems: 'center', paddingVertical: 3, paddingHorizontal: 7, borderRadius: 11, backgroundColor: 'rgba(255,255,255,0.05)' },
  legendDot: { width: 9, height: 9, borderRadius: 2, marginRight: 5 },
  legendDotOff: { backgroundColor: 'rgba(227,234,244,0.25)' },
  legendTxt: { color: c.fgSecondary, fontSize: 10.5, fontWeight: '600' },
  legendTxtOff: { color: c.fgMuted, textDecorationLine: 'line-through' },
})
