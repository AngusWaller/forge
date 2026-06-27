// Apache ECharts for React Native, rendered NATIVELY via @wuba/react-native-echarts
// (react-native-svg backend) — no WebView.
//
// Replaces the old WebView renderer, which fetched ~1MB of echarts from a CDN on
// every mount (slow, online-only) and whose three chart WebViews (Home / Train /
// Plan-debug), under memory pressure, had their WKWebView content process killed —
// after which injectJavaScript silently no-op'd, so toggling a series legend
// stopped repainting the chart. Rendering in-process removes the bridge entirely:
// instant, offline, nothing to freeze.
//
// Two things this depends on:
//  • modular `echarts/core` + `.use()` — NOT the full `echarts` build, which bundles
//    its own zrender that @wuba's external-zrender painter can't render (blank chart);
//  • a single zrender shared by echarts and @wuba. @wuba's `"zrender": "*"` peer
//    otherwise pulls zrender 6, while echarts needs 5 — a 5-vs-6 mismatch makes the
//    painter draw the grid but zero series marks. package.json pins zrender@^5.6.0.
import React, { useRef, useEffect } from 'react'
import * as echarts from 'echarts/core'
import { BarChart, LineChart } from 'echarts/charts'
import { GridComponent, TooltipComponent, MarkLineComponent, MarkPointComponent } from 'echarts/components'
import SvgChart, { SVGRenderer } from '@wuba/react-native-echarts/svgChart'

// Register only what the program / volume / exhaustion charts actually use.
echarts.use([GridComponent, TooltipComponent, MarkLineComponent, MarkPointComponent, BarChart, LineChart, SVGRenderer])

export default function EChart({ option, width, height }) {
  const nodeRef = useRef(null)
  const chartRef = useRef(null)

  // Init the chart ONCE per mount. The wuba README keys init on `option`, but our
  // option is rebuilt on every render (legend toggles, hydration) — re-initing each
  // time disposes the previous instance mid-paint. Init once; drive with setOption.
  useEffect(() => {
    chartRef.current = echarts.init(nodeRef.current, undefined, { renderer: 'svg', width, height })
    return () => {
      if (chartRef.current) { chartRef.current.dispose(); chartRef.current = null }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Push new data on every option change. Force a synchronous paint so the first
  // frame lands deterministically (animation is disabled in the option).
  useEffect(() => {
    const chart = chartRef.current
    if (!chart) return
    chart.setOption(option, true)
    const zr = chart.getZr && chart.getZr()
    if (zr && zr.refreshImmediately) zr.refreshImmediately()
  }, [option])

  // Keep the canvas sized to its layout.
  useEffect(() => {
    if (chartRef.current) chartRef.current.resize({ width, height })
  }, [width, height])

  return <SvgChart ref={nodeRef} style={{ width, height }} />
}
