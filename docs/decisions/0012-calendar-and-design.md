# 12. Calendar and design system

1 January 2027. Phase 3.

## Choices

- **Fonts and icons are in the app**, added when it is built, so text never changes shape as it loads. Inter and Plus Jakarta Sans are under the SIL Open Font Licence. Icons come from Material Design Icons (Apache 2.0). `scripts/make-icons.py` keeps only the ones we use, which takes the font from 1.3 MB to 18 KB. Icon names are saved in rotas, so never rename or remove one.
- **Any colour.** The writing on a shift turns black or white, whichever is easier to read. A test tries thousands of colours and every one reaches 4.5 to 1.
- **Never colour alone.** Every shift shows its short code. Leave and sickness are outlines. Cancelled and swapped shifts are outlines with the code crossed out.
- **Setting up is two short pages:** the job, then the usual shifts. A pattern can be added in Phase 4. Contracted hours and pay wait until they are needed.
- **Painting leave or sickness over a planned shift marks that shift**, because that is the shift being missed. On an empty day it adds one.
- **Taking off a shift that came from a pattern cancels it.** Deleting it would let the pattern put it back.
- **Each shift remembers when it was added and what it was before each change** of date, times or status. The database does this, so no screen can forget. Section 6.3 explains why it matters.
- **Undo is a button, not a message that disappears.** It names what it will undo.
- **A picture file is deleted only when nothing uses it:** not the rota, undo, or any copy of the rota. It is checked once a day. If a copy cannot be read, nothing is deleted.
- **Shifts show on the day they start.** One that lasts more than a day says "next day".
- **Bank holidays come from every country the user has a job in.**

## Database version 2

Shift types gained what a shift starts as (work, leave or sickness). Shifts gained `created_at` and `history`. Shifts from version 1 get the time they were last changed as the time they were added, because that is all that is known.

## Looking at screens without a phone

`npx expo start --web` shows the screens in a browser with an empty rota that is forgotten on reload. The `.web` files exist only for this. There is no website version of the app. The page needs the headers in the Expo SQLite guide ("Web setup") or the rota will not open.

`tests/app.test.tsx` runs the real screens on a real database, with only the phone pretended.
