import React from 'react'
import { View, Text, Pressable, StyleSheet } from 'react-native'
import { c, radius, shadows, tnum } from '../theme'
import { Card, LabelCaps, Button, Num, ProgressBar } from '../components/primitives'
import { Legend, Divider } from '../components/shared'
import Icon from '../components/Icon'
import { ProgramChart, programLegend } from '../components/charts'

export default function TrainScreen({ vm }) {
  return (
    <View>
      <View style={{ paddingTop: 8, paddingBottom: 4 }}>
        <LabelCaps color={c.brandCyan} style={{ marginBottom: 4 }}>
          {vm.today ? `TODAY · ${vm.today.phaseShort.toUpperCase()} · ${vm.today.statusLabel.toUpperCase()}` : 'TODAY · BRIDGE W3 D1'}
        </LabelCaps>
        <Text style={styles.h1}>{vm.today ? vm.today.title : 'Lower Power'}</Text>
        <Text style={styles.sub}>{vm.today ? vm.today.subtitle : `5 exercises · ~70 min · ${vm.todayShort}`}</Text>
      </View>

      {vm.today && (
        <>
          <View style={styles.macroRow}>
            <Text style={styles.macroMeta}>{vm.today.weekLabel}</Text>
            <Text style={styles.macroMeta}>Intensity <Num style={styles.macroVal}>{vm.today.intensityPct}%</Num> 1RM</Text>
            <Text style={styles.macroMeta}>RIR <Num style={styles.macroVal}>{vm.today.rirLabel}</Num></Text>
          </View>
          <Text style={styles.volNote}>Volume <Num style={styles.macroVal}>{vm.today.volumeLabel}</Num></Text>
          <Text style={styles.volNote}>Strength <Num style={styles.macroVal}>{vm.today.strengthPct}%</Num> of ceiling{vm.today.readinessDelta !== 0 ? ` · readiness ${vm.today.readinessDelta > 0 ? '+' : ''}${vm.today.readinessDelta}%` : ''}</Text>
        </>
      )}

      {vm.activeSession ? (
        <View style={{ marginTop: 14, marginBottom: 18, gap: 10 }}>
          <View style={styles.resumeNote}>
            <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: c.brandMint }} />
            <Text style={styles.resumeNoteTxt}>Session in progress · {vm.activeSessionNote}</Text>
          </View>
          <Button full size="lg" onPress={vm.resumeSession}>Resume session</Button>
          <Pressable onPress={vm.startNewSession} style={{ alignItems: 'center', paddingVertical: 4 }}>
            <Text style={styles.startNew}>Start a new session</Text>
          </Pressable>
        </View>
      ) : (
        <View style={{ marginTop: 14, marginBottom: 18 }}>
          <Button full size="lg" onPress={vm.goCheckin}>Start session</Button>
        </View>
      )}

      <LabelCaps style={{ marginBottom: 12 }}>TODAY'S LINE-UP</LabelCaps>
      {(() => {
        const all = vm.today ? vm.today.exercises : vm.exercisePills
        const resistance = all.filter((ex) => !ex.conditioning)
        const conditioning = all.filter((ex) => ex.conditioning)
        const Pills = ({ items }) => (
          <View style={styles.pillWrap}>
            {items.map((ex, i) => (
              <View key={i} style={styles.linePill}>
                <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: ex.color }} />
                <Text style={{ fontSize: 12.5, color: c.fgPrimary, fontWeight: '500' }}>{ex.name}</Text>
                {ex.sets != null && <Num style={styles.lineSets}>{ex.sets}×</Num>}
              </View>
            ))}
          </View>
        )
        // split the lifts from the spare-time conditioning with a hairline separator
        return conditioning.length > 0 ? (
          <>
            <Pills items={resistance} />
            <View style={styles.lineupDivider} />
            <Pills items={conditioning} />
          </>
        ) : (
          <Pills items={all} />
        )
      })()}

      <Divider style={{ marginVertical: 22 }} />

      <View style={[styles.rowBetween, { paddingBottom: 2 }]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Text style={styles.h2}>My Program</Text>
          <Icon name="info" size={17} color={c.fgMuted} width={1.6} />
        </View>
        <Pressable onPress={vm.goPlan} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <Text style={{ fontSize: 13, fontWeight: '600', color: c.brandCyan }}>Edit blocks</Text>
          <Icon name="chevronRight" size={14} color={c.brandCyan} width={1.8} />
        </Pressable>
      </View>

      <View style={{ paddingVertical: 16 }}>
        <Text style={styles.daysOut}><Num style={{ fontSize: 34, fontWeight: '700', letterSpacing: -0.6 }}>{vm.daysOut}</Num> Days Out</Text>
        <Text style={{ fontSize: 14, color: c.fgSecondary, marginTop: 2 }}>{vm.targetDate}</Text>
      </View>

      <Card style={{ marginBottom: 14 }}>
        {/* volume-model switch — flip between the two volume definitions */}
        <View style={styles.volSeg}>
          {vm.volumeToggle.map((m) => (
            <Pressable key={m.id} onPress={m.onPress} style={[styles.volSegItem, m.active && styles.volSegItemOn]}>
              <Text style={[styles.volSegLabel, { color: m.active ? '#04101f' : c.fgSecondary }]}>{m.label}</Text>
              <Text style={[styles.volSegSub, { color: m.active ? 'rgba(4,16,31,0.7)' : c.fgMuted }]}>{m.sub}</Text>
            </Pressable>
          ))}
        </View>
        <ProgramChart cd={vm.cd} lift={vm.lift} big program={vm.program} volumeModel={vm.volumeModel} />
        <View style={{ marginTop: 16 }}>
          <Legend items={programLegend(vm.legend, vm.volumeModel)} />
        </View>
        <View style={styles.liftTabs}>
          {vm.liftTabs.map((lt) => (
            <Pressable key={lt.key} onPress={lt.onPress} style={{ flex: 1, alignItems: 'center', paddingVertical: 7 }}>
              <Text style={{ fontSize: 13, fontWeight: '700', color: lt.color }}>{lt.label}</Text>
            </Pressable>
          ))}
        </View>
      </Card>

      {vm.phaseList.map((ph, i) => (
        <View key={i} style={[styles.phaseCard, { borderColor: ph.borderActive ? 'rgba(122,208,238,0.4)' : c.borderCard }]}>
          <View style={[styles.rowBetween, { marginBottom: 10 }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: ph.dot }} />
              <Text style={{ fontSize: 15, fontWeight: '600', color: c.fgPrimary }}>{ph.name}</Text>
            </View>
            <Text style={{ fontSize: 11, fontWeight: '700', letterSpacing: 0.4, textTransform: 'uppercase', color: ph.statusColor }}>{ph.status}</Text>
          </View>
          <ProgressBar pct={ph.pctStr} height={6} />
          <View style={[styles.rowBetween, { marginTop: 8 }]}>
            <Text style={{ fontSize: 11.5, color: c.fgMuted }}>{ph.weeksLabel}</Text>
            <Num style={{ fontSize: 11.5, color: c.fgSecondary, fontWeight: '600' }}>{ph.pctStr}</Num>
          </View>
        </View>
      ))}
    </View>
  )
}

