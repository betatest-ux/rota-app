#!/usr/bin/env bash
# Runs the flows in e2e/ on an Android emulator, then turns it off. Needs the Android tools and Maestro.
# Usage: scripts/android-emulator-checks.sh emulator-name path/to/app.apk output-folder
set -uo pipefail
mkdir -p "$3"
out=$(cd "$3" && pwd)
flows=$(cd "$(dirname "$0")/../e2e" && pwd)
bundle=com.socialcarekit.myshiftworkcalendar
failed=0
pass() { echo "PASS $1"; }
fail() {
  echo "FAIL $1"
  failed=1
}

emulator -avd "$1" -no-window -no-audio -no-boot-anim -no-snapshot -gpu swiftshader_indirect \
  -timezone Europe/London >"$out/emulator.log" 2>&1 &
trap 'adb emu kill >/dev/null 2>&1 || true' EXIT
timeout 300 adb wait-for-device shell 'while [ "$(getprop sys.boot_completed)" != 1 ]; do sleep 2; done' ||
  { fail "the emulator started"; tail -20 "$out/emulator.log"; exit 1; }
adb shell settings put global window_animation_scale 0
adb shell settings put global transition_animation_scale 0
adb shell settings put global animator_duration_scale 0
adb install "$2" >/dev/null || { fail "the app installs"; exit 1; }
# A new emulator is busy for a while after it starts.
adb shell monkey -p "$bundle" 1 >/dev/null 2>&1
sleep 20
adb shell am force-stop "$bundle"
adb logcat -b crash -c

flow() {
  local run=(maestro test --no-ansi "$flows/$1.yaml")
  if "${run[@]}"; then pass "$1"; return; fi
  # Tries twice, because a frozen emulator is not a fault in the app. A crash still fails, below.
  echo "RETRY $1: the first try failed"
  if "${run[@]}"; then pass "$1 (second try)"; else fail "$1"; fi
}
flow calendar
flow pattern
flow hours
flow pay
flow leave
# Large text and the dark theme, to look at afterwards.
adb shell cmd uimode night yes >/dev/null
adb shell settings put system font_scale 2.0
flow large-dark
adb shell cmd uimode night no >/dev/null
adb shell settings put system font_scale 1.0
flow phone-checks

crashes=$(adb logcat -b crash -d | grep -A12 "Process: $bundle")
if [ -n "$crashes" ]; then
  echo "$crashes" | head -40
  fail "the app never crashed"
else
  pass "the app never crashed"
fi
cp -R "$HOME/.maestro/tests/." "$out/" 2>/dev/null || true
exit $failed
