import React from 'react'
import { View, Text, Pressable, StyleSheet } from 'react-native'
import { LinearGradient } from 'expo-linear-gradient'
import { c, radius, shadows, grad, tnum } from '../theme'
import { Card, LabelCaps, Button, Num, CircleButton, ProgressBar } from '../components/primitives'
import { Stepper } from '../components/shared'
import Icon from '../components/Icon'
import { PlateStack } from '../components/charts'

// First-time RPE calibration: lift the suggested load, log reps + RPE, and the
// projection climbs toward RPE 9 with a confidence read-out. Continue is always
// available (overload allowed); a low-confidence tap is gated by a confirm modal
// rendered at the Forge root. Rest timer (RestTimer) is also a root overlay.
export default function RpeCalibrationScreen({ vm }) {
  return (
    <View>
      <View style={styles.header}>
        <CircleButton onPress={vm.calibBack}><Icon name="chevronLeft" size={18} color={c.fgPrimary} width={2} /></CircleButton>
        <View>
          <Text style={styles.title}>Calibrating RPE</Text>
          <Text style={styles.subtitle}>{vm.calibExName}</Text>
        </View>
      </View>

      {/* hero: the load to attempt next (editable) */}
      <Card shadow="md" style={styles.hero}>
        <LabelCaps color={c.brandCyan}>NEXT SET</LabelCaps>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8, marginTop: 4 }}>
          <Num style={styles.heroLoad}>{vm.calibWeightLabel}</Num>
        </View>
        <Text style={styles.heroSub}>
          Target {vm.calibTargetReps} reps · aiming for RPE 9{vm.calibSuggestedHint ? ` · ${vm.calibSuggestedHint}` : ''}
        </Text>
        {vm.calibPlateChips.length > 0 && <View style={{ marginTop: 10 }}><PlateStack chips={vm.calibPlateChips} /></View>}
      </Card>

      {/* logger: adjust the actual weight, then report reps + RPE for the set you just did */}
      <Card style={{ marginTop: 12, paddingVertical: 6 }}>
        <Stepper label="Weight" value={vm.calibWeightStr} onDec={vm.decCalibWeight} onInc={vm.incCalibWeight} />
        <Stepper label="Reps done" value={vm.calibRepsStr} onDec={vm.decCalibReps} onInc={vm.incCalibReps} topBorder />
        <Stepper label="RPE (5 easy · 10 failure)" value={vm.calibRpeStr} valueColor={c.brandCyan} onDec={vm.decCalibRpe} onInc={vm.incCalibRpe} topBorder />
      </Card>

      <Pressable onPress={vm.restActive ? undefined : vm.logCalibSet} disabled={vm.restActive} style={({ pressed }) => [{ marginTop: 12, opacity: vm.restActive ? 0.4 : pressed ? 0.85 : 1 }]}>
        <LinearGradient colors={grad.actionConfirm} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }} style={[styles.logBtn, shadows.confirm]}>
          <Text style={styles.logLabel}>{vm.restActive ? 'Resting…' : `Log set & rest · ${vm.calibNextRestStr}`}</Text>
        </LinearGradient>
      </Pressable>

      {/* confidence + running estimate */}
      <Card style={{ marginTop: 12 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
          <LabelCaps>CONFIDENCE</LabelCaps>
          <Text style={{ fontSize: 12.5, fontWeight: '700', color: vm.calibConfidenceColor }}>{vm.calibConfidenceLabel}</Text>
        </View>
        <ProgressBar pct={vm.calibConfidencePct} height={6} fill={vm.calibConfidenceColor} />
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 10 }}>
          <Text style={styles.estLabel}>Est. 1RM</Text>
          <Num style={styles.estVal}>{vm.calibE1rmStr}</Num>
        </View>
      </Card>

      {/* sets logged this session */}
      <LabelCaps style={{ marginTop: 18, marginBottom: 10 }}>SETS LOGGED</LabelCaps>
      {vm.calibSets.length === 0 ? (
        <Text style={styles.empty}>Lift the suggested load, then log your reps and RPE.</Text>
      ) : (
        <View style={{ gap: 8, marginBottom: 18 }}>
          {vm.calibSets.map((o, i) => (
            <View key={i} style={styles.row}>
              <View style={styles.chip}><Num style={styles.chipNum}>{o.num}</Num></View>
              <Num style={{ flex: 1, fontSize: 14.5, fontWeight: '600', color: c.fgPrimary }}>{o.line}</Num>
              <Num style={styles.rowE1rm}>{o.e1rmStr}</Num>
            </View>
          ))}
        </View>
      )}

      <Button full size="lg" onPress={vm.continueCalib}>Continue</Button>
    </View>
  )
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingTop: 4, paddingBottom: 18 },
  title: { fontSize: 20, fontWeight: '700', color: c.fgPrimary, letterSpacing: -0.3 },
  subtitle: { fontSize: 12, color: c.fgSecondary },
  hero: { borderRadius: radius['2xl'], padding: 18, borderColor: 'rgba(122,208,238,0.35)', backgroundColor: 'rgba(122,208,238,0.08)' },
  heroLoad: { fontSize: 34, fontWeight: '800', color: c.fgPrimary, letterSpacing: -0.5, ...tnum },
  heroSub: { fontSize: 12.5, color: c.fgSecondary, marginTop: 4 },
  logBtn: { borderRadius: radius.lg, alignItems: 'center', justifyContent: 'center', paddingVertical: 14 },
  logLabel: { fontSize: 15, fontWeight: '700', color: c.fgOnAccent, letterSpacing: 0.1 },
  estLabel: { fontSize: 12.5, color: c.fgSecondary },
  estVal: { fontSize: 14, fontWeight: '700', color: c.fgPrimary },
  empty: { fontSize: 13, color: c.fgMuted, marginBottom: 18 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 13, paddingHorizontal: 14, backgroundColor: c.surfaceCard, borderWidth: 1, borderColor: c.borderCard, borderRadius: radius.lg, ...shadows.md },
  chip: { width: 24, height: 24, borderRadius: 7, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(122,208,238,0.16)' },
  chipNum: { color: c.brandCyan, fontWeight: '700', fontSize: 12 },
  rowE1rm: { fontSize: 11.5, color: c.fgMuted },
})