const styles = StyleSheet.create({
  h1: { fontSize: 26, fontWeight: '700', color: c.fgPrimary, letterSpacing: -0.4 },
  h2: { fontSize: 17, fontWeight: '600', color: c.fgPrimary },
  sub: { fontSize: 12.5, color: c.fgSecondary, marginTop: 3 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  pillWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  lineupDivider: { height: 1, backgroundColor: c.borderDivider, marginVertical: 12 },
  linePill: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 13, paddingVertical: 9, borderRadius: 999, backgroundColor: c.surfaceCard, borderWidth: 1, borderColor: c.borderCard },
  lineSets: { fontSize: 11, color: c.fgMuted, fontWeight: '700' },
  macroRow: { flexDirection: 'row', alignItems: 'center', gap: 16, marginTop: 12 },
  macroMeta: { fontSize: 12, color: c.fgMuted },
  macroVal: { fontSize: 13, color: c.fgSecondary, fontWeight: '700' },
  volNote: { fontSize: 12, color: c.fgMuted, marginTop: 5 },
  daysOut: { fontSize: 34, fontWeight: '700', color: c.fgPrimary, letterSpacing: -0.6 },
  liftTabs: { flexDirection: 'row', gap: 6, marginTop: 16, paddingTop: 14, borderTopWidth: 1, borderTopColor: c.borderDivider },
  volSeg: { flexDirection: 'row', gap: 4, padding: 3, marginBottom: 14, backgroundColor: 'rgba(255,255,255,0.05)', borderRadius: radius.lg, borderWidth: 1, borderColor: c.borderCard },
  volSegItem: { flex: 1, alignItems: 'center', paddingVertical: 6, borderRadius: radius.md },
  volSegItemOn: { backgroundColor: c.brandCyan },
  volSegLabel: { fontSize: 12.5, fontWeight: '700' },
  volSegSub: { fontSize: 9.5, fontWeight: '600', marginTop: 1 },
  phaseCard: { backgroundColor: c.surfaceCard, borderWidth: 1, borderRadius: radius['2xl'], padding: 14, paddingHorizontal: 16, marginBottom: 10, ...shadows.md },
  resumeNote: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 9, borderRadius: radius.lg, backgroundColor: c.brandMintBg, borderWidth: 1, borderColor: 'rgba(122,223,176,0.4)' },
  resumeNoteTxt: { fontSize: 12.5, fontWeight: '600', color: c.brandMint },
  startNew: { fontSize: 13, fontWeight: '600', color: c.fgMuted },
})
