import React from 'react'
import { View, Text, Pressable, TextInput, StyleSheet } from 'react-native'
import Slider from '@react-native-community/slider'
import { LinearGradient } from 'expo-linear-gradient'
import { c, radius, shadows, grad, tnum } from '../theme'
import { LabelCaps, Num, CircleButton } from '../components/primitives'
import Icon from '../components/Icon'

export default function SummaryScreen({ vm }) {
  return (
    <View>
      <View style={styles.header}>
        <CircleButton onPress={vm.backToSession}><Icon name="chevronLeft" size={18} color={c.fgPrimary} width={2} /></CircleButton>
        <View>
          <Text style={styles.title}>Session summary</Text>
          <Text style={styles.subtitle}>Lower Power · Bridge W3 D1</Text>
        </View>
      </View>

      {/* session length */}
      <View style={[styles.card, { flexDirection: 'row', alignItems: 'center', gap: 16, ...shadows.lg }]}>
        <View style={styles.iconChip}>
          <Icon name="clock" size={24} color={c.brandCyan} width={1.8} />
        </View>
        <View style={{ flex: 1 }}>
          <LabelCaps>SESSION LENGTH</LabelCaps>
          <Num style={{ fontSize: 28, fontWeight: '700', color: c.fgPrimary, marginTop: 2 }}>{vm.sessLength}</Num>
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <Text style={{ fontSize: 20, fontWeight: '700' }}>
            <Num style={{ color: c.brandMint, fontWeight: '700', fontSize: 20 }}>{vm.completeCount}</Num>
            <Text style={{ color: c.fgMuted, fontWeight: '500' }}>/{vm.totalSets}</Text>
          </Text>
          <Text style={{ fontSize: 10.5, color: c.fgMuted, marginTop: 1 }}>sets logged</Text>
        </View>
      </View>

      {/* complete checkbox */}
      <Pressable onPress={vm.toggleComplete} style={[styles.card, styles.rowBetween, { borderColor: vm.completeBorder }]}>
        <View>
          <Text style={{ fontSize: 15, fontWeight: '600', color: c.fgPrimary }}>Session complete</Text>
          <Text style={{ fontSize: 12, color: c.fgSecondary, marginTop: 2 }}>Counts toward your streak & volume</Text>
        </View>
        <View style={[styles.checkbox, { backgroundColor: vm.completeBg, borderColor: vm.completeBorderBox }]}>
          {vm.sessComplete && <Icon name="check" size={16} color="#04101f" width={3.2} />}
        </View>
      </Pressable>

      {/* difficulty */}
      <View style={styles.card}>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' }}>
          <Text style={{ fontSize: 15, fontWeight: '600', color: c.fgPrimary }}>Session difficulty</Text>
          <Text style={{ fontSize: 13, fontWeight: '700', color: vm.diffColor }}>
            <Num style={{ color: vm.diffColor, fontWeight: '700' }}>{vm.sessDiff}</Num> · {vm.diffLabel}
          </Text>
        </View>
        <Slider
          style={{ width: '100%', height: 36, marginTop: 8 }}
          minimumValue={5} maximumValue={10} step={1} value={vm.sessDiff}
          onValueChange={vm.setDiff}
          minimumTrackTintColor={c.brandCyan} maximumTrackTintColor={c.progressTrack} thumbTintColor={c.brandCyan}
        />
        <View style={styles.rowBetween}>
          <Text style={{ fontSize: 10, color: c.fgFaint }}>5 · Easy</Text>
          <Text style={{ fontSize: 10, color: c.fgFaint }}>10 · Max</Text>
        </View>
      </View>

      {/* notes */}
      <View style={[styles.card, { marginBottom: 18 }]}>
        <Text style={{ fontSize: 14.5, fontWeight: '600', color: c.fgPrimary }}>Notes</Text>
        <TextInput
          onChangeText={vm.setSummaryNotes}
          placeholder="How it felt, PRs, anything to carry forward…"
          placeholderTextColor={c.fgFaint}
          multiline
          style={styles.textarea}
        />
      </View>

      <Pressable onPress={vm.finishSession}>
        <LinearGradient colors={grad.actionConfirm} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }} style={styles.completeBtn}>
          <Icon name="check" size={17} color={c.fgOnAccent} width={3} />
          <Text style={{ fontSize: 15, fontWeight: '700', color: c.fgOnAccent }}>Complete workout</Text>
        </LinearGradient>
      </Pressable>
    </View>
  )
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingTop: 4, paddingBottom: 18 },
  title: { fontSize: 20, fontWeight: '700', color: c.fgPrimary, letterSpacing: -0.3 },
  subtitle: { fontSize: 12, color: c.fgSecondary },
  card: { backgroundColor: c.surfaceCard, borderWidth: 1, borderColor: c.borderCard, borderRadius: radius.xl + 2, padding: 16, paddingHorizontal: 18, marginBottom: 12, ...shadows.md },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  iconChip: { width: 48, height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(122,208,238,0.14)', borderWidth: 1, borderColor: 'rgba(122,208,238,0.3)' },
  checkbox: { width: 28, height: 28, borderRadius: 8, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5 },
  textarea: { marginTop: 10, minHeight: 72, backgroundColor: 'rgba(255,255,255,0.04)', borderWidth: 1, borderColor: c.borderCard, borderRadius: radius.lg, padding: 12, color: c.fgPrimary, fontSize: 13.5, lineHeight: 19, textAlignVertical: 'top' },
  completeBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, padding: 15, borderRadius: radius.xl, ...shadows.confirm },
})
