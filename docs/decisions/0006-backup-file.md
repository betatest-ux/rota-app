# 6. Keeping one backup file up to date

**Date:** 31 December 2026. **Status:** works on Android with a file on the phone. iPhone needs our own code. Google Drive and iCloud Drive are not tested.

**Android:** `expo-file-system` is enough. The user picked a file once. After the app was fully closed and reopened, it wrote to the same file without asking again.
- It can only pick a file or folder that exists. To save a new backup, ask the user to choose a folder and create the file inside it.

**iPhone:** `expo-file-system` cannot do this. Corrected on 31 December 2026, after a test on an iPhone simulator.
- Its file picker gives the app a **copy** (`asCopy: true` in `FilePickingUtils.swift`). In the test the app wrote to the copy, and the file the user picked did not change. An app that trusted this would say "backed up" when nothing was saved.
- Its folder picker opens the real folder, but does not save the "bookmark" an iPhone app needs to get back to it after a restart.
- Phase 2 needs a small native module that opens the real file or folder and saves a bookmark. Apple's documentation page could not be read from the build container, so check it first.

**For both**
- Permission belongs to one phone. After moving to a new phone, ask the user to choose the file again, and say so plainly.
- After every backup, read the file back and compare it. A write that does not fail is not proof.
- Any failed write must show in Settings as "Not backed up since...". It must never fail silently.
- If Google Drive or iCloud Drive refuses repeated writes, fall back to a reminder and the normal share button.
