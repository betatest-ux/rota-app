#!/usr/bin/env bash
# Runs the phone checks on an iPhone simulator. Needs a Mac with Xcode and Maestro.
# Usage: scripts/ios-simulator-checks.sh path/to/MyShiftWorkCalendar.app output-folder
set -uo pipefail
app=$1
out=$2
flows=$(cd "$(dirname "$0")/../e2e" && pwd)
bundle=com.socialcarekit.myshiftworkcalendar
mkdir -p "$out"
out=$(cd "$out" && pwd)
app=$(cd "$app" && pwd)
failed=0

phone=$(xcrun simctl list devices available -j |
  python3 -c "import json,sys; d=json.load(sys.stdin)['devices']; print([p['udid'] for r in sorted(d) if 'iOS' in r for p in d[r] if p['name']=='iPhone 17'][-1])")
xcrun simctl boot "$phone" || true
xcrun simctl bootstatus "$phone" -b >/dev/null
xcrun simctl list devices booted
xcrun simctl install "$phone" "$app"

flow() { # name, "required" or "report"
  echo "::group::$1"
  (cd "$out" && maestro --device "$phone" test --no-ansi "$flows/$1.yaml")
  local code=$?
  echo "::endgroup::"
  if [ $code -eq 0 ]; then echo "PASS $1"; else echo "FAIL $1 ($2)"; [ "$2" = required ] && failed=1; fi
}

flow phone-checks required

echo "== Where the rota is stored, and whether iCloud backup would skip it"
data=$(xcrun simctl get_app_container "$phone" "$bundle" data)
find "$data" -name 'calendar.db*' | sed "s#$data#app#"
find "$data/Documents" -print0 | xargs -0 xattr -l 2>/dev/null | grep -i backup || echo "No file is marked to be left out of backup."

echo "== What the app gave the widget"
xcrun simctl get_app_container "$phone" "$bundle" groups | while read -r _ group; do
  find "$group" -name '*.plist' -exec plutil -p {} \; | grep -iE 'Updated at|Next shift' | cut -c1-300
done
flow widget-on-home-screen report

echo "== Installing over the top keeps the data"
before=$(sqlite3 "$data/Documents/SQLite/calendar.db" "select value from probe where key='first'")
xcrun simctl terminate "$phone" "$bundle" || true
xcrun simctl install "$phone" "$app"
data=$(xcrun simctl get_app_container "$phone" "$bundle" data)
after=$(sqlite3 "$data/Documents/SQLite/calendar.db" "select value from probe where key='first'")
if [ -n "$before" ] && [ "$before" = "$after" ]; then echo "PASS update keeps data"; else echo "FAIL update keeps data: '$before' '$after'"; failed=1; fi

echo "== Backup file the user picks"
files=$(xcrun simctl get_app_container "$phone" com.apple.DocumentsApp groups | awk '/FileProvider.LocalStorage/{print $2}')
if [ -n "$files" ]; then
  mkdir -p "$files/File Provider Storage"
  echo original >"$files/File Provider Storage/rota-backup.txt"
  flow backup-file-first report
  flow backup-file-again report
  echo "File now says: $(cat "$files/File Provider Storage/rota-backup.txt")"
else
  echo "SKIP: no Files storage on this simulator"
fi
exit $failed
