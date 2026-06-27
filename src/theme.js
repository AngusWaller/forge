// ============================================================
// Forge theme — SuperAnne design tokens ported to a JS theme.
// React Native has no CSS custom properties, so the token
// values resolve to literals here. Names mirror the CSS vars.
// ============================================================

export const c = {
  // Brand palette
  brandCyan: '#7ad0ee',
  brandCyanSoft: '#6fd4ee',
  brandCyanDeep: '#4b8fe0',
  brandBlue: '#4b8fe0',
  brandBlueDeep: '#3a78c8',
  brandIndigo: '#0a1f4a',
  brandJet: '#061638',
  brandMint: '#7adfb0',
  brandMintDeep: '#34d399',
  brandMintBg: 'rgba(122,223,176,0.16)',
  brandAmber: '#fcd34d',
  brandAmberBg: 'rgba(252,211,77,0.18)',
  brandCoral: '#f08f6e',
  brandViolet: '#a78bfa',

  // Phase colours (used across charts + legends)
  phaseHyp: '#4b8fe0',
  phaseBridge: '#2dd4bf',
  phaseStrength: '#f59e0b',
  phasePeaking: '#f43f5e',

  // Page backgrounds
  bgPage: '#061638',
  bgWashTop: '#1f5b8c',
  bgWashMid: '#143a6b',
  bgWashLow: '#0a1f4a',
  bgWashBase: '#061638',
  bgGlow: 'rgba(64,180,210,0.28)',

  // Surfaces
  surfaceCard: 'rgba(255,255,255,0.05)',
  surfaceCardHover: 'rgba(255,255,255,0.08)',
  surfaceOverlay: 'rgba(4,10,28,0.6)',

  // Borders
  borderCard: 'rgba(255,255,255,0.12)',
  borderCardStrong: 'rgba(255,255,255,0.18)',
  borderDivider: 'rgba(255,255,255,0.08)',

  // Foreground
  fgPrimary: '#ffffff',
  fgSecondary: 'rgba(255,255,255,0.66)',
  fgMuted: 'rgba(255,255,255,0.42)',
  fgFaint: 'rgba(255,255,255,0.30)',
  fgOnAccent: '#062c1c',

  // Progress
  progressTrack: 'rgba(255,255,255,0.12)',
}

// Linear-gradient stop arrays for expo-linear-gradient.
export const grad = {
  actionPrimary: ['#7ad0ee', '#4b8fe0'],
  actionConfirm: ['#7adfb0', '#34d399'],
  progressFill: ['#7ad0ee', '#7adfb0'],
  // The signature aurora wash (radial in CSS, approximated vertically here).
  wash: ['#1f5b8c', '#143a6b', '#0a1f4a', '#061638'],
  washLoc: [0, 0.35, 0.6, 1],
  // Readiness water-gauge card base.
  gaugeCard: ['#0a1f4a', '#061638'],
}

export const radius = {
  sm: 8, md: 10, lg: 12, xl: 14, '2xl': 16, '3xl': 20, pill: 9999,
}

// box-shadow → RN shadow*/elevation. CSS blur radius is scaled down
// (~0.6×) because RN shadowRadius reads heavier than CSS blur.
export function shadow(height, blur, opacity = 0.22) {
  return {
    shadowColor: '#000',
    shadowOffset: { width: 0, height },
    shadowOpacity: opacity,
    shadowRadius: blur,
    elevation: height + Math.round(blur / 2),
  }
}

export const shadows = {
  sm: shadow(1, 2, 0.18),
  md: shadow(2, 6, 0.22),
  lg: shadow(8, 16, 0.24),
  xl: shadow(12, 22, 0.3),
  confirm: { shadowColor: '#0a9968', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.4, shadowRadius: 10, elevation: 8 },
  primary: { shadowColor: '#3a78c8', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.4, shadowRadius: 10, elevation: 8 },
}

// font-variant-numeric: tabular-nums
export const tnum = { fontVariant: ['tabular-nums'] }
