import React from 'react'
import { View, Text, Pressable, Switch, StyleSheet } from 'react-native'
import Slider from '@react-native-community/slider'
import { c, radius, shadows } from '../theme'
import { Num, LabelCaps } from '../components/primitives'
import Icon from '../components/Icon'

export default function PlanScreen({ vm }) {
  return (
    <View>
      <View style={styles.header}>
        <Pressable onPress={vm.back} style={({ pressed }) => [styles.circle, { opacity: pressed ? 0.6 : 1 }]}>
          <Icon name="chevronLeft" size={18} color={c.fgPrimary} width={2} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>{vm.planName}</Text>
          <Text style={styles.subtitle}>Periodization & per-muscle emphasis</Text>
        </View>
      </View>

      {/* Periodization — phases are DERIVED from the rulebook + bridge config */}
      <View style={styles.card}>
        <View style={styles.sectionHead}>
          <LabelCaps>Periodization · {vm.periodizationVm.totalWeeks} wks</LabelCaps>
          <Pressable onPress={vm.resetPeriodization} hitSlop={8} style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}>
            <Text style={styles.reset}>Reset</Text>
          </Pressable>
        </View>

        {/* bridge config — the only periodization input */}
        <View style={styles.bridgeRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.bridgeLabel}>Include a bridge</Text>
            <Text style={styles.bridgeHint}>Acclimate to the program when starting fresh</Text>
          </View>
          <Switch
            value={vm.periodizationVm.bridgeEnabled}
            onValueChange={vm.setBridgeEnabled}
            trackColor={{ true: c.brandCyan, false: 'rgba(255,255,255,0.15)' }}
            thumbColor="#fff"
          />
        </View>
        {vm.periodizationVm.bridgeEnabled && (
          <View style={styles.bridgeWeeksRow}>
            <Text style={styles.bridgeLabel}>Bridge length</Text>
            <View style={styles.weeksCtl}>
              <Pressable onPress={() => vm.setBridgeWeeks(-1)} style={({ pressed }) => [styles.miniBtn, { opacity: pressed ? 0.6 : 1 }]}>
                <Text style={styles.miniSign}>−</Text>
              </Pressable>
              <Num style={styles.weeksVal}>{vm.periodizationVm.bridgeWeeks}w</Num>
              <Pressable onPress={() => vm.setBridgeWeeks(1)} style={({ pressed }) => [styles.miniBtn, { opacity: pressed ? 0.6 : 1 }]}>
                <Text style={styles.miniSign}>+</Text>
              </Pressable>
            </View>
          </View>
        )}

        {/* training days — select the weekdays you train; off days respire MRV */}
        <View style={styles.bridgeRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.bridgeLabel}>Training days</Text>
            <Text style={styles.bridgeHint}>{vm.periodizationVm.trainingDays} on · {vm.periodizationVm.offDays} off · more rest lifts MRV</Text>
          </View>
        </View>
        <View style={styles.weekDots}>
          {vm.periodizationVm.weekDays.map((d, i) => (
            <Pressable
              key={i}
              onPress={() => vm.toggleWeekday(i)}
              style={({ pressed }) => [styles.weekDot, d.train ? styles.weekDotOn : styles.weekDotOff, pressed && { opacity: 0.65 }]}
            >
              <Text style={[styles.weekDotLabel, { color: d.train ? '#04101f' : c.fgMuted }]}>{d.label[0]}</Text>
            </Pressable>
          ))}
        </View>

        {/* recoverability — governs how fast systemic fatigue accrues → emergent block length */}
        <View style={[styles.bridgeRow, { marginTop: 4 }]}>
          <View style={{ flex: 1 }}>
            <Text style={styles.bridgeLabel}>Recoverability</Text>
            <Text style={styles.bridgeHint}>{vm.periodizationVm.recoverabilityLabel}</Text>
          </View>
        </View>
        <Slider
          style={{ width: '100%', height: 32, marginTop: 2 }}
          minimumValue={0} maximumValue={1} step={0.05}
          value={vm.periodizationVm.recoverability}
          onValueChange={vm.setRecoverability}
          onSlidingComplete={vm.commitRecoverability}
          minimumTrackTintColor={c.brandCyan} maximumTrackTintColor={c.progressTrack} thumbTintColor={c.brandCyan}
        />

        {/* derived schedule strip */}
        <View style={styles.strip}>
          {vm.periodizationVm.strip.map((seg, i) => (
            <View key={i} style={[styles.stripSeg, { width: seg.widthPct, backgroundColor: seg.color }]}>
              <Text style={styles.stripLabel} numberOfLines={1}>{seg.label}</Text>
            </View>
          ))}
        </View>

        {/* derived phases (read-only) */}
        {vm.periodizationVm.phases.map((p) => (
          <View key={p.index} style={[styles.phaseRow, p.active && styles.phaseRowActive]}>
            <View style={[styles.blockDot, { backgroundColor: p.color, marginTop: 4 }]} />
            <View style={{ flex: 1 }}>
              <View style={styles.phaseTop}>
                <Text style={styles.blockName}>{p.type}{p.active ? '  · now' : ''}</Text>
                <Text style={styles.phaseMeta}>{p.weekRange} · {p.weeks}w</Text>
              </View>
              <Text style={styles.phaseIntent}>{p.intent}</Text>
              <Text style={styles.phaseLandmarks}>MEV {p.mev} · MRV {p.mrv} sets/muscle/wk</Text>
            </View>
          </View>
        ))}
        <Text style={styles.blockHint}>Phases are derived from the periodization rulebook</Text>
      </View>

      {/* Session shaping — time to fill, changeover cost, and anti-sprawl cap */}
      <View style={styles.card}>
        <View style={styles.bridgeWeeksRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.bridgeLabel}>Session length</Text>
            <Text style={styles.bridgeHint}>Expected gym time — the planner fills it up to recoverable volume. Adjustable per session at check-in.</Text>
          </View>
          <View style={styles.weeksCtl}>
            <Pressable onPress={() => vm.setSessionHours(-0.5)} style={({ pressed }) => [styles.miniBtn, { opacity: pressed ? 0.6 : 1 }]}>
              <Text style={styles.miniSign}>−</Text>
            </Pressable>
            <Num style={styles.weeksVal}>{vm.sessionHoursLabel}</Num>
            <Pressable onPress={() => vm.setSessionHours(0.5)} style={({ pressed }) => [styles.miniBtn, { opacity: pressed ? 0.6 : 1 }]}>
              <Text style={styles.miniSign}>+</Text>
            </Pressable>
          </View>
        </View>

        <View style={[styles.bridgeWeeksRow, { borderTopWidth: 1, borderTopColor: c.borderDivider, marginTop: 14, paddingTop: 14 }]}>
          <View style={{ flex: 1 }}>
            <Text style={styles.bridgeLabel}>Changeover time</Text>
            <Text style={styles.bridgeHint}>Teardown/setup per barbell or machine movement — favours fewer, deeper lifts. Free-weight/bodyweight exempt.</Text>
          </View>
          <View style={styles.weeksCtl}>
            <Pressable onPress={() => vm.setChangeoverMin(-0.5)} style={({ pressed }) => [styles.miniBtn, { opacity: pressed ? 0.6 : 1 }]}>
              <Text style={styles.miniSign}>−</Text>
            </Pressable>
            <Num style={styles.weeksVal}>{vm.changeoverLabel}</Num>
            <Pressable onPress={() => vm.setChangeoverMin(0.5)} style={({ pressed }) => [styles.miniBtn, { opacity: pressed ? 0.6 : 1 }]}>
              <Text style={styles.miniSign}>+</Text>
            </Pressable>
          </View>
        </View>

        <View style={[styles.bridgeWeeksRow, { borderTopWidth: 1, borderTopColor: c.borderDivider, marginTop: 14, paddingTop: 14 }]}>
          <View style={{ flex: 1 }}>
            <Text style={styles.bridgeLabel}>Exercise soft-cap</Text>
            <Text style={styles.bridgeHint}>Movements before the counter-weight discourages adding more. Raise for more variety, lower for a tighter session.</Text>
          </View>
          <View style={styles.weeksCtl}>
            <Pressable onPress={() => vm.setExerciseSoftCap(-1)} style={({ pressed }) => [styles.miniBtn, { opacity: pressed ? 0.6 : 1 }]}>
              <Text style={styles.miniSign}>−</Text>
            </Pressable>
            <Num style={styles.weeksVal}>{vm.exerciseSoftCapLabel}</Num>
            <Pressable onPress={() => vm.setExerciseSoftCap(1)} style={({ pressed }) => [styles.miniBtn, { opacity: pressed ? 0.6 : 1 }]}>
              <Text style={styles.miniSign}>+</Text>
            </Pressable>
          </View>
        </View>
      </View>

      <View style={styles.sectionHead}>
        <LabelCaps>Muscle emphasis</LabelCaps>
        <Pressable onPress={vm.resetPlanWeights} hitSlop={8} style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}>
          <Text style={styles.reset}>Reset</Text>
        </Pressable>
      </View>

      {vm.planGroups.map((g) => (
        <View key={g.title} style={styles.card}>
          <LabelCaps style={{ marginBottom: 6 }}>{g.title}</LabelCaps>
          {g.rows.map((r) => (
            <View key={r.slug} style={styles.row}>
              <View style={styles.rowTop}>
                <Text style={styles.muscle}>{r.label}</Text>
                <Num style={styles.value}>{r.value}</Num>
              </View>
              <Slider
                style={styles.slider}
                minimumValue={0}
                maximumValue={vm.maxTarget}
                step={1}
                value={r.value}
                onValueChange={(v) => vm.setPlanWeight(r.slug, v)}
                onSlidingComplete={vm.commitPlanWeights}
                minimumTrackTintColor={c.brandCyan}
                maximumTrackTintColor={c.progressTrack}
                thumbTintColor={c.brandCyan}
              />
            </View>
          ))}
        </View>
      ))}

      {/* Energy systems — how the spare session time is split across conditioning */}
      <View style={styles.sectionHead}>
        <LabelCaps>Energy systems</LabelCaps>
      </View>
      <View style={styles.card}>
        <Text style={[styles.bridgeHint, { marginBottom: 8 }]}>Spare time after the resistance block is filled with these, on separate fatigue budgets. 0 turns a system off.</Text>
        {vm.energyRows.map((r) => (
          <View key={r.slug} style={styles.row}>
            <View style={styles.rowTop}>
              <Text style={styles.muscle}>{r.label} <Text style={styles.energyHint}>· {r.hint}</Text></Text>
              <Num style={[styles.value, r.off && { color: c.fgMuted }]}>{r.off ? 'off' : r.value}</Num>
            </View>
            <Slider
              style={styles.slider}
              minimumValue={0}
              maximumValue={vm.maxTarget}
              step={1}
              value={r.value}
              onValueChange={(v) => vm.setEnergyWeight(r.slug, v)}
              onSlidingComplete={vm.commitEnergyWeights}
              minimumTrackTintColor={c.brandMint}
              maximumTrackTintColor={c.progressTrack}
              thumbTintColor={c.brandMint}
            />
          </View>
        ))}
      </View>

      {/* Live engine preview */}
      <View style={[styles.card, styles.previewCard]}>
        <View style={styles.previewHead}>
          <LabelCaps color={c.brandMint}>Resulting plan · preview</LabelCaps>
          {vm.planPreview && (
            <Text style={styles.previewMeta}>{vm.planPreview.regime} · fresh · {vm.planPreview.used}/{vm.planPreview.budget}m</Text>
          )}
        </View>
        <Text style={styles.previewNote}>What the daily engine picks from a fresh, 90-minute session with these weights.</Text>
        {!vm.planPreview && <Text style={styles.empty}>Loading exercise library…</Text>}
        {vm.planPreview && vm.planPreview.rows.length === 0 && <Text style={styles.empty}>No exercises selected — raise some targets.</Text>}
        {vm.planPreview && vm.planPreview.rows.map((p, i) => (
          <View key={i} style={styles.prow}>
            <View style={styles.dot} />
            <View style={{ flex: 1 }}>
              <Text style={styles.pname}>{p.name}</Text>
              <Text style={styles.pmuscles}>{p.muscles}</Text>
            </View>
            <Num style={styles.pdetail}>{p.detail}</Num>
          </View>
        ))}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingTop: 4, paddingBottom: 18 },
  circle: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: c.surfaceCard, borderWidth: 1, borderColor: c.borderCard },
  title: { fontSize: 20, fontWeight: '700', color: c.fgPrimary, letterSpacing: -0.3 },
  subtitle: { fontSize: 12, color: c.fgSecondary },
  reset: { fontSize: 13, fontWeight: '600', color: c.brandCyan },
  card: { backgroundColor: c.surfaceCard, borderWidth: 1, borderColor: c.borderCard, borderRadius: radius['2xl'], padding: 16, paddingHorizontal: 18, marginBottom: 12, ...shadows.md },
  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8, marginTop: 4 },
  strip: { flexDirection: 'row', height: 22, borderRadius: 6, overflow: 'hidden', marginBottom: 12, marginTop: 4, gap: 1 },
  stripSeg: { height: '100%', alignItems: 'center', justifyContent: 'center' },
  stripLabel: { fontSize: 8.5, fontWeight: '700', color: 'rgba(0,0,0,0.6)' },
  blockDot: { width: 9, height: 9, borderRadius: 3 },
  blockName: { fontSize: 14, fontWeight: '600', color: c.fgPrimary },
  weeksCtl: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  weeksVal: { fontSize: 13, fontWeight: '700', color: c.fgSecondary, width: 30, textAlign: 'center' },
  miniBtn: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.06)', borderWidth: 1, borderColor: c.borderCard },
  miniSign: { fontSize: 15, fontWeight: '600', color: c.fgPrimary, lineHeight: 17 },
  bridgeRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 6 },
  bridgeLabel: { fontSize: 14, fontWeight: '600', color: c.fgPrimary },
  bridgeHint: { fontSize: 11.5, color: c.fgMuted, marginTop: 2 },
  bridgeWeeksRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 8, paddingBottom: 4 },
  weekDots: { flexDirection: 'row', gap: 6, marginTop: 10, marginBottom: 6 },
  weekDot: { flex: 1, height: 34, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  weekDotOn: { backgroundColor: c.brandCyan },
  weekDotOff: { backgroundColor: 'rgba(255,255,255,0.05)', borderWidth: 1, borderColor: c.borderCard },
  weekDotLabel: { fontSize: 13, fontWeight: '700' },
  phaseRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingVertical: 9, borderTopWidth: 1, borderTopColor: c.borderDivider },
  phaseRowActive: { backgroundColor: 'rgba(122,208,238,0.06)', marginHorizontal: -8, paddingHorizontal: 8, borderRadius: 8 },
  phaseTop: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  phaseMeta: { fontSize: 11.5, color: c.fgSecondary, fontWeight: '600' },
  phaseIntent: { fontSize: 11.5, color: c.fgMuted, marginTop: 3, lineHeight: 16 },
  phaseLandmarks: { fontSize: 11, color: c.fgFaint, marginTop: 4, fontWeight: '600' },
  blockHint: { fontSize: 11, color: c.fgFaint, textAlign: 'center', marginTop: 10 },
  row: { marginTop: 8 },
  rowTop: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  muscle: { fontSize: 14, fontWeight: '600', color: c.fgPrimary },
  energyHint: { fontSize: 11, fontWeight: '400', color: c.fgMuted },
  value: { fontSize: 16, fontWeight: '700', color: c.brandCyan },
  slider: { width: '100%', height: 32, marginTop: 2 },
  previewCard: { borderColor: 'rgba(122,223,176,0.28)', backgroundColor: 'rgba(122,223,176,0.05)', marginBottom: 24 },
  previewHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  previewMeta: { fontSize: 11, color: c.fgSecondary, fontWeight: '600' },
  previewNote: { fontSize: 11.5, color: c.fgMuted, marginTop: 4, marginBottom: 6, lineHeight: 16 },
  empty: { fontSize: 13, color: c.fgMuted, paddingVertical: 10 },
  prow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, borderTopWidth: 1, borderTopColor: c.borderDivider },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: c.brandMint },
  pname: { fontSize: 13.5, fontWeight: '600', color: c.fgPrimary },
  pmuscles: { fontSize: 11, color: c.fgSecondary, marginTop: 1 },
  pdetail: { fontSize: 12, color: c.fgSecondary, fontWeight: '600' },
})
