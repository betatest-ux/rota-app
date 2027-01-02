#!/usr/bin/env bash
# Runs one part of the phone checks on an iPhone simulator. Needs a Mac with Xcode, Maestro and XcodeGen.
# Usage: scripts/ios-simulator-checks.sh app|look|import|widget|backup|store path/to/MyShiftWorkCalendar.app output-folder
set -uo pipefail
part=$1
app=$(cd "$2" && pwd)
mkdir -p "$3"
out=$(cd "$3" && pwd)
flows=$(cd "$(dirname "$0")/../e2e" && pwd)
bundle=com.socialcarekit.myshiftworkcalendar
failed=0

device() { # its name, as a pattern
  xcrun simctl list devices available -j |
    python3 -c "import json,re,sys; d=json.load(sys.stdin)['devices']; print([p['udid'] for r in sorted(d) if 'iOS' in r for p in d[r] if re.fullmatch(sys.argv[1], p['name'])][-1])" "$1"
}
british() { # dates and times as people in the UK see them
  xcrun simctl spawn "$phone" defaults write -g AppleLocale -string en_GB
  xcrun simctl spawn "$phone" defaults write -g AppleLanguages -array en-GB
}
name='iPhone 17'
[ "$part" = store ] && name='iPhone 17 Pro Max'
phone=$(device "$name")
xcrun simctl boot "$phone" || true
xcrun simctl bootstatus "$phone" -b >/dev/null
british
xcrun simctl install "$phone" "$app"

# A new simulator is busy for a while after it starts, and can freeze for a minute. Wait until the
# Mac is quiet, for up to five minutes, and open the app once so that its first start is done.
for _ in $(seq 1 30); do
  load=$(sysctl -n vm.loadavg | awk '{print int($2)}')
  [ "$load" -lt "$(sysctl -n hw.ncpu)" ] && break
  sleep 10
done
echo "Starting with a load of $load on $(sysctl -n hw.ncpu) processors"
xcrun simctl launch "$phone" "$bundle" && sleep 5
xcrun simctl terminate "$phone" "$bundle" || true

pass() { echo "PASS $1"; }
fail() {
  echo "FAIL $1"
  failed=1
}
# Tries twice, because a frozen simulator is not a fault in the app. A crash still fails, below.
try_twice() { # what it shows, then the command
  local name=$1
  shift
  if "$@"; then pass "$name"; return; fi
  echo "RETRY $name: the first try failed"
  if "$@"; then pass "$name (second try)"; else fail "$name"; fi
}
flow() { try_twice "$1" maestro --device "$phone" test --no-ansi "$flows/$1.yaml"; }
container() { xcrun simctl get_app_container "$phone" "$@"; }

check_app() {
  flow calendar
  flow pattern
  flow hours
  flow pay
  flow leave
  flow reminders
  # Opening the app again must not add a shift to the phone's calendar twice.
  xcrun simctl terminate "$phone" "$bundle" || true
  xcrun simctl launch "$phone" "$bundle" && sleep 15
  calendar=$(find "$HOME/Library/Developer/CoreSimulator/Devices/$phone/data" -name 'Calendar.sqlitedb' | head -1)
  count() { sqlite3 "$calendar" "select $1 from CalendarItem where summary='Work'"; }
  echo "The calendar has $(count 'count(*)') shifts, and $(count 'count(distinct start_date)') different starts"
  if [ "$(count 'count(*)')" -gt 0 ] && [ "$(count 'count(*)')" = "$(count 'count(distinct start_date)')" ]; then
    pass "shifts are in the phone's calendar once each"
  else
    fail "shifts are in the phone's calendar once each"
  fi
}
check_look() {
  flow calendar
  # Large text and the dark theme, to look at afterwards.
  xcrun simctl ui "$phone" appearance dark
  xcrun simctl ui "$phone" content_size accessibility-large
  flow large-dark
  xcrun simctl ui "$phone" appearance light
  xcrun simctl ui "$phone" content_size large
  flow phone-checks
  data=$(container "$bundle" data)
  database=Documents/SQLite/calendar.db
  if [ -f "$data/$database" ]; then pass "rota is stored where iCloud backs up"; else fail "rota is stored where iCloud backs up"; fi
  if xattr -lr "$data/Documents" | grep -i backup; then fail "nothing is left out of backup"; else pass "nothing is left out of backup"; fi

  before=$(sqlite3 "$data/$database" "select value from probe where key='first'")
  xcrun simctl terminate "$phone" "$bundle" || true
  xcrun simctl install "$phone" "$app"
  after=$(sqlite3 "$(container "$bundle" data)/$database" "select value from probe where key='first'")
  if [ -n "$before" ] && [ "$before" = "$after" ]; then pass "an update keeps the data"; else fail "an update keeps the data"; fi
}
check_import() {
  flow optional-ad
  flow import
}

