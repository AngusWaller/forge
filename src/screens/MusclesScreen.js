import React from 'react'
import { View, Text, StyleSheet } from 'react-native'
import { LinearGradient } from 'expo-linear-gradient'
import Body from 'react-native-body-highlighter'
import { c, radius, shadows, grad } from '../theme'
import { Button, CircleButton } from '../components/primitives'
import { OptionRow } from '../components/shared'
import Icon from '../components/Icon'

// Map each readiness group to a body view, the muscle slugs it lights up, and
// the vertical focal point (fraction of the 1448-tall body viewBox) to zoom on.
const GROUP_MAP = [
  { side: 'front', slugs: ['chest', 'deltoids', 'triceps'], focus: 0.27 },
  { side: 'back', slugs: ['upper-back', 'trapezius'], focus: 0.28 },
  { side: 'back', slugs: ['lower-back'], focus: 0.44 },
  { side: 'back', slugs: ['gluteal', 'hamstring'], focus: 0.55, hidden: ['hands', 'forearm'] },
  { side: 'front', slugs: ['quadriceps'], focus: 0.58, hidden: ['hands', 'forearm'] },
]

const BODY_SCALE = 1.5      // library renders 200×400 · scale px (viewBox 724×1448)
const BODY_H = 400 * BODY_SCALE
const WINDOW_H = 188        // visible (cropped) height of the zoom window

// Body rendered large, then clipped + vertically panned so the selected
// muscle group fills the window. Unselected muscles are stroke-only.
function BodyZoom({ side, slugs, color, focus, hidden }) {
  const translateY = (0.5 - focus) * BODY_H
  return (
    <LinearGradient colors={grad.gaugeCard} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }} style={styles.window}>
      <View style={{ transform: [{ translateY }] }} pointerEvents="none">
        <Body
          side={side}
          gender="male"
          scale={BODY_SCALE}
          border="rgba(255,255,255,0.3)"
          defaultFill="transparent"
          defaultStroke="rgba(255,255,255,0.34)"
          defaultStrokeWidth={1.4}
          colors={[color]}
          hiddenParts={hidden}
          data={slugs.map((slug) => ({ slug, intensity: 1, color }))}
        />
      </View>
    </LinearGradient>
  )
}

export default function MusclesScreen({ vm }) {
  return (
    <View>
      <View style={styles.header}>
        <CircleButton onPress={vm.goCheckin}><Icon name="chevronLeft" size={18} color={c.fgPrimary} width={2} /></CircleButton>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>How's your body feeling?</Text>
          <Text style={styles.subtitle}>Rate each muscle group before you lift</Text>
        </View>
      </View>

      <View style={{ gap: 12, marginBottom: 18 }}>
        {vm.muscleGroups.map((mg, i) => {
          const cfg = GROUP_MAP[mg.g] || GROUP_MAP[0]
          return (
            <View key={i} style={styles.card}>
              <BodyZoom side={cfg.side} slugs={cfg.slugs} color={mg.color} focus={cfg.focus} hidden={cfg.hidden} />
              <Text style={styles.name}>{mg.name}</Text>
              <View style={{ marginTop: 12 }}>
                <OptionRow opts={mg.opts} fontSize={11} padV={9} gap={6} radius={10} />
              </View>
            </View>
          )
        })}
      </View>

      <Button full size="lg" onPress={vm.goWarmup}>Next</Button>
    </View>
  )
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingTop: 4, paddingBottom: 18 },
  title: { fontSize: 20, fontWeight: '700', color: c.fgPrimary, letterSpacing: -0.3 },
  subtitle: { fontSize: 12, color: c.fgSecondary },
  card: { backgroundColor: c.surfaceCard, borderWidth: 1, borderColor: c.borderCard, borderRadius: radius['2xl'], padding: 16, ...shadows.md },
  window: { height: WINDOW_H, borderRadius: radius.xl, borderWidth: 1, borderColor: c.borderDivider, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  name: { fontSize: 15, fontWeight: '600', color: c.fgPrimary, textAlign: 'center', marginTop: 12 },
})
