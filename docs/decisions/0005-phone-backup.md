# 5. Does the rota survive a phone backup?

**Date:** 31 December 2026. **Status:** works on an Android emulator. Real phones and iCloud are not tested.

**Decision:** keep the database in the app's normal files folder, with `allowBackup` on.

**What was tested.** On an Android 11 emulator with Android's own backup test service: save a record, back up, delete the app, reinstall it. The record came back exactly.

On an iPhone simulator, the database sits in the Documents folder, which iCloud backs up, and nothing is marked to be left out. Installing an update over the top kept the data. An actual iCloud restore needs a real iPhone.

**What Google's page says**
- App files and databases are included. The limit is 25 MB per app. **Over that, nothing is backed up to the cloud.**
- It runs roughly every night, when the phone is idle and on Wi-Fi, and at least 24 hours after the last one.
- Data is restored when the app is installed, before it can be opened.

**What this means**
- Up to a day or more of changes can be missing, so the user's own backup file still matters.
- Pictures must be kept out of this backup, or they could use up the 25 MB and stop the rota being backed up. `plugins/with-backup-rules.js` does this, and leaves out the app's own copies too. Tested on the emulator on 1 January 2027: the backup held the rota and neither folder. Do not use the cache folder: Android can empty it.
- PLAN.md section 8 still requires a real move between two phones on each platform before every release.