xcode_test() { # the name of a test in e2e/ios
  tries=$((${tries:-0} + 1))
  local results="$out/try-$tries"
  mkdir -p "$results"
  (
    cd "$flows/ios" && xcodegen generate --quiet &&
      TEST_RUNNER_RESULTS="$results" xcodebuild test -project PhoneTests.xcodeproj -scheme PhoneTests \
        -only-testing:"PhoneTests/$1" -destination "id=$phone" \
        -derivedDataPath "$TMPDIR/phone-tests" >"$results/xcodebuild.log" 2>&1
  )
  local result=$?
  grep -E "^TOOK|error:|Test Case.*(passed|failed)" "$results/xcodebuild.log" | sort -u | head -30
  return $result
}
check_widget() { try_twice "the widget shows the next shift" xcode_test WidgetCheck; }
check_backup() {
  try_twice "a chosen backup file is saved to again after a restart, and opens" xcode_test BackupCheck
}

# The pictures for the App Store, at the sizes Apple asks for. Needs the made-up rota in store.db.
pictures() { # a folder for them
  xcrun simctl status_bar "$phone" override --time 9:41 --batteryState charged --batteryLevel 100 \
    --wifiBars 3 --cellularBars 4 || true
  local documents
  documents=$(container "$bundle" data)/Documents/SQLite
  xcrun simctl terminate "$phone" "$bundle" || true
  mkdir -p "$documents"
  rm -f "$documents"/calendar.db*
  cp store.db "$documents/calendar.db"
  mkdir -p "$out/$1"
  pushd "$out/$1" >/dev/null || return
  try_twice "pictures for the store: $1" maestro --device "$phone" test --no-ansi "$flows/store.yaml"
  popd >/dev/null || return
  # Maestro keeps its pictures in a folder of its own.
  find "$(ls -td "$HOME"/.maestro/tests/*/ | head -1)" -name 'store-*.png' -exec cp {} "$out/$1/" \;
  [ "$(ls "$out/$1" | wc -l)" -eq 6 ] || fail "all six pictures were kept: $1"
  sips -g pixelWidth -g pixelHeight "$out/$1"/store-*.png | grep pixel | sort | uniq -c
}
check_store() {
  pictures iphone
  xcrun simctl shutdown "$phone"
  phone=$(device 'iPad Pro 13.*')
  xcrun simctl boot "$phone" || true
  xcrun simctl bootstatus "$phone" -b >/dev/null
  british
  # An iPad shows the date at the top, and only changes its style when it starts.
  xcrun simctl shutdown "$phone"
  xcrun simctl boot "$phone"
  xcrun simctl bootstatus "$phone" -b >/dev/null
  xcrun simctl install "$phone" "$app"
  xcrun simctl launch "$phone" "$bundle" && sleep 15
  pictures ipad
}

case $part in
store) check_store ;;
app) check_app ;;
look) check_look ;;
import) check_import ;;
widget) check_widget ;;
backup) check_backup ;;
*) fail "unknown part: $part" ;;
esac
crashes=$(find "$HOME/Library/Logs/DiagnosticReports" -name 'MyShiftWorkCalendar*' 2>/dev/null)
if [ -n "$crashes" ]; then
  echo "$crashes" | while read -r report; do cp "$report" "$out/"; done
  fail "the app never crashed"
else
  pass "the app never crashed"
fi
cp -R "$HOME/.maestro/tests/." "$out/" 2>/dev/null || true
exit $failed
