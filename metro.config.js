// Learn more https://docs.expo.dev/guides/customizing-metro/
const { getDefaultConfig } = require('expo/metro-config')

const config = getDefaultConfig(__dirname)

// echarts (and zrender) ship an "exports" map whose ESM build breaks under
// Hermes (TS helper init order → "Cannot read property '__extends' of
// undefined"). Resolving via the classic main/module CJS entries fixes it.
// The @wuba/react-native-echarts/svgChart subpath still resolves to its
// physical file, so this is safe.
config.resolver.unstable_enablePackageExports = false

module.exports = config
