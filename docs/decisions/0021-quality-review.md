# 21. Quality and security review

**Date:** 2 January 2027. **Status:** done for everything that can be checked without a real phone.

## Security

Checked by hand, because the whole app is too big for one automatic review.

| What | Result |
|---|---|
| Backup files | Wrong, damaged, changed or huge files are refused before anything is replaced. Names that point outside the pictures folder are refused |
| Rota files | Spreadsheets are limited in what they can unpack to. Files over 100 MB are refused. Nothing in a file is ever run |
| Pages for printing | Names and notes are escaped, colours are checked, and a page cannot load anything |
| Spreadsheets we make | A name that starts like a sum is made safe |
| Sent rotas and QR codes | Every part is checked, and only a name and times are read |
| Links from other apps | A test opens every page with nonsense in the link. Nothing is saved. It found one crash, now fixed |
| What other Android apps can reach | Only the app itself, its widgets, and parts of Google's libraries that need a system permission |
| Internet | Only the update check, and the ad if chosen. Lint, a test and a traffic count check this |
| Workflows | They can only read the repository, and use no secrets |
| Libraries | `npm audit` reports problems in Jest's own tools. None of them is in the app |

## Code review

An automatic review of Phases 9 to 11 found 15 problems, all fixed with tests where a test was possible. Most were in reading rotas (note 18). Three still need a real phone: cancelling Face ID, the copy of a file chosen on an iPhone, and a picture with a see-through background on Android.

A page that goes wrong now says so and offers a backup, and the rest of the app carries on. Nothing is sent to us.

## Accessibility

An automatic check (axe) of the calendar, every tab and 13 pages under More, light and dark, found no missing labels. Faint text was fixed. It still reports that the web preview does not say which choice is selected; phones are told in another way, and TalkBack and VoiceOver have yet to confirm it.

## Found by running it on an emulator and a simulator

- **The app used 2.9 MB of data at its first start on Android,** for a newer emoji font. It is now turned off (note 19).
- **Large text on Android cut the tails off letters.** Android makes big text grow more slowly than small text, but not the space for each line, so headings now let the phone choose that space.
- **Words slid under the clock on iPhone** on pages without a bar at the top. They now stop below it.

To repeat these checks, see `.github/workflows/android.yml` and `ios.yml`. They run side by side in parts, and each keeps its pictures. A part that passes only on its second try says so.
