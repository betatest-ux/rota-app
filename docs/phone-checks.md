# Checks to do on real phones

These need about 45 minutes per phone. Make a new build first: older ones do not have the calendar. Nothing here goes to a store.

## Get the app onto the phone

On a computer with Node.js 22.16 or later. The first two lines download the project and go into its folder, where every later command must be run:

```bash
git clone -b claude/dreamy-wright-0kqhtb https://github.com/betatest-ux/rota-app.git
cd rota-app
npm install
npx eas-cli@latest login --device
npx eas-cli@latest init
npx eas-cli@latest build --profile preview --platform android
```

`--device` lets you approve the login in a browser on any phone or computer. Without it, the login only works in a browser on the same machine, so it hangs over a remote connection such as Termius.

`init` links the project to your Expo account and changes `app.json`; commit that change. When the build finishes, open its link on the phone and install the app.

For the iPhone, use `--platform ios`. It needs a paid Apple Developer account. Run `npx eas-cli@latest device:create` first, to register the phone.

## Using the calendar

Start as a new user would, and time yourself.

1. Open the app, type your workplace, pick your shifts, and say whether you work a pattern.
2. Tap **Add shifts** and put in a whole month of your real rota. **Write down how long it took from opening the app.** The aim is under two minutes.
3. Swipe quickly through a year of months, then scroll the list. Say if it ever sticks.
4. Open a shift, change its times with the phone's own clock, add a picture with the camera, and save.
5. Turn on the dark theme and the largest text size you would ever use. Say if anything is cut off.
6. Set up your real pattern in **More**, **Patterns**. Say if the app's words for it are not the ones you use, or if your pattern cannot be entered.
7. Open **Hours**. Compare the week with what you know you worked, and read one of the checks. Say if anything in it is wrong or hard to follow.
8. Open **Pay** and set up your real rates. Then tap **Check my payslip** and type in one you have. Say if the app's figure differs, and by how much. This is the best test of pay there is.
9. Open **Leave**, set up your leave year, and compare what is left with what your employer says. Then try **Find the longest break**.
10. Open **More**, **Reminders** and add one before a shift with **Loud alarm** on. Tap **Try it in 10 seconds**, turn on silent mode and lock the phone. Repeat with the phone unlocked, and with Do Not Disturb on. **On an iPhone this is the only real test of the loud alarm.** Write down each time whether you heard it.
11. Restart the phone and leave the app closed. Check that your next real reminder still comes.
12. Add both widgets to your home screen. Look at them during your next shift, without opening the app.
13. Open **More**, **Calendars and sharing** and follow **Share your rota with someone**. Change a shift, then ask them how long it took to reach their phone.
14. Open **More**, **Bring in a rota** and take a picture of your real rota, with other names covered. Count how many boxes were right, wrong and "not read". Wrong ones matter most.
15. Open **More**, **Share my rota** and send a picture and a PDF to yourself. Say if anything is cut off.
16. With a second phone, try **When are we both off?** using the code on each screen.
17. Open **More**, **Settings** and turn on **Lock this app**. Close the app, wait a minute and open it. Try your face or fingerprint, then your PIN.
18. If you can, turn on TalkBack or VoiceOver and add one shift.

Say which words, colours or shift types are not what people at work would use.

## The built-in checks

Tap **More**, then **Open phone checks**.

| Check | What to do | Good result |
|---|---|---|
| Clock changes | Tap Run | "Passed: all 6 shift lengths are right" |
| Pay and hours | Tap Run | "Passed: all 11 worked examples are right" |
| Backup and restore | Tap Run and wait up to a minute | "Passed: five years and three jobs moved exactly" |
| Database | Tap Run and write down the date. Back up the phone, move to another phone or reset this one, install the app, tap Run | The same date |

Only do the last check with a spare phone. **Do not reset a phone you rely on.**

## Keeping a backup in the cloud

This is the most useful check, because only a real phone with your own account can show it. Go back to **More** and tap **Back up or restore**.

1. Tap **Choose where to keep it** and pick Google Drive on Android, or iCloud Drive on iPhone. The app should say "Backed up."
2. Close the app fully, open it again, go back to the same screen and tap **Back up now**. It should say "Backed up." without asking where.
3. Look at the file in the Google Drive or Files app. Its time should have changed.
4. Tap **Open a backup file** and pick that file. You should see "In this backup". Tap **Cancel**.
5. Turn on aeroplane mode and tap **Back up now**. Write down what it says.
6. Turn aeroplane mode off, put the file in the bin in the Google Drive or Files app, then tap **Back up now**. It should say it could not save, not "Backed up."

If you have both, try Google Drive on the iPhone too.

Send Claude Code the phone model, its Android or iOS version, and what each check said.
