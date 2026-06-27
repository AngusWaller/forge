#!/usr/bin/env bash
# ============================================================
# Build a standalone, UNSIGNED .ipa for sideloading (SideStore / AltStore).
#
# The app is Expo-managed (no committed ios/), so this:
#   1. `expo prebuild` → generates the native ios/ project (only if missing or --clean)
#   2. `pod install`   → CocoaPods
#   3. xcodebuild Release for device, code signing DISABLED
#   4. wraps the .app into Payload/ → dist/<App>.ipa
#
# The .ipa is intentionally unsigned: SideStore/AltStore re-sign it with your free
# Apple ID on install (7-day cert, auto-refreshed). The JS bundle is embedded by the
# Release build, so the installed app runs fully offline (e.g. at the gym).
#
# Usage:
#   scripts/build-ipa.sh            # incremental (reuses ios/ + Pods if present)
#   scripts/build-ipa.sh --clean    # wipe ios/, prebuild fresh, clean xcode build
#   scripts/build-ipa.sh -h
# ============================================================
set -euo pipefail

# ── locate repo root (this script lives in scripts/) ──
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

CLEAN=0
for arg in "$@"; do
  case "$arg" in
    --clean) CLEAN=1 ;;
    -h|--help) sed -n '2,/^set /{/^set /!p;}' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//'; exit 0 ;;
    *) echo "unknown arg: $arg (use -h)"; exit 2 ;;
  esac
done

OUT_DIR="$ROOT/dist"
DERIVED="$ROOT/ios/build"        # xcode DerivedData (kept for fast incremental rebuilds)
STAGE="$(mktemp -d)"
trap 'rm -rf "$STAGE"' EXIT

log() { printf '\n\033[1;36m▶ %s\033[0m\n' "$*"; }

# ── 1. native project (prebuild) ──
if [[ "$CLEAN" == 1 ]]; then
  log "Clean: removing ios/"
  rm -rf "$ROOT/ios"
fi
if [[ ! -d "$ROOT/ios" ]]; then
  log "Prebuilding native iOS project (expo prebuild)"
  npx expo prebuild --platform ios --no-install
  NEED_PODS=1
else
  echo "ios/ exists — skipping prebuild (use --clean to regenerate)"
  [[ -d "$ROOT/ios/Pods" ]] && NEED_PODS=0 || NEED_PODS=1
fi

# ── 2. CocoaPods ──
if [[ "$NEED_PODS" == 1 ]]; then
  log "pod install"
  ( cd "$ROOT/ios" && pod install )
fi

# ── detect workspace + scheme (Expo names them after the app) ──
PROJ="$(ls -d "$ROOT"/ios/*.xcodeproj 2>/dev/null | head -1 || true)"
[[ -n "$PROJ" ]] || { echo "no .xcodeproj under ios/ — prebuild may have failed"; exit 1; }
SCHEME="$(basename "$PROJ" .xcodeproj)"
WORKSPACE="$ROOT/ios/$SCHEME.xcworkspace"
[[ -d "$WORKSPACE" ]] || { echo "missing $WORKSPACE"; exit 1; }
echo "scheme: $SCHEME   workspace: ios/$SCHEME.xcworkspace"

# ── 3. unsigned Release build for device ──
log "xcodebuild (Release, unsigned, device)"
BUILD_ACTION=build
[[ "$CLEAN" == 1 ]] && BUILD_ACTION="clean build"
# pipe through xcbeautify/xcpretty if available, else raw
PRETTY="cat"
command -v xcbeautify >/dev/null 2>&1 && PRETTY="xcbeautify"
command -v xcpretty   >/dev/null 2>&1 && [[ "$PRETTY" == cat ]] && PRETTY="xcpretty"
set -o pipefail
xcodebuild \
  -workspace "$WORKSPACE" \
  -scheme "$SCHEME" \
  -configuration Release \
  -sdk iphoneos \
  -derivedDataPath "$DERIVED" \
  CODE_SIGNING_ALLOWED=NO \
  CODE_SIGNING_REQUIRED=NO \
  CODE_SIGN_IDENTITY="" \
  $BUILD_ACTION | $PRETTY

# ── 4. package .app → .ipa ──
APP="$(find "$DERIVED/Build/Products/Release-iphoneos" -maxdepth 1 -name '*.app' | head -1)"
[[ -n "$APP" ]] || { echo "build produced no .app under $DERIVED/Build/Products/Release-iphoneos"; exit 1; }

log "Packaging .ipa"
mkdir -p "$OUT_DIR" "$STAGE/Payload"
cp -R "$APP" "$STAGE/Payload/"
IPA="$OUT_DIR/$SCHEME.ipa"
rm -f "$IPA"
( cd "$STAGE" && zip -qry "$IPA" Payload )

# ── report ──
PLIST="$APP/Info.plist"
BID="$(/usr/libexec/PlistBuddy -c 'Print :CFBundleIdentifier' "$PLIST" 2>/dev/null || echo '?')"
VER="$(/usr/libexec/PlistBuddy -c 'Print :CFBundleShortVersionString' "$PLIST" 2>/dev/null || echo '?')"
SIZE="$(du -h "$IPA" | cut -f1)"
printf '\n\033[1;32m✓ built %s\033[0m\n' "$IPA"
echo "  bundle id : $BID"
echo "  version   : $VER"
echo "  size      : $SIZE  (unsigned — SideStore/AltStore will re-sign on install)"
echo ""
echo "Next: open $IPA in SideStore/AltStore on your iPhone (AirDrop or Files) and install."
