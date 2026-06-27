import React, { useState } from 'react'
import { View, Text, TextInput, Pressable, Switch, ScrollView, KeyboardAvoidingView, Platform, StyleSheet } from 'react-native'
import { c, radius, shadows, tnum } from '../theme'
import { Button, LabelCaps, Num } from '../components/primitives'
import Icon from '../components/Icon'
import { WEEKDAY_LABELS, DEFAULT_WEEKDAYS } from '../program'

export default function OnboardingScreen({ plans, initial, periodization, onComplete }) {
  const [name, setName] = useState(initial?.name || '')
  const [weight, setWeight] = useState(initial?.weight ? String(initial.weight) : '')
  const [plan, setPlan] = useState(initial?.plan || (plans[0] && plans[0].id))
  const [weekdays, setWeekdays] = useState(
    Array.isArray(periodization?.weekdays) && periodization.weekdays.length === 7 ? [...periodization.weekdays] : [...DEFAULT_WEEKDAYS]
  )
  const [bridgeEnabled, setBridgeEnabled] = useState(periodization?.bridgeEnabled ?? true)
  const [bridgeWeeks, setBridgeWeeks] = useState(periodization?.bridgeWeeks ?? 3)

  // toggle a training day; never allow zero selected
  const toggleDay = (i) => setWeekdays((w) => {
    const next = w.map((d, idx) => (idx === i ? (d ? 0 : 1) : d))
    return next.reduce((a, d) => a + d, 0) >= 1 ? next : w
  })
  const trainCount = weekdays.reduce((a, d) => a + d, 0)

  const canContinue = name.trim().length > 0 && parseFloat(weight) > 0

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <View style={{ paddingTop: 18, paddingBottom: 26 }}>
          <LabelCaps color={c.brandCyan} style={{ marginBottom: 6 }}>FORGE</LabelCaps>
          <Text style={styles.h1}>Welcome</Text>
          <Text style={styles.sub}>Let's set up your training profile.</Text>
        </View>

        <Text style={styles.label}>What should we call you?</Text>
        <TextInput
          value={name}
          onChangeText={setName}
          placeholder="Your name"
          placeholderTextColor={c.fgFaint}
          autoCapitalize="words"
          returnKeyType="next"
          style={styles.input}
        />

        <Text style={[styles.label, { marginTop: 20 }]}>Body weight</Text>
        <View style={{ position: 'relative', justifyContent: 'center' }}>
          <TextInput
            value={weight}
            onChangeText={(t) => setWeight(t.replace(/[^0-9.]/g, ''))}
            placeholder="0"
            placeholderTextColor={c.fgFaint}
            keyboardType="decimal-pad"
            style={[styles.input, { paddingRight: 46 }, tnum]}
          />
          <Text style={styles.kg}>kg</Text>
        </View>

        <Text style={[styles.label, { marginTop: 20 }]}>Choose your plan</Text>
        <View style={{ gap: 10 }}>
          {plans.map((p) => {
            const sel = p.id === plan
            return (
              <Pressable key={p.id} onPress={() => setPlan(p.id)} style={[styles.planCard, sel && styles.planCardSel]}>
                <View style={[styles.planIcon, sel && styles.planIconSel]}>
                  <Icon name={p.icon || 'dumbbell'} size={22} color={sel ? c.brandCyan : c.fgSecondary} width={1.8} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.planName}>{p.name}</Text>
                  <Text style={styles.planDesc}>{p.desc}</Text>
                </View>
                <View style={[styles.radio, sel && styles.radioSel]}>
                  {sel && <Icon name="check" size={14} color="#04101f" width={3.2} />}
                </View>
              </Pressable>
            )
          })}
        </View>

        <Text style={[styles.label, { marginTop: 20 }]}>Which days do you train?</Text>
        <View style={styles.weekRow}>
          {WEEKDAY_LABELS.map((lab, i) => {
            const on = !!weekdays[i]
            return (
              <Pressable
                key={i}
                onPress={() => toggleDay(i)}
                style={({ pressed }) => [styles.weekDot, on ? styles.weekDotOn : styles.weekDotOff, pressed && { opacity: 0.65 }]}
              >
                <Text style={[styles.weekDotLabel, { color: on ? '#04101f' : c.fgMuted }]}>{lab[0]}</Text>
              </Pressable>
            )
          })}
        </View>
        <Text style={styles.weekHint}>{trainCount} on · {7 - trainCount} off · more rest days lift recoverable volume</Text>

        <Text style={[styles.label, { marginTop: 20 }]}>Ease in with a bridge?</Text>
        <View style={styles.bridgeCard}>
          <View style={styles.bridgeRow}>
            <View style={{ flex: 1, paddingRight: 12 }}>
              <Text style={styles.bridgeTitle}>Include a bridge</Text>
              <Text style={styles.bridgeHint}>A gentle ramp-in block to acclimate before the main program.</Text>
            </View>
            <Switch
              value={bridgeEnabled}
              onValueChange={setBridgeEnabled}
              trackColor={{ true: c.brandCyan, false: 'rgba(255,255,255,0.15)' }}
              thumbColor="#fff"
            />
          </View>
          {bridgeEnabled && (
            <View style={styles.bridgeWeeksRow}>
              <Text style={styles.bridgeTitle}>Bridge length</Text>
              <View style={styles.weeksCtl}>
                <Pressable onPress={() => setBridgeWeeks((w) => Math.max(1, w - 1))} hitSlop={6} style={({ pressed }) => [styles.miniBtn, { opacity: pressed ? 0.6 : 1 }]}>
                  <Text style={styles.miniSign}>−</Text>
                </Pressable>
                <Num style={styles.weeksVal}>{bridgeWeeks}w</Num>
                <Pressable onPress={() => setBridgeWeeks((w) => Math.min(12, w + 1))} hitSlop={6} style={({ pressed }) => [styles.miniBtn, { opacity: pressed ? 0.6 : 1 }]}>
                  <Text style={styles.miniSign}>+</Text>
                </Pressable>
              </View>
            </View>
          )}
        </View>

        <View style={{ marginTop: 28 }}>
          <Button full size="lg" confirm disabled={!canContinue} onPress={() => onComplete({ name: name.trim(), weight: weight.trim(), plan, weekdays, bridgeEnabled, bridgeWeeks })}>
            Continue
          </Button>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  )
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 18, paddingBottom: 40 },
  h1: { fontSize: 30, fontWeight: '700', color: c.fgPrimary, letterSpacing: -0.5 },
  sub: { fontSize: 14, color: c.fgSecondary, marginTop: 6 },
  label: { fontSize: 13.5, fontWeight: '600', color: c.fgSecondary, marginBottom: 9 },
  input: {
    backgroundColor: 'rgba(255,255,255,0.05)', borderWidth: 1, borderColor: c.borderCard,
    borderRadius: radius.lg, paddingVertical: 14, paddingHorizontal: 14,
    color: c.fgPrimary, fontSize: 16, fontWeight: '600',
  },
  kg: { position: 'absolute', right: 14, fontSize: 13, color: c.fgMuted, fontWeight: '600' },
  planCard: {
    flexDirection: 'row', alignItems: 'center', gap: 13, padding: 14,
    backgroundColor: c.surfaceCard, borderWidth: 1, borderColor: c.borderCard, borderRadius: radius.xl, ...shadows.md,
  },
  planCardSel: { borderColor: 'rgba(122,208,238,0.6)', backgroundColor: 'rgba(122,208,238,0.08)' },
  planIcon: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.05)', borderWidth: 1, borderColor: c.borderDivider },
  planIconSel: { backgroundColor: 'rgba(122,208,238,0.16)', borderColor: 'rgba(122,208,238,0.4)' },
  planName: { fontSize: 15.5, fontWeight: '700', color: c.fgPrimary },
  planDesc: { fontSize: 12.5, color: c.fgSecondary, marginTop: 2 },
  radio: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: c.borderCardStrong },
  radioSel: { backgroundColor: c.brandCyan, borderColor: c.brandCyan },
  weekRow: { flexDirection: 'row', gap: 6 },
  weekDot: { flex: 1, height: 40, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  weekDotOn: { backgroundColor: c.brandCyan },
  weekDotOff: { backgroundColor: 'rgba(255,255,255,0.05)', borderWidth: 1, borderColor: c.borderCard },
  weekDotLabel: { fontSize: 13.5, fontWeight: '700' },
  weekHint: { fontSize: 11.5, color: c.fgMuted, marginTop: 9 },
  bridgeCard: { backgroundColor: c.surfaceCard, borderWidth: 1, borderColor: c.borderCard, borderRadius: radius.xl, paddingHorizontal: 16, paddingVertical: 6, ...shadows.md },
  bridgeRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10 },
  bridgeWeeksRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 10, borderTopWidth: 1, borderTopColor: c.borderDivider },
  bridgeTitle: { fontSize: 14, fontWeight: '600', color: c.fgPrimary },
  bridgeHint: { fontSize: 11.5, color: c.fgMuted, marginTop: 2 },
  weeksCtl: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  weeksVal: { fontSize: 13, fontWeight: '700', color: c.fgSecondary, width: 32, textAlign: 'center' },
  miniBtn: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.06)', borderWidth: 1, borderColor: c.borderCard },
  miniSign: { fontSize: 15, fontWeight: '600', color: c.fgPrimary, lineHeight: 17 },
})
