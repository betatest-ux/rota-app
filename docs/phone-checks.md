# Checks to do on real phones

These finish Phase 0. They need about 20 minutes per phone. Nothing here goes to a store.

## Get the app onto the phone

On a computer with Node.js 22.13 or later, in this folder:

```bash
npm install
npx eas-cli@latest login
npx eas-cli@latest init
npx eas-cli@latest build --profile preview --platform android
```

`init` links the project to your Expo account and changes `app.json`; commit that change. When the build finishes, open its link on the phone and install the app.

For the iPhone, use `--platform ios`. It needs a paid Apple Developer account. Run `npx eas-cli@latest device:create` first, to register the phone.

## The checks

Open the app and tap **Open phone checks**.

| Check | What to do | Good result |
|---|---|---|
| Clock changes | Tap Run | "Passed: all 6 shift lengths are right" |
| Pay and hours | Tap Run | "Passed: all 11 worked examples are right" |
| Loud alarm | Tap Run, turn on silent mode, lock the phone. Repeat with Do Not Disturb on | Android: you hear it both times. iPhone: silence is expected for now |
| Widget | Add the "Next shift" widget to the home screen, then tap Run | The widget shows the new time |
| Backup file (Android only) | Make a small text file in Google Drive. Tap Run and pick it. Close the app fully, reopen it, tap Run again | "Passed", and the file in Google Drive has the new text. On iPhone this is not built yet, so ignore any result |
| Database | Tap Run and write down the date. Back up the phone, move to another phone or reset this one, install the app, tap Run | The same date |

Only do the last check with a spare phone. **Do not reset a phone you rely on.**

Send Claude Code the phone model, its Android or iOS version, and what each check said.
