#!/usr/bin/env bash
# Runs the flows in e2e/ on an Android emulator, then turns it off. Needs the Android tools and Maestro.
# Usage: scripts/android-emulator-checks.sh rota|look|network|store emulator-name path/to/app.apk output-folder
set -uo pipefail
part=$1
shift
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
  -timezone Europe/London -tcpdump "$out/network.pcap" >"$out/emulator.log" 2>&1 &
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
# What the app has sent and received, as counted by Android. That includes what Google Play
# services fetch for it. Rows with a tag repeat bytes from the row without one.
# Nothing, until somebody chooses the ad.
user=$(adb shell pm list packages -U "$bundle" | tr -d '\r' | sed -n 's/.*uid://p')
traffic() {
  adb shell dumpsys netstats --poll >/dev/null 2>&1
  adb shell dumpsys netstats detail | tr -d '\r' |
    awk -v u="uid=$user" '/ident=|uid=/ { mine = index($0 " ", u " ") && /tag=0x0/ } mine { for (i = 1; i <= NF; i++) if ($i ~ /^(rb|tb)=/) { split($i, n, "="); sum += n[2] } } END { print sum + 0 }'
}
# Every connection the app itself makes, by address. The names of the servers are in network.pcap.
watch_connections() {
  adb shell "while true; do cat /proc/net/tcp /proc/net/tcp6 /proc/net/udp /proc/net/udp6; sleep 0.3; done" |
    awk -v u="$user" '$8 == u { print $3; fflush() }' >"$out/connections.txt" 2>/dev/null &
}
nothing_sent() {
  quiet=$(traffic)
  echo "Bytes used before the ad: $quiet (user $user)"
  if [ -n "$user" ] && [ "$quiet" = 0 ]; then pass "nothing is sent or received before the ad"; else fail "nothing is sent or received before the ad"; fi
  sort "$out/connections.txt" 2>/dev/null | uniq -c | head -20
  adb shell dumpsys netstats detail | tr -d '\r' >"$out/netstats.txt"
}

