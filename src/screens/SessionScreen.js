import React from 'react'
import { View, Text, Pressable, StyleSheet } from 'react-native'
import { LinearGradient } from 'expo-linear-gradient'
import { c, radius, shadows, grad, tnum } from '../theme'
import { Card, LabelCaps, Button, Num, CircleButton, ProgressBar } from '../components/primitives'
import { Stepper } from '../components/shared'
import Icon from '../components/Icon'
import { PlateStack } from '../components/charts'

function SetRow({ set }) {
  return (
    <View style={styles.setRow}>
      <View style={styles.setHead}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 11, flex: 1 }}>
          <View style={[styles.setChip, { backgroundColor: set.chipBg }]}>
            {set.isDone
              ? <Icon name="check" size={14} color={set.chipColor} width={3.5} />
              : <Num style={{ color: set.chipColor, fontWeight: '700', fontSize: 12 }}>{set.num}</Num>}
          </View>
          <View>
            <Text style={{ fontSize: 13.5, fontWeight: '600', color: c.fgPrimary }}>{set.label}</Text>
            <Num style={{ fontSize: 11, color: c.fgMuted, marginTop: 1 }}>Target {set.target}</Num>
          </View>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          {set.removeWhenOpen && (
            <Pressable onPress={set.requestRemove} style={styles.removeBtn}>
              <Icon name="close" size={14} color={c.brandCoral} width={2.4} />
            </Pressable>
          )}
          <Pressable onPress={set.toggle} style={[styles.perfBtn, { backgroundColor: set.perfBg }]}>
            <Text style={{ fontSize: 12, fontWeight: '700', color: set.perfColor }}>{set.perfLabel}</Text>
          </Pressable>
        </View>
      </View>
      {set.open && (
        <View style={styles.perfBody}>
          {set.mode === 'cardio' ? (
            <Stepper label="Duration" value={set.durMinStr} valueColor={c.brandMint} onDec={set.decM} onInc={set.incM} />
          ) : set.mode === 'duration' ? (
            <>
              <Stepper label="Weight" value={set.weightStr} onDec={set.decW} onInc={set.incW} />
              <Stepper label="Time" value={set.durationStr} valueColor={c.brandMint} onDec={set.decT} onInc={set.incT} topBorder />
              <Stepper label="RPE" value={set.rpeStr} valueColor={c.brandCyan} onDec={set.decP} onInc={set.incP} topBorder />
            </>
          ) : (
            <>
              <Stepper label="Weight" value={set.weightStr} onDec={set.decW} onInc={set.incW} />
              <Stepper label="Reps" value={set.repsStr} onDec={set.decR} onInc={set.incR} topBorder />
              <Stepper label="RPE" value={set.rpeStr} valueColor={c.brandCyan} onDec={set.decP} onInc={set.incP} topBorder />
            </>
          )}
          {set.mode !== 'cardio' && (
            <View style={{ paddingVertical: 10, borderTopWidth: 1, borderTopColor: c.borderDivider }}>
              <Text style={{ fontSize: 12.5, color: c.fgSecondary }}>Plates <Text style={{ color: c.fgFaint }}>(per side, exc. dumbbell)</Text></Text>
              {set.hasPlates ? (
                <View style={{ minHeight: 38, marginTop: 10, justifyContent: 'flex-end' }}>
                  <PlateStack chips={set.plateChips} />
                </View>
              ) : (
                <Text style={{ fontSize: 12, color: c.fgMuted, marginTop: 8 }}>Bodyweight / dumbbell — no plates needed</Text>
              )}
            </View>
          )}
          <Pressable onPress={set.markDone}>
            <LinearGradient colors={grad.actionConfirm} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }} style={styles.doneBtn}>
              <Icon name="check" size={16} color={c.fgOnAccent} width={3} />
              <Text style={styles.doneLabel}>Done · rest <Num style={{ fontWeight: '700', color: c.fgOnAccent }}>{set.restStr}</Num></Text>
            </LinearGradient>
          </Pressable>
        </View>
      )}
    </View>
  )
}

// One labelled mini-bar (tag · progress · score).
function WrBar({ tag, cell }) {
  return (
    <View style={styles.wrMini}>
      <Text style={styles.wrMiniTag}>{tag}</Text>
      <View style={{ flex: 1 }}>
        <ProgressBar pct={cell.pct} height={6} fill={cell.color} />
      </View>
      <Num style={[styles.wrMiniScore, { color: cell.color }]}>{cell.score}</Num>
    </View>
  )
}

// One group/system: its label, then stacked READINESS (incoming freshness) and
// LOAD (expected exhaustion from today's planned session) bars. Used for both the
// muscle groups and the energy systems in the session-header card.
function ReadinessGroup({ row }) {
  return (
    <View style={styles.wrGroup}>
      <Text style={styles.wrGroupLabel} numberOfLines={2}>{row.label}</Text>
      <View style={{ flex: 1, gap: 4 }}>
        <WrBar tag="ready" cell={row.ready} />
        {row.load && <WrBar tag="load" cell={row.load} />}
      </View>
    </View>
  )
}

