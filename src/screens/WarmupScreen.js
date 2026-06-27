import React from 'react'
import { View, Text, Pressable, StyleSheet } from 'react-native'
import { c, radius, shadows, tnum } from '../theme'
import { Button, Num, CircleButton } from '../components/primitives'
import Icon from '../components/Icon'

export default function WarmupScreen({ vm }) {
  return (
    <View>
      <View style={styles.header}>
        <CircleButton onPress={vm.goCheckin}><Icon name="chevronLeft" size={18} color={c.fgPrimary} width={2} /></CircleButton>
        <View style={{ flex: 1 }}>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' }}>
            <Text style={styles.title}>Warm-up</Text>
            <Num style={{ fontSize: 14, fontWeight: '700', color: c.brandMint }}>{vm.warmDoneCount} / {vm.warmTotal}</Num>
          </View>
          <Text style={styles.subtitle}>Prime the movement patterns · ~8 min</Text>
        </View>
      </View>

      <View style={{ gap: 10, marginBottom: 16 }}>
        {vm.warmups.map((w, i) => (
          <Pressable key={i} onPress={w.onPress} style={styles.row}>
            <View style={[styles.ring, { backgroundColor: w.ringBg, borderColor: w.ringBorder }]}>
              {w.done && <Icon name="check" size={14} color="#04101f" width={3.2} />}
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 14.5, fontWeight: '600', color: c.fgPrimary }}>{w.name}</Text>
              <Text style={{ fontSize: 12, color: c.fgSecondary, marginTop: 2 }}>{w.scheme}</Text>
            </View>
          </Pressable>
        ))}
      </View>

      <Button full size="lg" onPress={vm.goSession}>Start lifting</Button>
    </View>
  )
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingTop: 4, paddingBottom: 18 },
  title: { fontSize: 20, fontWeight: '700', color: c.fgPrimary, letterSpacing: -0.3 },
  subtitle: { fontSize: 12, color: c.fgSecondary },
  row: { flexDirection: 'row', alignItems: 'center', gap: 13, paddingVertical: 13, paddingHorizontal: 14, backgroundColor: c.surfaceCard, borderWidth: 1, borderColor: c.borderCard, borderRadius: radius.xl, ...shadows.md },
  ring: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5 },
})
