import React from 'react'
import Svg, { Path, Circle } from 'react-native-svg'

// Stroke-style line icons, paths lifted verbatim from the Forge design.
// `vb` is the viewBox size; most are 32, some 24.
const ICONS = {
  info: { vb: 32, render: (p) => (<><Circle cx={16} cy={16} r={11} {...p} /><Path d="M16 11v6" {...p} /><Circle cx={16} cy={22} r={1} fill={p.stroke} stroke="none" /></>) },
  clock: { vb: 32, render: (p) => (<><Circle cx={16} cy={16} r={11} {...p} /><Path d="M16 9v7l5 3" {...p} /></>) },
  flame: { vb: 24, render: (p) => <Path d="M12 3c1 3-1 4-1 6a3 3 0 0 0 5 2c1 2 2 3 2 5a6 6 0 0 1-12 0c0-3 2-4 3-7 1 2 2 2 3 1 1-1 0-4-3-7Z" {...p} /> },
  chevronRight: { vb: 32, render: (p) => <Path d="M12 6l9 10-9 10" {...p} /> },
  chevronLeft: { vb: 32, render: (p) => <Path d="M19 6l-7 9 7 9" {...p} /> },
  chevronDown: { vb: 24, render: (p) => <Path d="M6 9l6 6 6-6" {...p} /> },
  chevronUp: { vb: 24, render: (p) => <Path d="M6 15l6-6 6 6" {...p} /> },
  dumbbell: { vb: 24, render: (p) => <Path d="M6.5 6.5v11M17.5 6.5v11M3 9v6M21 9v6M6.5 12h11" {...p} /> },
  bars: { vb: 24, render: (p) => <Path d="M5 20V13M11 20V8M17 20V4" {...p} /> },
  search: { vb: 24, render: (p) => (<><Circle cx={11} cy={11} r={7} {...p} /><Path d="M20 20l-4.3-4.3" {...p} /></>) },
  check: { vb: 32, render: (p) => <Path d="M22 11l-10 10L7 16" {...p} /> },
  plus: { vb: 24, render: (p) => <Path d="M12 5v14M5 12h14" {...p} /> },
  close: { vb: 24, render: (p) => <Path d="M6 6l12 12M18 6L6 18" {...p} /> },
  maximize: { vb: 24, render: (p) => <Path d="M9 4H4v5M15 4h5v5M15 20h5v-5M9 20H4v-5" {...p} /> },
  trash: { vb: 24, render: (p) => <Path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v5M14 11v5" {...p} /> },
  home: { vb: 24, render: (p) => <Path d="M3 11l9-7 9 7M5 10v9h5v-6h4v6h5v-9" {...p} /> },
  train: { vb: 24, render: (p) => <Path d="M4 9v6M7 8v8M17 8v8M20 9v6M7 12h10" {...p} /> },
  insights: { vb: 24, render: (p) => <Path d="M3 17l5-6 4 3 5-9 4 6" {...p} /> },
  profile: { vb: 24, render: (p) => <Path d="M12 12a4 4 0 100-8 4 4 0 000 8zM4 20.5c0-3.6 3.6-5.5 8-5.5s8 1.9 8 5.5" {...p} /> },
}

export default function Icon({ name, size = 20, color = '#fff', width = 1.8 }) {
  const ic = ICONS[name]
  if (!ic) return null
  const p = { stroke: color, strokeWidth: width, fill: 'none', strokeLinecap: 'round', strokeLinejoin: 'round' }
  return (
    <Svg width={size} height={size} viewBox={`0 0 ${ic.vb} ${ic.vb}`}>
      {ic.render(p)}
    </Svg>
  )
}
