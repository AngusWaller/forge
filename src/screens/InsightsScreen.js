import React from 'react'
import { View, Text, Pressable, StyleSheet } from 'react-native'
import { c, radius, shadows, tnum } from '../theme'
import { Card, LabelCaps, Num } from '../components/primitives'
import { Legend } from '../components/shared'
import Icon from '../components/Icon'
import { VolumeChart } from '../components/charts'

export default function InsightsScreen({ vm }) {
  return (
    <View>
      <View style={{ paddingTop: 8, paddingBottom: 16 }}>
        <LabelCaps color={c.brandCyan} style={{ marginBottom: 3 }}>INSIGHTS</LabelCaps>
        <Text style={styles.h1}>Training Load</Text>
        <Text style={styles.sub}>Total weight lifted per session · {vm.blockVolume} this block</Text>
      </View>

      <Card style={{ marginBottom: 18 }}>
        <VolumeChart sessions={vm.sessions} />
        {vm.sessions.length >= 2 && (
          <View style={{ marginTop: 16 }}>
            <Legend items={[...vm.legend, { label: 'Progress', color: '#fff', shape: 'line' }]} />
          </View>
        )}
      </Card>

      <LabelCaps style={{ marginHorizontal: 2, marginBottom: 12 }}>SESSION HISTORY</LabelCaps>
      {vm.sessionCards.length === 0 ? (
        <View style={styles.empty}>
          <View style={styles.emptyIcon}>
            <Icon name="clock" size={22} color={c.fgMuted} width={1.7} />
          </View>
          <Text style={styles.emptyTitle}>No sessions yet</Text>
          <Text style={styles.emptyNote}>Finish a workout and it'll show up here with its volume, duration and readiness.</Text>
        </View>
      ) : (
      <View style={{ gap: 10 }}>
        {vm.sessionCards.map((ss, i) => (
          <View key={i} style={styles.card}>
            <Pressable onPress={ss.toggle} style={{ padding: 14, paddingHorizontal: 16 }}>
              <View style={styles.rowBetween}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 9 }}>
                  <View style={{ width: 9, height: 9, borderRadius: 3, backgroundColor: ss.phaseColor }} />
                  <Text style={{ fontSize: 14.5, fontWeight: '700', color: c.fgPrimary }}>{ss.phase}</Text>
                  <Text style={{ fontSize: 12, color: c.fgMuted }}>· {ss.date}</Text>
                </View>
                <Icon name={ss.chevron} size={18} color={c.fgMuted} width={2} />
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16, marginTop: 11 }}>
                <View style={styles.stat}>
                  <Icon name="dumbbell" size={14} color={c.brandCyan} width={1.8} />
                  <Num style={{ fontSize: 13, fontWeight: '700', color: c.fgPrimary }}>{ss.volume}</Num>
                </View>
                <View style={styles.stat}>
                  <Icon name="clock" size={14} color={c.fgMuted} width={1.8} />
                  <Num style={{ fontSize: 13, color: c.fgSecondary }}>{ss.duration}</Num>
                </View>
                <View style={[styles.stat, { marginLeft: 'auto' }]}>
                  <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: ss.readinessColor }} />
                  <Num style={{ fontSize: 13, fontWeight: '700', color: ss.readinessColor }}>{ss.readiness}</Num>
                </View>
              </View>
            </Pressable>
            {ss.open && (
              <View style={{ paddingHorizontal: 16, paddingBottom: 14, borderTopWidth: 1, borderTopColor: c.borderDivider }}>
                <LabelCaps style={{ fontSize: 9, marginTop: 14, marginBottom: 8 }}>EXERCISES</LabelCaps>
                <View style={{ gap: 7 }}>
                  {ss.exercises.map((ex, j) => (
                    <View key={j} style={styles.exRow}>
                      <View style={{ width: 8, height: 8, borderRadius: 2, backgroundColor: ex.dot }} />
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontSize: 13, fontWeight: '600', color: c.fgPrimary }}>{ex.name}</Text>
                        <Num style={{ fontSize: 11.5, color: c.fgSecondary, marginTop: 1 }}>{ex.sub}</Num>
                      </View>
                      <Num style={{ fontSize: 11.5, fontWeight: '700', color: c.brandCyan }}>{ex.rpe}</Num>
                    </View>
                  ))}
                </View>
                <View style={styles.note}>
                  <Icon name="info" size={14} color={c.brandCyan} width={1.8} />
                  <Text style={{ fontSize: 11.5, color: c.fgSecondary, flex: 1 }}>
                    Readiness <Num style={{ color: ss.readinessColor, fontWeight: '700' }}>{ss.readiness}</Num> of 30 — same scale as your home gauge
                  </Text>
                </View>
              </View>
            )}
          </View>
        ))}
      </View>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  h1: { fontSize: 26, fontWeight: '700', color: c.fgPrimary, letterSpacing: -0.4 },
  sub: { fontSize: 12.5, color: c.fgSecondary, marginTop: 3 },
  card: { backgroundColor: c.surfaceCard, borderWidth: 1, borderColor: c.borderCard, borderRadius: radius['2xl'], overflow: 'hidden', ...shadows.md },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  stat: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  exRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 9, paddingHorizontal: 11, backgroundColor: 'rgba(255,255,255,0.04)', borderRadius: 10 },
  note: { flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 11, paddingVertical: 9, paddingHorizontal: 11, backgroundColor: 'rgba(122,208,238,0.08)', borderWidth: 1, borderColor: 'rgba(122,208,238,0.2)', borderRadius: 10 },
  empty: { alignItems: 'center', paddingVertical: 30, backgroundColor: c.surfaceCard, borderWidth: 1, borderColor: c.borderCard, borderRadius: radius['2xl'], ...shadows.md },
  emptyIcon: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.05)', borderWidth: 1, borderColor: c.borderDivider, marginBottom: 12 },
  emptyTitle: { fontSize: 15.5, fontWeight: '700', color: c.fgPrimary },
  emptyNote: { fontSize: 12, color: c.fgMuted, textAlign: 'center', marginTop: 5, lineHeight: 17, maxWidth: 250, paddingHorizontal: 16 },
})
