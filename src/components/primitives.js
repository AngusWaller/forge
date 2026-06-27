import React from 'react'
import { View, Text, Pressable, StyleSheet } from 'react-native'
import { LinearGradient } from 'expo-linear-gradient'
import { c, radius, shadows, grad, tnum } from '../theme'

// Tabular-numeral text — every score, weight, percentage.
export function Num({ style, children, ...p }) {
  return <Text {...p} style={[{ color: c.fgPrimary }, tnum, style]}>{children}</Text>
}

// Plain text default (white, system font).
export function T({ style, children, ...p }) {
  return <Text {...p} style={[{ color: c.fgPrimary }, style]}>{children}</Text>
}

// Recurring uppercase micro-label / section divider.
export function LabelCaps({ color = c.fgSecondary, style, children }) {
  return (
    <Text style={[styles.caps, { color }, style]}>{children}</Text>
  )
}

// Card surface.
export function Card({ style, children, shadow = 'lg', ...p }) {
  return (
    <View {...p} style={[styles.card, shadows[shadow], style]}>{children}</View>
  )
}

// Primary action button (action-primary gradient; `confirm` = green action gradient).
export function Button({ children, onPress, full, size = 'md', confirm = false, disabled = false, style }) {
  const pad = size === 'lg' ? { paddingVertical: 14 } : { paddingVertical: 11 }
  return (
    <Pressable
      onPress={disabled ? undefined : onPress}
      disabled={disabled}
      style={({ pressed }) => [full && { alignSelf: 'stretch' }, { opacity: disabled ? 0.4 : pressed ? 0.85 : 1 }, style]}
    >
      <LinearGradient
        colors={confirm ? grad.actionConfirm : grad.actionPrimary}
        start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }}
        style={[styles.btn, pad, confirm ? shadows.confirm : shadows.primary]}
      >
        <Text style={[styles.btnLabel, { color: confirm ? c.fgOnAccent : '#fff' }]}>{children}</Text>
      </LinearGradient>
    </Pressable>
  )
}

// Small ghost back/circle button used in screen headers.
export function CircleButton({ onPress, children }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.circle, { opacity: pressed ? 0.6 : 1 }]}>
      {children}
    </Pressable>
  )
}

// Thin progress bar (track + gradient fill).
export function ProgressBar({ pct, height = 6, fill }) {
  return (
    <View style={{ height, borderRadius: height / 2, backgroundColor: c.progressTrack, overflow: 'hidden' }}>
      {fill ? (
        <View style={{ height: '100%', width: pct, backgroundColor: fill }} />
      ) : (
        <LinearGradient colors={grad.progressFill} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ height: '100%', width: pct }} />
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  caps: { fontSize: 10, fontWeight: '700', letterSpacing: 0.6, textTransform: 'uppercase' },
  card: {
    backgroundColor: c.surfaceCard,
    borderWidth: 1,
    borderColor: c.borderCard,
    borderRadius: radius['3xl'],
    padding: 18,
  },
  btn: {
    borderRadius: radius.lg,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  btnLabel: { fontSize: 15, fontWeight: '700', letterSpacing: 0.1 },
  circle: {
    width: 38, height: 38, borderRadius: 19,
    alignItems: 'center', justifyContent: 'center',
    backgroundColor: c.surfaceCard, borderWidth: 1, borderColor: c.borderCard,
  },
})
