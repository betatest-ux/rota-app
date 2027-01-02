# 20. Locking the app

**Date:** 2 January 2027. **Status:** built. PLAN.md section 4 promised an app lock, but no phase listed it. It was found while checking the plan against the app in Phase 11.

- It is off until the user turns it on in **Settings**. It is free, like everything else.
- It uses the phone's own face, fingerprint or PIN, through `expo-local-authentication`. There is no separate PIN to forget.
- It asks when the app opens, and after a minute away. After a “no” it waits for the Unlock button.
- Sheets and full-screen pictures are windows of their own, so they are hidden by `Window` in `src/ui/Covered.tsx`. Lint stops anyone using a plain `Modal`.
- **It can never lock somebody out for good.** If the phone has no lock any more, or cannot ask, the app opens and the setting turns off. The setting stays on the phone and is not in backups.
- It keeps the rota private from somebody holding an unlocked phone. It does not encrypt anything: the phone's own storage encryption does that (see "Do not encrypt the database" in PLAN.md).
- Widgets, reminders and shared calendars still show shifts, and the setting says so.
- The rota is hidden when the app goes to the back. Android may still show a small picture of it in the list of open apps. Stopping that would also stop people taking screenshots of their own rota.

**Not tested:** a real face, fingerprint or PIN. That needs a real phone.