# The rota from the first shift to the reminders, and then with the app closed.
check_rota() {
  flow calendar
  flow pattern
  flow hours
  flow pay
  flow leave

  # A calendar kept only on this phone, as a new emulator has none.
  calendars=content://com.android.calendar
  adb shell content insert --uri "'$calendars/calendars?caller_is_syncadapter=true&account_name=Phone&account_type=LOCAL'" \
    --bind account_name:s:Phone --bind account_type:s:LOCAL --bind name:s:Calendar \
    --bind calendar_displayName:s:Calendar --bind calendar_color:i:-14722420 \
    --bind calendar_access_level:i:700 --bind ownerAccount:s:Phone --bind visible:i:1 --bind sync_events:i:1
  flow reminders
  # Shifts in the phone's own calendar. Opening the app again must not add them twice.
  shared() {
    adb shell content query --uri "$calendars/events" --projection title:description --where "\"deleted=0\"" |
      tr -d '\r' | grep -o 'rota-ref:[^ ,]*' | sort
  }
  reopen() {
    adb shell am force-stop "$bundle"
    adb shell monkey -p "$bundle" 1 >/dev/null 2>&1
    sleep 20
  }
  before=$(shared)
  reopen
  after=$(shared)
  echo "The calendar has $(echo "$after" | grep -c .) shifts"
  if [ -n "$before" ] && [ "$before" = "$after" ] && [ -z "$(echo "$after" | uniq -d)" ]; then
    pass "shifts are in the phone's calendar once each"
  else
    fail "shifts are in the phone's calendar once each"
  fi
  nothing_sent
  # The rest happens with the app closed. First a restart, which clears every alarm on the phone.
  waiting() { adb shell dumpsys alarm | grep -c "RTC_WAKEUP.*$bundle"; }
  on_screen() {
    adb shell uiautomator dump /sdcard/screen.xml >/dev/null 2>&1
    adb shell cat /sdcard/screen.xml
  }
  adb logcat -b crash -d >"$out/crashes-before-restart.txt"
  adb shell input keyevent HOME
  echo "Alarms waiting before the restart: $(waiting)"
  adb reboot
  timeout 300 adb wait-for-device shell 'while [ "$(getprop sys.boot_completed)" != 1 ]; do sleep 2; done'
  sleep 60
  now=$(waiting)
  echo "Alarms waiting after the restart: $now"
  if [ "$now" -gt 0 ]; then pass "reminders are set again after a restart"; else fail "reminders are set again after a restart"; fi

  # Then the clock is moved to just before a reminder, and to just before that shift.
  adb root >/dev/null
  adb wait-for-device
  adb shell settings put global auto_time 0
  set_clock() { adb shell date "$(TZ=Europe/London date -d "@$1" +%m%d%H%M%Y.%S)" >/dev/null; }
  adb pull /data/data/$bundle/files/SQLite/. "$out/database" >/dev/null 2>&1
  start=$(python3 - "$out/database/calendar.db" <<'PY'
import json, sqlite3, sys, time
from datetime import datetime
from zoneinfo import ZoneInfo
rows = sqlite3.connect(sys.argv[1]).execute("select date, segments from shift where status = 'planned' order by date")
starts = (datetime.fromisoformat(f"{date}T{json.loads(parts)[0]['start']}").replace(tzinfo=ZoneInfo("Europe/London")).timestamp() for date, parts in rows)
print(int(min(s for s in starts if s > time.time() + 7200)))
PY
  )
  set_clock $((start - 3630))
  sleep 90
  notices=$(adb shell dumpsys notification --noredact | grep -E "android.title=.*(today|tomorrow)")
  echo "$notices" | sort -u | head -3
  if [ -n "$notices" ]; then pass "a reminder comes with the app closed"; else fail "a reminder comes with the app closed"; fi
  adb shell cmd notification cancel_all >/dev/null 2>&1 || true
  # After a restart the phone shows its first home page, and the widget may be on the next one.
  adb shell input keyevent HOME
  sleep 3
  if [[ $(on_screen) != *"Next shift"* ]]; then
    size=$(adb shell wm size | tr -d '\r' | sed -n 's/.*: //p' | tail -1)
    adb shell input swipe $((${size%x*} * 9 / 10)) $((${size#*x} / 2)) $((${size%x*} / 10)) $((${size#*x} / 2)) 200
    sleep 3
  fi
  set_clock $((start - 30))
  sleep 20
  early=$(on_screen)
  sleep 100
  late=$(on_screen)
  adb exec-out screencap -p >"$out/widget-on-shift.png"
  if [[ $early == *"Next shift"* && $late == *"On shift now"* ]]; then
    pass "the widget changes by itself when a shift starts"
  else
    fail "the widget changes by itself when a shift starts"
    echo "$early" | grep -o 'text="[^"]*"' | head -20
    echo "$late" | grep -o 'text="[^"]*"' | head -20
  fi
}

# The other flows. Each starts from a new app, or needs only a few shifts.
check_look() {
  flow import
  flow calendar
  # Large text and the dark theme, to look at afterwards.
  adb shell cmd uimode night yes >/dev/null
  adb shell settings put system font_scale 2.0
  flow large-dark
  adb shell cmd uimode night no >/dev/null
  adb shell settings put system font_scale 1.0
  flow phone-checks

  nothing_sent
  flow optional-ad
  loud=$(traffic)
  echo "Bytes used after the ad: $loud"
  # Without this, the check above could pass only because the counting does not work.
  if [ "$loud" -gt 0 ]; then pass "the counting of bytes works"; else fail "the counting of bytes works"; fi
}

# Opens the app and leaves it alone.
check_network() {
  adb shell monkey -p "$bundle" 1 >/dev/null 2>&1
  sleep 60
  nothing_sent
}

watch_connections
# Pictures of a made-up rota for Google Play. STORE_ROTA=store.db npx jest tests/store-rota makes it.
check_store() {
  adb root >/dev/null
  adb wait-for-device
  local files=/data/data/$bundle/files/SQLite owner
  owner=$(adb shell stat -c %u "/data/data/$bundle" | tr -d '\r')
  adb shell "mkdir -p $files && rm -f $files/calendar.db*"
  adb push store.db "$files/calendar.db" >/dev/null
  adb shell "chown -R $owner:$owner $files && restorecon -R $files"
  adb shell settings put system time_12_24 24
  adb shell settings put global sysui_demo_allowed 1
  demo() { adb shell am broadcast -a com.android.systemui.demo -e command "$@" >/dev/null; }
  demo enter
  demo clock -e hhmm 0941
  demo battery -e level 100 -e plugged false
  demo network -e wifi show -e level 4 -e fully true -e mobile hide
  demo notifications -e visible false
  flow store
  mkdir -p "$out/android"
  find "$(ls -td "$HOME"/.maestro/tests/*/ | head -1)" -name 'store-*.png' -exec cp {} "$out/android/" \;
  [ "$(ls "$out/android" | wc -l)" -eq 6 ] || fail "all six pictures were kept"
}

case $part in
store) check_store ;;
network) check_network ;;
rota) check_rota ;;
look) check_look ;;
*) fail "unknown part: $part" ;;
esac

crashes=$({ cat "$out/crashes-before-restart.txt" 2>/dev/null; adb logcat -b crash -d; } | grep -A12 "Process: $bundle")
if [ -n "$crashes" ]; then
  echo "$crashes" | head -40
  fail "the app never crashed"
else
  pass "the app never crashed"
fi
cp -R "$HOME/.maestro/tests/." "$out/" 2>/dev/null || true
exit $failed
