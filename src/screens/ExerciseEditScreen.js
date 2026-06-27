import React from 'react'
import { View, Text, Pressable, StyleSheet, Image, Modal, ScrollView, useWindowDimensions } from 'react-native'
import { c, radius, shadows } from '../theme'
import { Num, LabelCaps } from '../components/primitives'
import Icon from '../components/Icon'
import GUIDE from '../exerciseGuide.json'
import GUIDE_IMAGES from '../exerciseImages'

// Tier 0→4 display metadata for the movement-family card (mirrors the ordering layer).
const TIER_META = [
  { label: 'Power', color: c.brandCoral },
  { label: 'Heavy compound', color: c.brandAmber },
  { label: 'Secondary compound', color: c.brandCyan },
  { label: 'Isolation', color: c.brandBlue },
  { label: 'Low-systemic', color: c.brandViolet },
]

// One axial / CNS / stability attribute as a labelled mini-bar (0..1).
function AttrBar({ label, value, color }) {
  return (
    <View style={styles.attrRow}>
      <Text style={styles.attrKey}>{label}</Text>
      <View style={styles.attrTrack}><View style={[styles.attrFill, { width: `${Math.round(value * 100)}%`, backgroundColor: color }]} /></View>
      <Text style={styles.attrVal}>{value.toFixed(2)}</Text>
    </View>
  )
}

// Compact − value + stepper.
function Stepper({ value, onChange, step = 5, min = 0, max = 100, width = 64, unit = '' }) {
  const dec = () => onChange(Math.max(min, +(value - step).toFixed(2)))
  const inc = () => onChange(Math.min(max, +(value + step).toFixed(2)))
  return (
    <View style={styles.stepper}>
      <Pressable onPress={dec} disabled={value <= min} style={({ pressed }) => [styles.stepBtn, { opacity: value <= min ? 0.3 : pressed ? 0.6 : 1 }]}>
        <Text style={styles.stepSign}>−</Text>
      </Pressable>
      <Num style={[styles.stepVal, { width }]}>{value}{unit}</Num>
      <Pressable onPress={inc} disabled={value >= max} style={({ pressed }) => [styles.stepBtn, { opacity: value >= max ? 0.3 : pressed ? 0.6 : 1 }]}>
        <Text style={styles.stepSign}>+</Text>
      </Pressable>
    </View>
  )
}

function ScoreRow({ label, value, onChange, step, max }) {
  return (
    <View style={styles.row}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Stepper value={value} onChange={onChange} step={step} max={max} />
    </View>
  )
}

