import React from 'react'
import { View, Text, Pressable, StyleSheet } from 'react-native'
import Icon from './Icon'
import { c, radius, shadows } from './../theme'

// vm-driven confirm overlay. The caller (Forge.buildVM) populates the copy/tone
// so it serves any confirm: remove-set (coral/destructive), low-confidence
// calibration continue (cyan/neutral), etc.
const TONES = {
  coral: { accent: c.brandCoral, chipBg: 'rgba(240,143,110,0.14)', chipBorder: 'rgba(240,143,110,0.35)', ctaText: '#1a0d08' },
  cyan: { accent: c.brandCyan, chipBg: 'rgba(122,208,238,0.14)', chipBorder: 'rgba(122,208,238,0.35)', ctaText: '#04101f' },
}

export default function ConfirmModal({ vm }) {
  const tone = TONES[vm.confirmTone] || TONES.coral
  return (
    <View style={styles.scrim}>
      <View style={styles.card}>
        <View style={[styles.iconChip, { backgroundColor: tone.chipBg, borderColor: tone.chipBorder }]}>
          <Icon name={vm.confirmIcon || 'trash'} size={22} color={tone.accent} width={2} />
        </View>
        <Text style={styles.title}>{vm.confirmTitle}</Text>
        <Text style={styles.body}>{vm.confirmBody}</Text>
        <View style={{ flexDirection: 'row', gap: 10, marginTop: 20 }}>
          <Pressable onPress={vm.onConfirmCancel} style={[styles.btn, { backgroundColor: c.surfaceCard, borderWidth: 1, borderColor: c.borderCard }]}>
            <Text style={[styles.btnLabel, { color: c.fgPrimary }]}>Cancel</Text>
          </Pressable>
          <Pressable onPress={vm.onConfirmAccept} style={[styles.btn, { backgroundColor: tone.accent }]}>
            <Text style={[styles.btnLabel, { color: tone.ctaText }]}>{vm.confirmCta || 'Confirm'}</Text>
          </Pressable>
        </View>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  scrim: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 80, alignItems: 'center', justifyContent: 'center', padding: 28, backgroundColor: 'rgba(4,12,28,0.66)' },
  card: { width: '100%', backgroundColor: '#0c1f3e', borderWidth: 1, borderColor: c.borderCard, borderRadius: radius['3xl'], padding: 22, ...shadows.xl },
  iconChip: { width: 46, height: 46, borderRadius: 13, alignItems: 'center', justifyContent: 'center', borderWidth: 1, marginBottom: 14 },
  title: { fontSize: 18, fontWeight: '700', color: c.fgPrimary, letterSpacing: -0.2 },
  body: { fontSize: 13, color: c.fgSecondary, marginTop: 6, lineHeight: 19 },
  btn: { flex: 1, alignItems: 'center', paddingVertical: 13, borderRadius: 13 },
  btnLabel: { fontSize: 14.5, fontWeight: '700' },
})