function ExerciseCard({ ex }) {
  return (
    <Card shadow="md" style={{ borderRadius: radius['3xl'], padding: 16 }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 }}>
        <View style={{ flex: 1 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
            <Text style={{ fontSize: 16, fontWeight: '700', color: c.fgPrimary, letterSpacing: -0.2 }}>{ex.name}</Text>
            {ex.isAnchor && (
              <View style={styles.anchorBadge}>
                <Text style={styles.anchorBadgeTxt}>ANCHOR</Text>
              </View>
            )}
          </View>
          <Text style={{ fontSize: 11.5, marginTop: 4 }}>
            <Text style={{ color: c.fgMuted }}>{ex.histPrefix} · </Text>
            <Num style={{ color: c.fgSecondary }}>{ex.lastLine}</Num>
          </Text>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Text style={[styles.sectionTag, { color: ex.sectionColor }]}>{ex.conditioning ? ex.condLabel : ex.section}</Text>
          {ex.hasInfo && (
            <Pressable onPress={ex.onInfo} hitSlop={8} style={({ pressed }) => [styles.infoPill, { opacity: pressed ? 0.6 : 1 }]}>
              <Icon name="info" size={13} color={c.fgSecondary} width={2} />
            </Pressable>
          )}
        </View>
      </View>

      {/* Until an exercise is calibrated its working weights are placeholder
          defaults, so collapse the card to just the calibration prompt. */}
      {ex.needsCalib ? (
        <Pressable onPress={ex.onCalibrate} style={styles.calibBtn}>
          <Icon name="info" size={15} color={c.brandAmber} width={2} />
          <Text style={styles.calibTxt}>Calibrate RPE for real weights</Text>
        </Pressable>
      ) : (
        <>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginTop: 12 }}>
            {[ex.totalReps, ex.repsRange, ex.rest].map((t, i) => (
              <Num key={i} style={styles.metaChip}>{t}</Num>
            ))}
          </View>

          {ex.showWarmup && (
            <Pressable onPress={ex.warmup} style={styles.warmupBtn}>
              <Icon name="bars" size={15} color={c.brandCyan} width={2} />
              <Text style={{ fontSize: 13, fontWeight: '600', color: c.brandCyan }}>Warm-up calculator</Text>
            </Pressable>
          )}

          <View style={{ marginTop: 14, gap: 8 }}>
            {ex.setRows.map((set, i) => <SetRow key={i} set={set} />)}
            <Pressable onPress={ex.addSet} style={styles.addSet}>
              <Icon name="plus" size={15} color={c.fgSecondary} width={2} />
              <Text style={{ fontSize: 13, fontWeight: '600', color: c.fgSecondary }}>Add set</Text>
            </Pressable>
          </View>
        </>
      )}
    </Card>
  )
}

