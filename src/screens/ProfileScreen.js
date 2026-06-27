import React from 'react'
import { View, Text, Pressable, StyleSheet } from 'react-native'
import { c, radius, shadows } from '../theme'
import { Num } from '../components/primitives'
import Icon from '../components/Icon'

export default function ProfileScreen({ vm }) {
  const stats = [
    { value: vm.dayNum, label: 'Day' },
    { value: 12, label: 'Streak' },
    { value: 38, label: 'Sessions' },
  ]
  return (
    <View>
      <View style={{ alignItems: 'center', paddingTop: 24, paddingBottom: 20 }}>
        <Text style={{ fontSize: 22, fontWeight: '700', color: c.fgPrimary }}>{vm.fullName}</Text>
        <Text style={{ fontSize: 12.5, color: c.fgSecondary, marginTop: 3 }}>{vm.planName} · {vm.bodyWeight}</Text>
      </View>

      <View style={styles.statGrid}>
        {stats.map((st, i) => (
          <View key={i} style={styles.statCard}>
            <Num style={{ fontSize: 22, fontWeight: '700', color: c.fgPrimary }}>{st.value}</Num>
            <Text style={{ fontSize: 10, color: c.fgMuted, marginTop: 2 }}>{st.label}</Text>
          </View>
        ))}
      </View>

      {vm.settings.map((row, i) => (
        <Pressable
          key={i}
          onPress={row.onPress}
          style={({ pressed }) => [styles.row, row.onPress && pressed && { opacity: 0.6 }]}
        >
          <Text style={{ fontSize: 14.5, color: c.fgPrimary, fontWeight: '500' }}>{row.label}</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Text style={{ fontSize: 13, color: c.fgSecondary }}>{row.value}</Text>
            <Icon name="chevronRight" size={15} color={c.fgFaint} width={1.8} />
          </View>
        </Pressable>
      ))}

      <Pressable
        onPress={vm.onResetState}
        style={({ pressed }) => [styles.resetRow, pressed && { opacity: 0.6 }]}
      >
        <Icon name="trash" size={16} color={c.brandCoral} width={1.8} />
        <Text style={styles.resetTxt}>Reset all data</Text>
      </Pressable>
      <Text style={styles.resetHint}>Clears your profile, history and tuning — restores the fresh setup.</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  statGrid: { flexDirection: 'row', gap: 10, marginBottom: 18 },
  statCard: { flex: 1, alignItems: 'center', backgroundColor: c.surfaceCard, borderWidth: 1, borderColor: c.borderCard, borderRadius: radius['2xl'], paddingVertical: 14, ...shadows.md },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 15, paddingHorizontal: 16, backgroundColor: c.surfaceCard, borderWidth: 1, borderColor: c.borderCard, borderRadius: radius.xl, marginBottom: 8 },
  resetRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 15, paddingHorizontal: 16, backgroundColor: 'rgba(255,107,107,0.08)', borderWidth: 1, borderColor: 'rgba(255,107,107,0.35)', borderRadius: radius.xl, marginTop: 10 },
  resetTxt: { fontSize: 14.5, fontWeight: '700', color: c.brandCoral },
  resetHint: { fontSize: 11.5, color: c.fgMuted, textAlign: 'center', marginTop: 8 },
})
