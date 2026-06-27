import React from 'react'
import { StyleSheet } from 'react-native'
import Svg, { Rect, Defs, RadialGradient, Stop } from 'react-native-svg'

// The signature radial aurora wash + centred cyan glow, full-bleed behind chrome.
export default function AuroraBackground() {
  return (
    <Svg style={StyleSheet.absoluteFill} width="100%" height="100%">
      <Defs>
        <RadialGradient id="wash" cx="50%" cy="-10%" r="120%">
          <Stop offset="0%" stopColor="#1f5b8c" />
          <Stop offset="35%" stopColor="#143a6b" />
          <Stop offset="60%" stopColor="#0a1f4a" />
          <Stop offset="100%" stopColor="#061638" />
        </RadialGradient>
        <RadialGradient id="glow" cx="50%" cy="42%" r="62%">
          <Stop offset="0%" stopColor="#40b4d2" stopOpacity="0.28" />
          <Stop offset="70%" stopColor="#40b4d2" stopOpacity="0" />
        </RadialGradient>
      </Defs>
      <Rect x="0" y="0" width="100%" height="100%" fill="url(#wash)" />
      <Rect x="0" y="0" width="100%" height="100%" fill="url(#glow)" />
    </Svg>
  )
}
