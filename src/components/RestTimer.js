import React from 'react'
import { View, Text, Pressable, StyleSheet } from 'react-native'
import { LinearGradient } from 'expo-linear-gradient'
import Icon from './Icon'
import { ProgressBar } from './primitives'
import { c, grad, tnum } from '../theme'

// Docked directly above the tab bar (see Forge's bottom dock) — no absolute
// positioning / safe-area padding of its own; the tab bar below owns the inset.
export default function RestTimer({ vm }) {
  return (
    <View style={styles.wrap}>
      <View style={styles.row}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Icon name="clock" size={22} color={c.brandMint} width={1.8} />
          <View>
            <Text style={styles.caps}>REST</Text>
            <Text style={[styles.time, tnum]}>{vm.restLabel}</Text>
          </View>
        </View>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Pressable onPress={vm.addRest} style={styles.ghostBtn}><Text style={styles.ghostLabel}>+30s</Text></Pressable>
          <Pressable onPress={vm.skipRest}>
            <LinearGradient colors={grad.actionPrimary} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }} style={styles.skipBtn}>
              <Text style={styles.skipLabel}>Skip</Text>
            </LinearGradient>
          </Pressable>
        </View>
      </View>
      <View style={{ marginTop: 12 }}>
        <ProgressBar pct={vm.restPct} height={4} />
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  wrap: {
    paddingHorizontal: 20, paddingTop: 14, paddingBottom: 14,
    backgroundColor: 'rgba(6,18,42,0.96)', borderTopWidth: 1, borderTopColor: c.borderDivider,
  },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  caps: { fontSize: 10, fontWeight: '700', letterSpacing: 0.6, textTransform: 'uppercase', color: c.brandMint },
  time: { fontSize: 26, fontWeight: '700', color: c.fgPrimary, lineHeight: 30 },
  ghostBtn: { paddingHorizontal: 14, paddingVertical: 9, borderRadius: 999, backgroundColor: c.surfaceCard, borderWidth: 1, borderColor: c.borderCard },
  ghostLabel: { fontSize: 13, fontWeight: '700', color: c.fgPrimary },
  skipBtn: { paddingHorizontal: 16, paddingVertical: 9, borderRadius: 999, alignItems: 'center' },
  skipLabel: { fontSize: 13, fontWeight: '700', color: '#fff' },
})
