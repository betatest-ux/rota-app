# 6. Keeping one backup file up to date

**Date:** 31 December 2026. **Status:** built on 1 January 2027 in `modules/backup-file`. Works on an Android emulator and an iPhone simulator with a file on the phone. Google Drive and iCloud Drive are not tested.

**What was built.** The user chooses where to save, once, in the phone's own save screen. The app keeps the phone's permission for that file, or a "bookmark" on iPhone, and saves there again after a restart. It reads the file back every time. If an iPhone file is in the bin, the app says it cannot reach it. On Android, a file deleted from the phone is simply made again in the same place. The rest of this note is what Phase 0 found.

**Android:** `expo-file-system` is enough. The user picked a file once. After the app was fully closed and reopened, it wrote to the same file without asking again.
- It can only pick a file or folder that exists, so the app now uses its own module on Android too, which can make a new file.

**iPhone:** `expo-file-system` cannot do this. Corrected on 31 December 2026, after a test on an iPhone simulator.
- Its file picker gives the app a **copy** (`asCopy: true` in `FilePickingUtils.swift`). In the test the app wrote to the copy, and the file the user picked did not change. An app that trusted this would say "backed up" when nothing was saved.
- Its folder picker opens the real folder, but does not save the "bookmark" an iPhone app needs to get back to it after a restart.
- So Phase 2 wrote a small native module that saves a bookmark to the real file.

**For both**
- Permission belongs to one phone. After moving to a new phone, ask the user to choose the file again, and say so plainly.
- After every backup, read the file back and compare it. A write that does not fail is not proof.
- Any failed write must show in Settings as "Not backed up since...". It must never fail silently.
- If Google Drive or iCloud Drive refuses repeated writes, fall back to a reminder and the normal share button.
