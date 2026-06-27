import React from 'react'
import { View, Text, Pressable, StyleSheet } from 'react-native'
import { BlurView } from 'expo-blur'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { LinearGradient } from 'expo-linear-gradient'
import Icon from './Icon'
import { c } from '../theme'

export default function TabBar({ tabs }) {
  const insets = useSafeAreaInsets()
  return (
    <View style={styles.wrap} pointerEvents="box-none">
      <LinearGradient
        colors={['rgba(6,18,42,0)', 'rgba(6,18,42,0.85)', 'rgba(6,18,42,0.96)']}
        locations={[0, 0.4, 1]}
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
      />
      <BlurView intensity={24} tint="dark" style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 12) + 6 }]}>
        {tabs.map((tab) => (
          <Pressable key={tab.key} onPress={tab.onPress} style={styles.tab}>
            <Icon name={tab.icon} size={24} color={tab.color} width={1.8} />
            <Text style={[styles.label, { color: tab.color }]}>{tab.label}</Text>
          </Pressable>
        ))}
      </BlurView>
    </View>
  )
}

const styles = StyleSheet.create({
  wrap: {},   // positioned by Forge's bottom dock (stacked under the rest timer)
  bar: {
    flexDirection: 'row', paddingTop: 8, paddingHorizontal: 20,
    borderTopWidth: 1, borderTopColor: c.borderDivider,
  },
  tab: { flex: 1, alignItems: 'center', gap: 3, paddingVertical: 6 },
  label: { fontSize: 10, fontWeight: '600', letterSpacing: 0.2 },
})
