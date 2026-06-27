import React from 'react'
import { View, Text, TextInput, StyleSheet } from 'react-native'
import Slider from '@react-native-community/slider'
import { c, radius, shadows, tnum } from '../theme'
import { Button, Num, CircleButton } from '../components/primitives'
import { OptionRow } from '../components/shared'
import Icon from '../components/Icon'

export default function CheckinScreen({ vm }) {
  return (
    <View>
      <View style={styles.header}>
        <CircleButton onPress={vm.backToTrain}><Icon name="chevronLeft" size={18} color={c.fgPrimary} width={2} /></CircleButton>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Session check-in</Text>
          <Text style={styles.subtitle}>A few questions to tailor today's session</Text>
        </View>
      </View>

      {/* time */}
      <View style={styles.card}>
        <View style={styles.rowBetween}>
          <Text style={styles.q}>Time available today</Text>
          <Num style={styles.value}>{vm.timeLabel}</Num>
        </View>
        <Slider style={styles.slider} minimumValue={15} maximumValue={240} step={15} value={vm.ciTime}
          onValueChange={vm.setTime} minimumTrackTintColor={c.brandCyan} maximumTrackTintColor={c.progressTrack} thumbTintColor={c.brandCyan} />
        <View style={styles.rowBetween}>
          <Text style={styles.bound}>15m</Text>
          <Text style={styles.bound}>4h</Text>
        </View>
      </View>

      {/* sleep */}
      <View style={styles.card}>
        <View style={styles.rowBetween}>
          <Text style={styles.q}>Sleep last night</Text>
          <Num style={styles.value}>{vm.sleepLabel}</Num>
        </View>
        <Slider style={styles.slider} minimumValue={3} maximumValue={12} step={1} value={vm.ciSleep}
          onValueChange={vm.setSleep} minimumTrackTintColor={c.brandCyan} maximumTrackTintColor={c.progressTrack} thumbTintColor={c.brandCyan} />
        <View style={styles.rowBetween}>
          <Text style={styles.bound}>3h</Text>
          <Text style={styles.bound}>12h</Text>
        </View>
      </View>

      {/* mood */}
      <View style={styles.card}>
        <Text style={styles.q}>Mood to train</Text>
        <View style={{ marginTop: 12 }}><OptionRow opts={vm.moodOpts} /></View>
      </View>

      {/* recovery */}
      <View style={styles.card}>
        <Text style={styles.q}>How recovered are you today?</Text>
        <View style={{ marginTop: 12 }}><OptionRow opts={vm.recOpts} /></View>
      </View>

      {/* notes */}
      <View style={[styles.card, { marginBottom: 18 }]}>
        <Text style={styles.q}>Notes</Text>
        <TextInput onChangeText={vm.setNotes} placeholder="Niggles, focus for today, anything to remember…"
          placeholderTextColor={c.fgFaint} multiline style={styles.textarea} />
      </View>

      <Button full size="lg" onPress={vm.goMuscles}>Next</Button>
    </View>
  )
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingTop: 4, paddingBottom: 18 },
  title: { fontSize: 20, fontWeight: '700', color: c.fgPrimary, letterSpacing: -0.3 },
  subtitle: { fontSize: 12, color: c.fgSecondary },
  card: { backgroundColor: c.surfaceCard, borderWidth: 1, borderColor: c.borderCard, borderRadius: radius['2xl'], padding: 16, paddingHorizontal: 18, marginBottom: 12, ...shadows.md },
  rowBetween: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  q: { fontSize: 14.5, fontWeight: '600', color: c.fgPrimary },
  value: { fontSize: 17, fontWeight: '700', color: c.brandCyan },
  slider: { width: '100%', height: 36, marginTop: 6 },
  bound: { fontSize: 10.5, color: c.fgFaint },
  textarea: { marginTop: 10, minHeight: 72, backgroundColor: 'rgba(255,255,255,0.04)', borderWidth: 1, borderColor: c.borderCard, borderRadius: radius.lg, padding: 12, color: c.fgPrimary, fontSize: 13.5, lineHeight: 19, textAlignVertical: 'top' },
})
