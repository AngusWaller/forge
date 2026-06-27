import React from 'react'
import { View, Text, Pressable, StyleSheet } from 'react-native'
import Icon from './Icon'
import { c, tnum } from '../theme'

export function Divider({ style }) {
  return <View style={[{ height: 1, backgroundColor: c.borderDivider }, style]} />
}

// Phase legend swatches. Items: {label, color, shape?: 'square'|'line'}.
export function Legend({ items, size = 10 }) {
  return (
    <View style={styles.legend}>
      {items.map((it, i) => (
        <View key={i} style={styles.legendItem}>
          {it.shape === 'line'
            ? <View style={{ width: 14, height: 3, borderRadius: 2, backgroundColor: it.color }} />
            : <View style={{ width: size, height: size, borderRadius: 2, backgroundColor: it.color }} />}
          <Text style={styles.legendLabel}>{it.label}</Text>
        </View>
      ))}
    </View>
  )
}

// Rounded outline pill / tag.
export function Tag({ children, color = c.fgSecondary, faint = false }) {
  return (
    <View style={styles.tag}>
      <Text style={{ fontSize: 11.5, color: faint ? c.fgMuted : color }}>{children}</Text>
    </View>
  )
}

// Segmented option buttons (mood / recovery / muscle scales).
export function OptionRow({ opts, fontSize = 11, padV = 9, gap = 6, radius = 10 }) {
  return (
    <View style={{ flexDirection: 'row', gap }}>
      {opts.map((o, i) => (
        <Pressable key={i} onPress={o.onPress} style={{ flex: 1, alignItems: 'center', paddingVertical: padV, borderRadius: radius, backgroundColor: o.bg, borderWidth: 1, borderColor: o.border }}>
          <Text style={{ fontSize, fontWeight: '600', color: o.color }}>{o.label}</Text>
        </Pressable>
      ))}
    </View>
  )
}

// −/value/+ stepper row used inside the performance editor.
export function Stepper({ label, value, valueColor = c.fgPrimary, onDec, onInc, topBorder = false }) {
  return (
    <View style={[styles.stepperRow, topBorder && { borderTopWidth: 1, borderTopColor: c.borderDivider }]}>
      <Text style={{ fontSize: 12.5, color: c.fgSecondary }}>{label}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Pressable onPress={onDec} style={styles.stepBtn}><Text style={styles.stepSign}>−</Text></Pressable>
        <Text style={[styles.stepVal, { color: valueColor }, tnum]}>{value}</Text>
        <Pressable onPress={onInc} style={styles.stepBtn}><Text style={styles.stepSign}>+</Text></Pressable>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  legend: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 10, columnGap: 16 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendLabel: { fontSize: 12, color: c.fgSecondary, fontWeight: '500' },
  tag: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.05)', borderWidth: 1, borderColor: c.borderDivider },
  stepperRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 10 },
  stepBtn: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: c.surfaceCard, borderWidth: 1, borderColor: c.borderCard },
  stepSign: { fontSize: 18, fontWeight: '600', color: c.fgPrimary, lineHeight: 20 },
  stepVal: { minWidth: 66, textAlign: 'center', fontSize: 15, fontWeight: '700' },
})
