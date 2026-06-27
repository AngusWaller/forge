import React from 'react'
import { View, Text, TextInput, Pressable, StyleSheet } from 'react-native'
import { c, radius, shadows } from '../theme'
import Icon from '../components/Icon'

export default function ExercisesScreen({ vm }) {
  return (
    <View>
      <View style={styles.header}>
        <Pressable onPress={vm.back} style={({ pressed }) => [styles.circle, { opacity: pressed ? 0.6 : 1 }]}>
          <Icon name="chevronLeft" size={18} color={c.fgPrimary} width={2} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Exercises</Text>
          <Text style={styles.subtitle}>{vm.exListTotal} in the library · tap to tune</Text>
        </View>
      </View>

      <TextInput
        value={vm.exSearch}
        onChangeText={vm.setExSearch}
        placeholder="Search exercises…"
        placeholderTextColor={c.fgFaint}
        autoCapitalize="none"
        autoCorrect={false}
        style={styles.search}
      />

      {vm.exList.map((e, i) => (
        <Pressable key={i} onPress={e.onPress} style={({ pressed }) => [styles.row, pressed && { opacity: 0.65 }]}>
          <View style={{ flex: 1 }}>
            <View style={styles.nameRow}>
              <Text style={styles.name} numberOfLines={1}>{e.name}</Text>
              {e.edited && <View style={styles.editedDot} />}
            </View>
            <Text style={styles.tags}>{e.tags}</Text>
          </View>
          {e.needsCalib && <Text style={styles.calibTag}>Calibrate</Text>}
          <Text style={[styles.pref, { color: e.prefColor }]}>{e.prefLabel}</Text>
          <Icon name="chevronRight" size={15} color={c.fgFaint} width={1.8} />
        </Pressable>
      ))}

      {vm.exListTruncated && (
        <Text style={styles.more}>Showing {vm.exListShown} · search to find the rest</Text>
      )}
      {vm.exList.length === 0 && (
        <Text style={styles.more}>No exercises match “{vm.exSearch}”.</Text>
      )}
      <View style={{ height: 24 }} />
    </View>
  )
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingTop: 4, paddingBottom: 16 },
  circle: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: c.surfaceCard, borderWidth: 1, borderColor: c.borderCard },
  title: { fontSize: 20, fontWeight: '700', color: c.fgPrimary, letterSpacing: -0.3 },
  subtitle: { fontSize: 12, color: c.fgSecondary },
  search: { backgroundColor: 'rgba(255,255,255,0.05)', borderWidth: 1, borderColor: c.borderCard, borderRadius: radius.lg, paddingVertical: 12, paddingHorizontal: 14, color: c.fgPrimary, fontSize: 15, marginBottom: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 13, paddingHorizontal: 16, backgroundColor: c.surfaceCard, borderWidth: 1, borderColor: c.borderCard, borderRadius: radius.xl, marginBottom: 8, ...shadows.md },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  name: { fontSize: 14.5, color: c.fgPrimary, fontWeight: '600', flexShrink: 1 },
  editedDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: c.brandCyan },
  calibTag: { fontSize: 10.5, fontWeight: '700', color: c.brandAmber, backgroundColor: 'rgba(252,211,77,0.12)', borderWidth: 1, borderColor: 'rgba(252,211,77,0.3)', paddingHorizontal: 7, paddingVertical: 3, borderRadius: 7, overflow: 'hidden' },
  tags: { fontSize: 11.5, color: c.fgMuted, marginTop: 2 },
  pref: { fontSize: 12, fontWeight: '700' },
  more: { fontSize: 12, color: c.fgMuted, textAlign: 'center', paddingVertical: 12 },
})
