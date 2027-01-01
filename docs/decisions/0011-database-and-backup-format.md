# 11. The database, undo and the backup file

**Date:** 1 January 2027. **Status:** built and tested. The results at the end say what has not been tried on a real phone.

## Database

- **One file, no write-ahead log.** PLAN.md said to "checkpoint" the database when the app goes to the background. With SQLite's ordinary journal there is nothing to checkpoint: the file is complete after every change, so a phone backup cannot miss the latest ones.
- **A shift keeps its parts in its own row**, as JSON, not in `shift_segment` and `shift_actual` tables. The parts mean nothing without the shift, and the rules engine takes them whole. Undo and merging can then never split a duty.
- **The database refuses bad data itself.** Tables are `STRICT`, with checks on dates, times, statuses and links. A damaged or edited backup fails on these, not in a screen months later.
- **Our own short migration code**, not `drizzle-kit`. We need a copy before each migration, and we need to open old backups by running the migrations on them. A test compares the tables with the TypeScript types.
- `reminder` and `calendar_link` tables are left for Phase 8, which decides what goes in them.

## Undo

Database triggers record every change as it happens, so no screen can forget to. Each thing the user does is one step. The last 50 are kept, even after the app is closed. A restore clears them, and the copy made just before it is the way back.

## The backup file

`My Shift Work Calendar 2027-01-01 at 12.00.05.backup` is a line that names the app, a line of JSON (format number, time, checksum), then a normal zip with `rota.json` and any pictures. Anyone can get their data out of it without this app.

- **The time in the name** is when the file was first made, so names never clash. Otherwise someone with a new phone could choose the same place before restoring, and replace their only backup with an empty rota.
- **Damage** is found with a SHA-256 checksum before anything else is read.
- **The passphrase** is optional. The key is made with PBKDF2-SHA-256, 600,000 rounds (OWASP's figure), and the file is locked with AES-256-GCM. The passphrase is never stored. The key is kept in the app's own database, next to the same rota it protects, and is never put in a backup file.
- **Encryption comes from the phone** (CryptoKit and CommonCrypto on iPhone), which keeps the App Store's export answer (`ITSAppUsesNonExemptEncryption: false`) simple. **The owner should confirm that answer when submitting.**
- **Old files must always open.** `tests/old-backups` holds a file from every version, and a test opens them all. Run `npm run save-backup-sample` before adding a migration.

## Restoring

The file is loaded into a spare database in memory, brought up to date and checked in full. Only then does the user see a preview, and only after they choose does anything change.

- **Replace** makes this phone match the backup.
- **Merge** keeps what is on both. The latest change to each thing wins, and deleting counts as a change. If one phone deleted a job and the other still has shifts that need it, the job is kept.
- Merging trusts each phone's clock. If one is badly wrong, its changes may win when they should not.

## Copies on the phone

One a day, and seven are kept. Others are made before an update, restore, import or pattern change, and three of each are kept. They are left out of Android's backup because of its 25 MB limit. A damaged database is never copied.

## For Phase 3

Pictures can be added then. Delete a picture file only when the rota, the undo steps and every copy have stopped using it.

## Results, 1 January 2027

The test rota is made up: five years, three jobs, something in every table.

| Checked | Automatic tests | Android 11 emulator | iPhone simulator | Real phone |
|---|---|---|---|---|
| Five years and three jobs restore exactly, with and without a passphrase | Yes | Yes | Yes | **No** |
| A damaged file or wrong passphrase is refused and nothing changes | Yes | Yes | Yes | **No** |
| The app saves to the chosen file again after being closed, without asking | n/a | Yes, in Downloads | Yes, in "On My iPhone" | **No** |
| The saved file opens, shows a preview and restores | Yes | Yes | Opens and shows a preview. The restore button was not pressed there | **No** |
| A damaged rota is explained, and the newest copy brings it back | Yes | Yes | No | **No** |
| Android's own backup holds the rota, without pictures or copies | n/a | Yes | n/a | **No** |

**Never tried:** Google Drive, iCloud Drive, a file in a cloud bin, no signal while saving, and moving between two real phones. `docs/phone-checks.md` has the steps.

Two faults were found this way and fixed:
- Saving shifts was about four times slower than it needed to be (2.3 seconds to fill the test rota, now 0.5).
- On the Backup screen, messages appeared above the part of the page being looked at.

**"Replace" in the iPhone's Files screen loses the older file.** On the simulator, saving over a file with the same name got stuck all three times it was tried. Two of those waited 150 seconds. The older file was gone and the new one never arrived. The app did not say "Backed up." We do not know if a real iPhone does this. Since 1 January 2027 every file has its own name, so Files has no reason to offer it. The iPhone test now saves twice in the same place and checks this. Someone who types an older file's name by hand could still meet it.
