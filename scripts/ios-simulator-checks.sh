#!/usr/bin/env bash
# Runs one part of the phone checks on an iPhone simulator. Needs a Mac with Xcode and Maestro.
# Usage: scripts/ios-simulator-checks.sh app|widget|backup path/to/MyShiftWorkCalendar.app output-folder
set -uo pipefail
part=$1
app=$(cd "$2" && pwd)
mkdir -p "$3"
out=$(cd "$3" && pwd)
flows=$(cd "$(dirname "$0")/../e2e" && pwd)
bundle=com.socialcarekit.myshiftworkcalendar
failed=0

phone=$(xcrun simctl list devices available -j |
  python3 -c "import json,sys; d=json.load(sys.stdin)['devices']; print([p['udid'] for r in sorted(d) if 'iOS' in r for p in d[r] if p['name']=='iPhone 17'][-1])")
xcrun simctl boot "$phone" || true
xcrun simctl bootstatus "$phone" -b >/dev/null
xcrun simctl install "$phone" "$app"

pass() { echo "PASS $1"; }
fail() {
  echo "FAIL $1"
  failed=1
}
flow() {
  if maestro --device "$phone" test --no-ansi "$flows/$1.yaml"; then pass "$1"; else fail "$1"; fi
}
container() { xcrun simctl get_app_container "$phone" "$@"; }

check_app() {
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

check_backup() {
  files=$(container com.apple.DocumentsApp groups | awk '/FileProvider.LocalStorage/{print $2}')
  mkdir -p "$files/File Provider Storage"
  file="$files/File Provider Storage/rota-backup.txt"
  echo original >"$file"
  flow backup-file-first
  echo "File now says: $(cat "$file")"
  flow backup-file-again
  echo "File now says: $(cat "$file")"
}

case $part in
app) check_app ;;
widget) flow widget-on-home-screen ;;
backup) check_backup ;;
*) fail "unknown part: $part" ;;
esac
cp -R "$HOME/.maestro/tests/." "$out/" || true
exit $failed
