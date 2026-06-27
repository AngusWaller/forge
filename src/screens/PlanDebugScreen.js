import React from 'react'
import { View, Text, Pressable, ScrollView, Switch, TextInput, StyleSheet } from 'react-native'
import Slider from '@react-native-community/slider'
import { c } from '../theme'
import { Num, LabelCaps } from '../components/primitives'
import Icon from '../components/Icon'
import { ProgramChart } from '../components/charts'

// Is `tok` a subsequence of `text`? (its chars appear in order, gaps allowed)
function subseq(tok, text) {
  let qi = 0
  for (let i = 0; i < text.length && qi < tok.length; i++) if (text[i] === tok[qi]) qi++
  return qi === tok.length
}

// A token matches a field if it's a substring, OR a subsequence of one whole
// word within it. Confining subsequences to a single word avoids spurious
// cross-word spans (e.g. "wave" leaking into "two-trace + recovery"), while a
// dense key like `slowCapW` is one word so "slwcap" still finds it.
function fieldMatch(tok, field) {
  if (field.includes(tok)) return true
  return field.split(/[^a-z0-9]+/).some((w) => w && subseq(tok, w))
}

// Every whitespace-separated query token must match at least one of the supplied
// fields (checked individually — NOT a concatenated string). Tokens may land on
// different fields, so "fat slow" matches in either order.
function tokensMatch(query, fields) {
  const tokens = query.toLowerCase().split(/\s+/).filter(Boolean)
  if (!tokens.length) return true
  const f = fields.map((s) => s.toLowerCase())
  return tokens.every((tok) => f.some((field) => fieldMatch(tok, field)))
}

// Keep only groups/params matching the query. A group whose NAME matches keeps
// all its params; otherwise we keep the params whose label or key matches.
function filterGroups(groups, query) {
  if (!query.trim()) return groups
  const out = []
  for (const g of groups) {
    const groupHit = tokensMatch(query, [g.group])
    const params = groupHit ? g.params : g.params.filter((p) => tokensMatch(query, [p.label, p.key]))
    if (params.length) out.push({ ...g, params })
  }
  return out
}

// Profile → Plan debug. The program graph is PINNED at the top; below it every
// macro tuning constant (DB-backed) is adjustable with ±steppers. Each edit
// live-updates the pinned graph and persists to SQLite.
function ParamRow({ p, vm, last }) {
  return (
    <View style={[styles.row, last && styles.rowLast]}>
      <View style={{ flex: 1 }}>
        <Text style={styles.label}>{p.label}</Text>
        {!p.isDefault && <Text style={styles.defNote}>default {p.int ? Math.round(p.def) : Math.round(p.def * 1000) / 1000}</Text>}
      </View>
      {!p.isDefault && (
        <Pressable onPress={() => vm.resetParam(p)} hitSlop={8} style={({ pressed }) => [styles.resetDot, { opacity: pressed ? 0.5 : 1 }]}>
          <Text style={styles.resetGlyph}>↺</Text>
        </Pressable>
      )}
      <Pressable onPress={() => vm.stepParam(p, -1)} hitSlop={6} style={({ pressed }) => [styles.step, { opacity: pressed ? 0.55 : 1 }]}>
        <Text style={styles.stepTxt}>−</Text>
      </Pressable>
      <Num style={[styles.val, !p.isDefault && styles.valOn]}>{p.display}</Num>
      <Pressable onPress={() => vm.stepParam(p, 1)} hitSlop={6} style={({ pressed }) => [styles.step, { opacity: pressed ? 0.55 : 1 }]}>
        <Text style={styles.stepTxt}>+</Text>
      </Pressable>
    </View>
  )
}