export default function ExerciseEditScreen({ vm }) {
  const e = vm.exEditVm
  const [famOpen, setFamOpen] = React.useState(false)
  const [stepsOpen, setStepsOpen] = React.useState(true)
  const [viewer, setViewer] = React.useState(null) // index of maximised photo, or null when closed
  const [page, setPage] = React.useState(0)         // current page within the maximised viewer
  const { width: winW, height: winH } = useWindowDimensions()
  if (!e) return null
  const guide = GUIDE[e.name]
  const guideImages = guide ? (GUIDE_IMAGES[guide.fedbId] || []) : []
  const openViewer = (i) => { setPage(i); setViewer(i) }
  const capFor = (i) => (guideImages.length === 2 ? (i === 0 ? 'Start' : 'Finish') : `${i + 1} / ${guideImages.length}`)
  return (
    <View>
      <View style={styles.header}>
        <Pressable onPress={vm.exEditBack} style={({ pressed }) => [styles.circle, { opacity: pressed ? 0.6 : 1 }]}>
          <Icon name="chevronLeft" size={18} color={c.fgPrimary} width={2} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={styles.title} numberOfLines={2}>{e.name}</Text>
          <Text style={styles.subtitle}>{e.setType} · {e.equipment}</Text>
        </View>
        {e.edited && (
          <Pressable onPress={vm.exEditVm.reset} hitSlop={8} style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}>
            <Text style={styles.reset}>Reset</Text>
          </Pressable>
        )}
      </View>

      {/* How to perform — public-domain demo images + instructions (free-exercise-db) */}
      {guide && (
        <View style={styles.card}>
          <LabelCaps color={c.brandCyan} style={{ marginBottom: 12 }}>How to perform</LabelCaps>
          {guideImages.length > 0 && (
            <View style={styles.guideImgRow}>
              {guideImages.map((src, i) => (
                <View key={i} style={styles.guideImgWrap}>
                  <Pressable onPress={() => openViewer(i)} style={({ pressed }) => [styles.guideImg, { opacity: pressed ? 0.8 : 1 }]}>
                    <Image source={src} style={styles.guideImgInner} resizeMode="contain" />
                    <View style={styles.guideExpand}>
                      <Icon name="maximize" size={13} color="#fff" width={2} />
                    </View>
                  </Pressable>
                  {guideImages.length === 2 && (
                    <Text style={styles.guideCap}>{i === 0 ? 'Start' : 'Finish'}</Text>
                  )}
                </View>
              ))}
            </View>
          )}

          {/* Maximised, swipeable photo viewer */}
          <Modal visible={viewer !== null} transparent animationType="fade" onRequestClose={() => setViewer(null)} supportedOrientations={['portrait', 'landscape']}>
            <View style={styles.viewerBg}>
              <ScrollView
                horizontal
                pagingEnabled
                showsHorizontalScrollIndicator={false}
                contentOffset={{ x: (viewer || 0) * winW, y: 0 }}
                onMomentumScrollEnd={(ev) => setPage(Math.round(ev.nativeEvent.contentOffset.x / winW))}
              >
                {guideImages.map((src, i) => (
                  <View key={i} style={{ width: winW, height: winH, alignItems: 'center', justifyContent: 'center' }}>
                    <Image source={src} style={{ width: winW, height: winH * 0.8 }} resizeMode="contain" />
                  </View>
                ))}
              </ScrollView>
              <View style={styles.viewerFooter} pointerEvents="none">
                <Text style={styles.viewerCap}>{capFor(page)}</Text>
                {guideImages.length > 1 && (
                  <View style={styles.viewerDots}>
                    {guideImages.map((_, i) => (
                      <View key={i} style={[styles.dot, i === page && styles.dotOn]} />
                    ))}
                  </View>
                )}
              </View>
              <Pressable onPress={() => setViewer(null)} hitSlop={14} style={({ pressed }) => [styles.viewerClose, { opacity: pressed ? 0.6 : 1 }]}>
                <Icon name="close" size={22} color="#fff" width={2} />
              </Pressable>
            </View>
          </Modal>
          {guide.instructions.length > 0 && (
            <>
              <Pressable onPress={() => setStepsOpen((o) => !o)} style={({ pressed }) => [styles.famChangeBtn, { marginTop: guideImages.length ? 4 : 0, opacity: pressed ? 0.7 : 1 }]}>
                <Text style={styles.famChangeTxt}>{stepsOpen ? 'Hide steps' : `Show steps (${guide.instructions.length})`}</Text>
              </Pressable>
              {stepsOpen && (
                <View style={{ marginTop: 14 }}>
                  {guide.instructions.map((step, i) => (
                    <View key={i} style={styles.stepRow}>
                      <Text style={styles.stepNum}>{i + 1}</Text>
                      <Text style={styles.stepTxt}>{step}</Text>
                    </View>
                  ))}
                </View>
              )}
            </>
          )}
          <Text style={styles.guideCredit}>Source: free-exercise-db · Public domain</Text>
        </View>
      )}

      {/* Preference — the headline control */}
      <View style={[styles.card, styles.prefCard]}>
        <View style={styles.prefHead}>
          <View>
            <LabelCaps color={c.brandCyan}>Preference</LabelCaps>
            <Text style={[styles.prefLabel, { color: e.prefColor }]}>{e.prefLabel}</Text>
          </View>
          <Stepper value={e.preference} onChange={vm.exEditVm.setPref} step={1} min={0} max={10} width={40} />
        </View>
        <Text style={styles.prefNote}>Higher = the daily planner favours this exercise. 5 is neutral; 0 removes it.</Text>
      </View>

      {/* Commonality — how mainstream the movement is; biases daily selection */}
      <View style={[styles.card, styles.prefCard]}>
        <View style={styles.prefHead}>
          <View>
            <LabelCaps color={c.brandCyan}>Commonality</LabelCaps>
            <Text style={[styles.prefLabel, { color: e.commonColor }]}>{e.commonLabel}</Text>
          </View>
          <Stepper value={e.commonality} onChange={vm.exEditVm.setCommonality} step={1} min={0} max={10} width={40} />
        </View>
        <Text style={styles.prefNote}>How common the lift is (Comp Deadlift ≈ 10). Higher = the planner leans toward it over niche movements; 5 is typical.</Text>
      </View>

      {/* Movement family — drives the daily ordering layer's tier + sequencing */}
      <View style={styles.card}>
        <View style={styles.prefHead}>
          <View style={{ flex: 1, paddingRight: 10 }}>
            <LabelCaps color={c.brandCyan}>Movement family</LabelCaps>
            <Text style={styles.famName} numberOfLines={1}>{e.familyName}</Text>
          </View>
          {e.familyTier != null && TIER_META[e.familyTier] && (
            <View style={[styles.tierBadge, { borderColor: TIER_META[e.familyTier].color }]}>
              <Text style={[styles.tierBadgeN, { color: TIER_META[e.familyTier].color }]}>T{e.familyTier}</Text>
              <Text style={styles.tierBadgeL}>{TIER_META[e.familyTier].label}</Text>
            </View>
          )}
        </View>

        {e.familyAttrs ? (
          <View style={styles.attrBlock}>
            <AttrBar label="Axial load" value={e.familyAttrs.axial} color={c.brandCyan} />
            <AttrBar label="CNS demand" value={e.familyAttrs.cns} color={c.brandCyan} />
            <AttrBar label="Stability" value={e.familyAttrs.stability} color={c.brandCyan} />
          </View>
        ) : (
          <Text style={styles.prefNote}>Conditioning movement — sits outside the strength ordering.</Text>
        )}

        <Pressable onPress={() => setFamOpen((o) => !o)} style={({ pressed }) => [styles.famChangeBtn, { opacity: pressed ? 0.7 : 1 }]}>
          <Text style={styles.famChangeTxt}>{famOpen ? 'Done' : 'Change family'}</Text>
        </Pressable>

        {famOpen && (
          <View style={styles.famPicker}>
            {e.familyGroups.map((g) => (
              <View key={g.label} style={{ marginTop: 10 }}>
                <LabelCaps style={{ marginBottom: 7 }}>{g.label}</LabelCaps>
                <View style={styles.chipWrap}>
                  {g.families.map((f) => {
                    const on = f.slug === e.family
                    return (
                      <Pressable key={f.slug} onPress={() => { e.setFamily(f.slug); setFamOpen(false) }} style={({ pressed }) => [styles.chip, on && styles.chipOn, { opacity: pressed ? 0.7 : 1 }]}>
                        <Text style={[styles.chipTxt, on && styles.chipTxtOn]}>{f.name}</Text>
                      </Pressable>
                    )
                  })}
                </View>
              </View>
            ))}
          </View>
        )}

        <Text style={styles.prefNote}>The family sets where this lift falls in the session order (tier) and how it’s sequenced against similar movements. Change it if it’s been mis-classified.</Text>
      </View>

      {/* RPE calibration — establishes the per-exercise working weight */}
      {e.calibratable && (
        <View style={styles.card}>
          <View style={styles.calibHead}>
            <View style={{ flex: 1 }}>
              <LabelCaps color={e.calibrated ? c.brandMint : c.fgSecondary}>RPE calibration</LabelCaps>
              <Text style={[styles.calibStatus, { color: e.calibrated ? c.fgPrimary : c.fgMuted }]}>{e.calibLabel}</Text>
            </View>
            <Pressable onPress={e.calibrate} style={({ pressed }) => [styles.calibBtn, { opacity: pressed ? 0.7 : 1 }]}>
              <Text style={styles.calibBtnTxt}>{e.calibrated ? 'Recalibrate' : 'Calibrate'}</Text>
            </Pressable>
          </View>
          <Text style={styles.prefNote}>Work up to RPE 9 — the app learns your real working weight for this lift.</Text>
        </View>
      )}

      <View style={styles.card}>
        <LabelCaps style={{ marginBottom: 4 }}>Muscle emphasis (0–100)</LabelCaps>
        {e.muscles.map((m) => (
          <ScoreRow key={m.slug} label={m.label} value={m.value} step={5} max={100} onChange={(v) => vm.exEditVm.setMuscle(m.slug, v)} />
        ))}
      </View>

      <View style={styles.card}>
        <LabelCaps style={{ marginBottom: 4 }}>Phase fit (0–100)</LabelCaps>
        {e.phases.map((p) => (
          <ScoreRow key={p.slug} label={p.label} value={p.value} step={5} max={100} onChange={(v) => vm.exEditVm.setPhase(p.slug, v)} />
        ))}
        <View style={[styles.row, { borderTopWidth: 1, borderTopColor: c.borderDivider, marginTop: 4, paddingTop: 12 }]}>
          <Text style={styles.rowLabel}>General intensity</Text>
          <Stepper value={e.generalIntensity} onChange={vm.exEditVm.setIntensity} step={5} max={100} />
        </View>
      </View>

      <View style={{ height: 24 }} />
    </View>
  )
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingTop: 4, paddingBottom: 16 },
  circle: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: c.surfaceCard, borderWidth: 1, borderColor: c.borderCard },
  title: { fontSize: 18, fontWeight: '700', color: c.fgPrimary, letterSpacing: -0.3 },
  subtitle: { fontSize: 12, color: c.fgSecondary, marginTop: 2 },
  reset: { fontSize: 13, fontWeight: '600', color: c.brandCyan, marginTop: 9 },
  card: { backgroundColor: c.surfaceCard, borderWidth: 1, borderColor: c.borderCard, borderRadius: radius['2xl'], padding: 16, paddingHorizontal: 18, marginBottom: 12, ...shadows.md },
  prefCard: { borderColor: 'rgba(122,208,238,0.3)', backgroundColor: 'rgba(122,208,238,0.06)' },
  calibHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  calibStatus: { fontSize: 13.5, fontWeight: '600', marginTop: 3 },
  calibBtn: { paddingHorizontal: 14, paddingVertical: 9, borderRadius: 10, backgroundColor: 'rgba(122,208,238,0.14)', borderWidth: 1, borderColor: 'rgba(122,208,238,0.4)' },
  calibBtnTxt: { fontSize: 13, fontWeight: '700', color: c.brandCyan },
  prefHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  prefLabel: { fontSize: 20, fontWeight: '700', marginTop: 2 },
  prefNote: { fontSize: 11.5, color: c.fgMuted, marginTop: 10, lineHeight: 16 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 7 },
  rowLabel: { fontSize: 14, color: c.fgPrimary, fontWeight: '500' },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  stepBtn: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.06)', borderWidth: 1, borderColor: c.borderCard },
  stepSign: { fontSize: 18, fontWeight: '600', color: c.fgPrimary, lineHeight: 20 },
  stepVal: { fontSize: 15, fontWeight: '700', color: c.fgPrimary, textAlign: 'center' },
  // movement family
  famName: { fontSize: 17, fontWeight: '700', color: c.fgPrimary, marginTop: 3 },
  tierBadge: { alignItems: 'center', paddingHorizontal: 11, paddingVertical: 5, borderRadius: 10, borderWidth: 1 },
  tierBadgeN: { fontSize: 15, fontWeight: '800', letterSpacing: -0.2 },
  tierBadgeL: { fontSize: 8.5, color: c.fgMuted, marginTop: 1, textTransform: 'uppercase', letterSpacing: 0.3 },
  attrBlock: { marginTop: 13, gap: 6 },
  attrRow: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  attrKey: { fontSize: 11.5, color: c.fgSecondary, width: 78 },
  attrTrack: { flex: 1, height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.08)', overflow: 'hidden' },
  attrFill: { height: '100%', borderRadius: 3 },
  attrVal: { fontSize: 11, color: c.fgMuted, width: 32, textAlign: 'right' },
  famChangeBtn: { marginTop: 14, alignSelf: 'flex-start', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 10, backgroundColor: 'rgba(122,208,238,0.14)', borderWidth: 1, borderColor: 'rgba(122,208,238,0.4)' },
  famChangeTxt: { fontSize: 13, fontWeight: '700', color: c.brandCyan },
  famPicker: { marginTop: 4 },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8, borderWidth: 1, borderColor: c.borderCard, backgroundColor: 'rgba(255,255,255,0.04)' },
  chipOn: { borderColor: c.brandCyan, backgroundColor: 'rgba(122,208,238,0.16)' },
  chipTxt: { fontSize: 12, color: c.fgSecondary },
  chipTxtOn: { color: c.fgPrimary, fontWeight: '700' },
  // how-to guide
  guideImgRow: { flexDirection: 'row', gap: 8 },
  guideImgWrap: { flex: 1 },
  guideImg: { width: '100%', height: 150, borderRadius: 12, backgroundColor: '#fff', overflow: 'hidden' },
  guideImgInner: { width: '100%', height: '100%' },
  guideExpand: { position: 'absolute', bottom: 6, right: 6, width: 24, height: 24, borderRadius: 12, backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center' },
  guideCap: { textAlign: 'center', fontSize: 10, color: c.fgMuted, marginTop: 5, textTransform: 'uppercase', letterSpacing: 0.4 },
  // maximised photo viewer
  viewerBg: { flex: 1, backgroundColor: 'rgba(0,0,0,0.96)', justifyContent: 'center' },
  viewerFooter: { position: 'absolute', bottom: 48, left: 0, right: 0, alignItems: 'center' },
  viewerCap: { color: '#fff', fontSize: 13, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 10 },
  viewerDots: { flexDirection: 'row', gap: 7 },
  dot: { width: 7, height: 7, borderRadius: 3.5, backgroundColor: 'rgba(255,255,255,0.3)' },
  dotOn: { backgroundColor: '#fff' },
  viewerClose: { position: 'absolute', top: 54, right: 22, width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.12)', alignItems: 'center', justifyContent: 'center' },
  stepRow: { flexDirection: 'row', gap: 10, marginBottom: 11, alignItems: 'flex-start' },
  stepNum: { fontSize: 12, fontWeight: '800', color: c.brandCyan, width: 15, lineHeight: 19, textAlign: 'center' },
  stepTxt: { flex: 1, fontSize: 13.5, color: c.fgSecondary, lineHeight: 19 },
  guideCredit: { fontSize: 10.5, color: c.fgFaint, marginTop: 12 },
})
