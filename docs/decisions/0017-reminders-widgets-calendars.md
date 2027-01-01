# 17. Reminders, widgets and phone calendars

1 January 2027. Phase 8. Builds on notes 4 and 8.

## Reminders

- Each reminder is for shifts (all, or some types), appointments, payday or the end of a pay period. It comes a set time before, or at a clock time up to three days before.
- The app sets the next 62 notices each time it opens, goes to the background or changes, because iPhones hold 64. If more are left out, the last one says "Open your rota".
- A notice's id is worked out from what it says and when. The app compares the phone's list with its own, so an edited shift cancels the old notice and nothing is sent twice.
- Android fixes a sound when its channel is made, so each sound has its own channel.
- The app always says to keep another alarm for shifts that must not be missed.

## Loud alarms

- **Android:** an alarm clock notification on the alarm volume.
- **iPhone with iOS 26 or later:** AlarmKit, through a small module of our own (`modules/loud-alarm`). Apple does not publish how many alarms an app can have, so the app sets the nearest 20 and uses time-sensitive notifications for the rest, or if permission is refused.
- **Older iPhones:** a longer sound that stays quiet on silent. The screen says so.

## Widgets

There are two, Next shift and This week. Each gets 14 days of entries, then asks to be opened.

iPhones change widgets on time by themselves. Android does not, and neither does `expo-widgets`, so `modules/widget-clock` sets an alarm for the next change. It writes what the widget shows where `expo-widgets` 58 keeps it. **Check that place when updating `expo-widgets`.** The Android checks fail if it moves.

## Phone calendars

- Shifts go into a calendar the user picks: 31 days back, and a year ahead. Each says "Work" unless the user chooses the shift type. Pay, notes, pictures and job names are never added.
- **There is no `calendar_link` table, which changes PLAN.md section 5.** Each event carries the shift's id in its notes instead. After moving to a new phone a table would be out of date and every shift would be added twice. With the id in the event, the app finds its own events and changes them. It never touches an event without one.
- The chosen calendar belongs to the phone, not the rota, so it is not in backups. Its id, title and account must all match, because the same id can be somebody else's calendar on another phone.
- Sharing uses the calendar's own sharing, so the app needs no server. The app links to Google's, Apple's and Microsoft's guides.
- Events from other calendars are read when needed and never saved.

## For Google Play

`USE_EXACT_ALARM` is allowed for calendar apps that show event reminders, and needs a declaration in Play Console before release.

## Found on the way

The random test for shift clashes found a real fault: when one part of a shift ended in the hour skipped in March, a clash could be missed. It is fixed, with its own test.