export default function SessionScreen({ vm }) {
  return (
    <View>
      <View style={styles.header}>
        <CircleButton onPress={vm.back}><Icon name="chevronLeft" size={18} color={c.fgPrimary} width={2} /></CircleButton>
        <View>
          <Text style={{ fontSize: 20, fontWeight: '700', color: c.fgPrimary, letterSpacing: -0.3 }}>Today's Session</Text>
          <Text style={{ fontSize: 12, color: c.fgSecondary }}>Day {vm.dayNum} · {vm.sessionExercises.length} exercises</Text>
        </View>
      </View>

      <Card style={{ borderRadius: radius.xl + 4, padding: 16, marginBottom: 14 }}>
        <LabelCaps>WORKOUT READINESS</LabelCaps>
        <Text style={styles.wrSub}>MUSCLES</Text>
        {vm.workoutReadiness.muscles.map((row, i) => <ReadinessGroup key={'m' + i} row={row} />)}
        <Text style={[styles.wrSub, { marginTop: 14 }]}>ENERGY</Text>
        {vm.workoutReadiness.energy.map((row, i) => <ReadinessGroup key={'e' + i} row={row} />)}
      </Card>

      {vm.sessionFit && (
        <View style={[styles.fitBanner, { borderColor: vm.sessionFit.color + '66', backgroundColor: vm.sessionFit.color + '14' }]}>
          <Icon name={vm.sessionFit.ok ? 'check' : 'info'} size={14} color={vm.sessionFit.color} width={2.4} />
          <Text style={[styles.fitTxt, { color: vm.sessionFit.color }]}>{vm.sessionFit.label}</Text>
        </View>
      )}

      {(() => {
        const resistance = vm.sessionExercises.filter((ex) => !ex.conditioning)
        const conditioning = vm.sessionExercises.filter((ex) => ex.conditioning)
        return (
          <>
            <View style={{ gap: 12, marginBottom: conditioning.length ? 20 : 16 }}>
              {resistance.map((ex, i) => <ExerciseCard key={'r' + i} ex={ex} />)}
            </View>
            {conditioning.length > 0 && (
              <View style={{ marginBottom: 16 }}>
                <View style={styles.condDivider} />
                <View style={styles.condHead}>
                  <Icon name="clock" size={15} color={c.brandMint} width={2} />
                  <Text style={styles.condHeadTxt}>CONDITIONING · uses your spare time</Text>
                </View>
                <View style={{ gap: 12 }}>
                  {conditioning.map((ex, i) => <ExerciseCard key={'c' + i} ex={ex} />)}
                </View>
              </View>
            )}
          </>
        )
      })()}

      {vm.sessionStarted ? (
        <View style={styles.loggedBanner}>
          <Icon name="check" size={18} color={c.brandMint} width={2} />
          <Text style={{ fontSize: 14, fontWeight: '600', color: c.brandMint }}>Session logged — nice work</Text>
        </View>
      ) : (
        <Button full size="lg" onPress={vm.goSummary}>Finish session</Button>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingTop: 4, paddingBottom: 16 },
  wrSub: { fontSize: 9.5, fontWeight: '700', letterSpacing: 0.7, color: c.fgMuted, marginTop: 14, marginBottom: 6 },
  wrGroup: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingVertical: 6 },
  wrGroupLabel: { width: 80, fontSize: 12, color: c.fgSecondary, fontWeight: '600', paddingTop: 1 },
  wrMini: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  wrMiniTag: { width: 34, fontSize: 9, fontWeight: '600', letterSpacing: 0.4, color: c.fgFaint, textTransform: 'uppercase' },
  wrMiniScore: { width: 24, fontSize: 12, fontWeight: '700', textAlign: 'right' },
  sectionTag: { fontSize: 9, fontWeight: '700', letterSpacing: 0.6, textTransform: 'uppercase', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.05)', borderWidth: 1, borderColor: c.borderDivider, overflow: 'hidden' },
  anchorBadge: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 999, backgroundColor: c.brandCoral + '22', borderWidth: 1, borderColor: c.brandCoral + '66' },
  anchorBadgeTxt: { fontSize: 8.5, fontWeight: '800', letterSpacing: 0.7, color: c.brandCoral },
  infoPill: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.05)', borderWidth: 1, borderColor: c.borderDivider },
  metaChip: { fontSize: 11.5, color: c.fgSecondary, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8, backgroundColor: 'rgba(255,255,255,0.05)', borderWidth: 1, borderColor: c.borderDivider, overflow: 'hidden' },
  warmupBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 12, padding: 10, borderRadius: 10, backgroundColor: 'rgba(255,255,255,0.04)', borderWidth: 1, borderColor: c.borderCard },
  calibBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 12, padding: 11, borderRadius: 10, backgroundColor: 'rgba(252,211,77,0.12)', borderWidth: 1, borderColor: 'rgba(252,211,77,0.4)' },
  calibTxt: { fontSize: 13, fontWeight: '700', color: c.brandAmber },
  setRow: { backgroundColor: 'rgba(255,255,255,0.03)', borderWidth: 1, borderColor: c.borderDivider, borderRadius: radius.lg, overflow: 'hidden' },
  setHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 11, paddingHorizontal: 13 },
  setChip: { width: 24, height: 24, borderRadius: 7, alignItems: 'center', justifyContent: 'center' },
  removeBtn: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(240,143,110,0.12)', borderWidth: 1, borderColor: 'rgba(240,143,110,0.35)' },
  perfBtn: { paddingVertical: 7, paddingHorizontal: 13, borderRadius: 999, borderWidth: 1, borderColor: c.borderCard },
  perfBody: { paddingHorizontal: 14, paddingBottom: 12, borderTopWidth: 1, borderTopColor: c.borderDivider },
  doneBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 6, padding: 11, borderRadius: 10, ...shadows.confirm },
  doneLabel: { fontSize: 14, fontWeight: '700', color: c.fgOnAccent },
  addSet: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, padding: 11, borderRadius: radius.lg, backgroundColor: 'rgba(255,255,255,0.03)', borderWidth: 1, borderColor: c.borderCard, borderStyle: 'dashed' },
  loggedBanner: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, paddingHorizontal: 16, backgroundColor: c.brandMintBg, borderWidth: 1, borderColor: 'rgba(122,223,176,0.5)', borderRadius: radius.xl },
  fitBanner: { flexDirection: 'row', alignItems: 'center', gap: 9, paddingVertical: 11, paddingHorizontal: 14, borderWidth: 1, borderRadius: radius.lg, marginBottom: 12 },
  fitTxt: { fontSize: 12.5, fontWeight: '600' },
  condDivider: { height: 1, backgroundColor: c.borderDivider, marginBottom: 16, marginHorizontal: 2 },
  condHead: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10, paddingHorizontal: 2 },
  condHeadTxt: { fontSize: 11, fontWeight: '700', letterSpacing: 0.6, color: c.brandMint },
})
