import React from 'react'
import { View, Text, Pressable, TextInput, StyleSheet } from 'react-native'
import { c, radius, shadows, tnum } from '../theme'
import { Card, LabelCaps, Button, Num, CircleButton } from '../components/primitives'
import Icon from '../components/Icon'
import { PlateStack } from '../components/charts'

function NumField({ label, value, onChangeText }) {
  return (
    <View style={{ flex: 1 }}>
      <Text style={{ fontSize: 12, color: c.fgSecondary, fontWeight: '600', marginBottom: 8 }}>{label}</Text>
      <View style={{ position: 'relative', justifyContent: 'center' }}>
        <TextInput
          value={String(value)}
          onChangeText={onChangeText}
          keyboardType="number-pad"
          style={styles.input}
        />
        <Text style={styles.kg}>kg</Text>
      </View>
    </View>
  )
}

export default function ExWarmupScreen({ vm }) {
  return (
    <View>
      <View style={styles.header}>
        <CircleButton onPress={vm.backToSession}><Icon name="chevronLeft" size={18} color={c.fgPrimary} width={2} /></CircleButton>
        <View>
          <Text style={styles.title}>Warm-up</Text>
          <Text style={styles.subtitle}>{vm.exWarmupName}</Text>
        </View>
      </View>

      <Card shadow="md" style={{ borderRadius: radius['2xl'], padding: 16, marginBottom: 4 }}>
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <NumField label="Target top set" value={vm.wuTarget} onChangeText={vm.setWuTarget} />
          <NumField label="Bar weight" value={vm.wuBar} onChangeText={vm.setWuBar} />
        </View>
      </Card>

      <LabelCaps style={{ marginTop: 18, marginBottom: 12 }}>RAMP TO TOP SET</LabelCaps>
      <View style={{ gap: 8, marginBottom: 18 }}>
        {vm.wuSets.map((w, i) => (
          <Pressable key={i} onPress={w.toggle} style={[styles.row, { borderColor: w.rowBorder }]}>
            <View style={[styles.chip, { backgroundColor: w.chipBg }]}>
              {w.done
                ? <Icon name="check" size={13} color={w.chipColor} width={3.5} />
                : <Num style={{ color: w.chipColor, fontWeight: '700', fontSize: 12 }}>{w.num}</Num>}
            </View>
            <View style={{ flex: 1 }}>
              <Num style={{ fontSize: 14.5, fontWeight: '600', color: c.fgPrimary }}>{w.detail}</Num>
              {w.hasChips ? (
                <View style={{ marginTop: 6 }}><PlateStack chips={w.chips} /></View>
              ) : (
                <Num style={{ fontSize: 10.5, color: c.fgMuted, marginTop: 2 }}>{w.plate}</Num>
              )}
            </View>
            <Text style={{ fontSize: 11, color: c.fgMuted }}>{w.note}</Text>
          </Pressable>
        ))}
      </View>

      <Button full size="lg" onPress={vm.backToSession}>Back to session</Button>
    </View>
  )
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingTop: 4, paddingBottom: 18 },
  title: { fontSize: 20, fontWeight: '700', color: c.fgPrimary, letterSpacing: -0.3 },
  subtitle: { fontSize: 12, color: c.fgSecondary },
  input: { backgroundColor: 'rgba(255,255,255,0.05)', borderWidth: 1, borderColor: c.borderCard, borderRadius: radius.md, paddingVertical: 11, paddingLeft: 12, paddingRight: 32, color: c.fgPrimary, fontSize: 16, fontWeight: '700', ...tnum },
  kg: { position: 'absolute', right: 12, fontSize: 12, color: c.fgMuted },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 13, paddingHorizontal: 14, backgroundColor: c.surfaceCard, borderWidth: 1, borderRadius: radius.lg, ...shadows.md },
  chip: { width: 24, height: 24, borderRadius: 7, alignItems: 'center', justifyContent: 'center' },
})