// The user-facing periodization knobs (recoverability, bridge, training days),
// folded in alongside the raw constants. These persist via AsyncStorage; the
// constants below persist via SQLite.
function PeriodizationSection({ vm }) {
  const pv = vm.periodizationVm
  return (
    <View style={styles.group}>
      <LabelCaps>Periodization · {pv.totalWeeks} wks</LabelCaps>

      <View style={styles.pRow}>
        <View style={{ flex: 1 }}>
          <Text style={styles.label}>Recoverability</Text>
          <Text style={styles.defNote}>{pv.recoverabilityLabel}</Text>
        </View>
        <Num style={styles.val}>{Math.round(pv.recoverability * 100)}%</Num>
      </View>
      <Slider
        style={{ height: 36 }}
        minimumValue={0} maximumValue={1} step={0.05}
        value={pv.recoverability}
        onValueChange={vm.setRecoverability}
        onSlidingComplete={vm.commitRecoverability}
        minimumTrackTintColor={c.brandCyan}
        maximumTrackTintColor="rgba(255,255,255,0.15)"
        thumbTintColor="#fff"
      />

      <View style={styles.row}>
        <View style={{ flex: 1 }}>
          <Text style={styles.label}>Include a bridge</Text>
          <Text style={styles.defNote}>Acclimation on-ramp</Text>
        </View>
        <Switch
          value={pv.bridgeEnabled}
          onValueChange={vm.setBridgeEnabled}
          trackColor={{ true: c.brandCyan, false: 'rgba(255,255,255,0.15)' }}
          thumbColor="#fff"
        />
      </View>
      {pv.bridgeEnabled && (
        <View style={styles.row}>
          <Text style={[styles.label, { flex: 1 }]}>Bridge weeks</Text>
          <Pressable onPress={() => vm.setBridgeWeeks(-1)} hitSlop={6} style={({ pressed }) => [styles.step, { opacity: pressed ? 0.55 : 1 }]}>
            <Text style={styles.stepTxt}>−</Text>
          </Pressable>
          <Num style={styles.val}>{pv.bridgeWeeks}w</Num>
          <Pressable onPress={() => vm.setBridgeWeeks(1)} hitSlop={6} style={({ pressed }) => [styles.step, { opacity: pressed ? 0.55 : 1 }]}>
            <Text style={styles.stepTxt}>+</Text>
          </Pressable>
        </View>
      )}

      <Text style={[styles.label, { marginTop: 10, marginBottom: 6 }]}>Training days · {pv.trainingDays} on · {pv.offDays} off</Text>
      <View style={styles.daysRow}>
        {pv.weekDays.map((d, i) => (
          <Pressable key={i} onPress={() => vm.toggleWeekday(i)} style={[styles.day, d.train && styles.dayOn]}>
            <Text style={[styles.dayTxt, { color: d.train ? '#04101f' : c.fgSecondary }]}>{d.label[0]}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  )
}

export default function PlanDebugScreen({ vm }) {
  const [query, setQuery] = React.useState('')
  const searching = !!query.trim()
  const groups = filterGroups(vm.programDebug.groups, query)
  const matchCount = groups.reduce((n, g) => n + g.params.length, 0)

  return (
    <View style={styles.container}>
      {/* ── pinned: header + live program graph + search ── */}
      <View style={styles.pinned}>
        <View style={styles.header}>
          <Pressable onPress={vm.back} style={({ pressed }) => [styles.circle, { opacity: pressed ? 0.6 : 1 }]}>
            <Icon name="chevronLeft" size={18} color={c.fgPrimary} width={2} />
          </Pressable>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>Plan debug</Text>
            <Text style={styles.subtitle}>
              {vm.programDebug.tuned ? `${vm.programDebug.tuned} of ${countParams(vm)} weights tuned` : 'Tune the macro weights live'}
            </Text>
          </View>
          <Pressable onPress={vm.resetProgramConfig} hitSlop={8} style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}>
            <Text style={styles.resetAll}>Reset all</Text>
          </Pressable>
        </View>

        <View style={styles.chartCard}>
          <ProgramChart cd={vm.cd} lift={vm.lift} big program={vm.program} volumeModel={vm.volumeModel} />
          <View style={styles.seg}>
            {vm.volumeToggle.map((m) => (
              <Pressable key={m.id} onPress={m.onPress} style={[styles.segItem, m.active && styles.segItemOn]}>
                <Text style={[styles.segTxt, { color: m.active ? '#04101f' : c.fgSecondary }]}>{m.label}</Text>
              </Pressable>
            ))}
          </View>
        </View>

        <View style={styles.searchRow}>
          <Icon name="search" size={15} color={c.fgMuted} width={2} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search settings…"
            placeholderTextColor={c.fgFaint}
            autoCapitalize="none"
            autoCorrect={false}
            style={styles.searchInput}
          />
          {searching && (
            <Pressable onPress={() => setQuery('')} hitSlop={8} style={({ pressed }) => ({ opacity: pressed ? 0.5 : 1 })}>
              <Text style={styles.searchClear}>✕</Text>
            </Pressable>
          )}
        </View>
      </View>

      {/* ── scrolling: every tunable constant (filtered) ── */}
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingHorizontal: 18, paddingBottom: 120 }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {!searching && <PeriodizationSection vm={vm} />}
        {searching && (
          <Text style={styles.matchNote}>
            {matchCount ? `${matchCount} setting${matchCount === 1 ? '' : 's'} match “${query.trim()}”` : `No settings match “${query.trim()}”`}
          </Text>
        )}
        {groups.map((g) => (
          <View key={g.group} style={styles.group}>
            <View style={styles.groupHead}>
              {!!g.accent && <View style={[styles.accentDot, { backgroundColor: g.accent }]} />}
              <LabelCaps>{g.group}</LabelCaps>
            </View>
            {g.params.map((p, i) => <ParamRow key={p.key} p={p} vm={vm} last={i === g.params.length - 1} />)}
          </View>
        ))}
      </ScrollView>
    </View>
  )
}

function countParams(vm) {
  return vm.programDebug.groups.reduce((n, g) => n + g.params.length, 0)
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  pinned: { paddingHorizontal: 18, paddingTop: 6, borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.06)', paddingBottom: 10 },
  header: { flexDirection: 'row', alignItems: 'center', marginBottom: 10, gap: 12 },
  circle: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.06)' },
  title: { color: c.fgPrimary, fontSize: 20, fontWeight: '700' },
  subtitle: { color: c.fgMuted, fontSize: 12, marginTop: 1 },
  resetAll: { color: c.brandCyan, fontSize: 13, fontWeight: '600' },
  chartCard: { backgroundColor: 'rgba(255,255,255,0.03)', borderRadius: 16, padding: 18, paddingBottom: 12 },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10, paddingHorizontal: 12, height: 40, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.05)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)' },
  searchInput: { flex: 1, color: c.fgPrimary, fontSize: 14, padding: 0 },
  searchClear: { color: c.fgMuted, fontSize: 14, fontWeight: '700', paddingHorizontal: 2 },
  matchNote: { color: c.fgMuted, fontSize: 12, marginTop: 14, marginBottom: 2 },
  seg: { flexDirection: 'row', backgroundColor: 'rgba(255,255,255,0.05)', borderRadius: 10, padding: 3, marginTop: 12 },
  segItem: { flex: 1, alignItems: 'center', paddingVertical: 6, borderRadius: 8 },
  segItemOn: { backgroundColor: c.brandCyan },
  segTxt: { fontSize: 12, fontWeight: '700' },
  // each section is its own card so the groups read as distinct blocks
  group: { marginTop: 12, backgroundColor: 'rgba(255,255,255,0.035)', borderRadius: 14, paddingHorizontal: 14, paddingTop: 12, paddingBottom: 6, borderWidth: 1, borderColor: 'rgba(255,255,255,0.05)' },
  groupHead: { flexDirection: 'row', alignItems: 'center', gap: 7, marginBottom: 4 },
  accentDot: { width: 10, height: 10, borderRadius: 3 },
  pRow: { flexDirection: 'row', alignItems: 'center', paddingTop: 8 },
  daysRow: { flexDirection: 'row', gap: 6 },
  day: { flex: 1, alignItems: 'center', paddingVertical: 9, borderRadius: 9, backgroundColor: 'rgba(255,255,255,0.05)' },
  dayOn: { backgroundColor: c.brandCyan },
  dayTxt: { fontSize: 12, fontWeight: '700' },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 7, gap: 8, borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.06)' },
  rowLast: { borderBottomWidth: 0 },
  label: { color: c.fgSecondary, fontSize: 13 },
  defNote: { color: c.fgMuted, fontSize: 10, marginTop: 1 },
  resetDot: { paddingHorizontal: 2 },
  resetGlyph: { color: c.brandCyan, fontSize: 16, fontWeight: '700' },
  step: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.07)' },
  stepTxt: { color: c.fgPrimary, fontSize: 18, fontWeight: '700', lineHeight: 20 },
  val: { color: c.fgPrimary, fontSize: 14, fontWeight: '700', minWidth: 52, textAlign: 'center' },
  valOn: { color: c.brandCyan },
})
