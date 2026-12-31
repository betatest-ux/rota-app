# 6. Keeping one backup file up to date

**Date:** 31 December 2026. **Status:** works on Android with a file on the phone. iPhone needs our own code. Google Drive and iCloud Drive are not tested.

**Android:** `expo-file-system` is enough. The user picked a file once. After the app was fully closed and reopened, it wrote to the same file without asking again.
- It can only pick a file or folder that exists. To save a new backup, ask the user to choose a folder and create the file inside it.

**iPhone:** `expo-file-system` can open a file the user picks, but its code does not save a "bookmark", which is how an iPhone app gets back to that file after a restart. Phase 2 needs a small native module for this. Apple's documentation page could not be read from the build container, so check it first.

**For both**
- Permission belongs to one phone. After moving to a new phone, ask the user to choose the file again, and say so plainly.
- Any failed write must show in Settings as "Not backed up since...". It must never fail silently.
- If Google Drive or iCloud Drive refuses repeated writes, fall back to a reminder and the normal share button.
