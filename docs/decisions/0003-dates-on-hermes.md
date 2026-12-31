# 3. Dates and clock changes on the phone

**Date:** 31 December 2026. **Status:** settled. Also passes on an iPhone simulator (iOS 26.5).

**Decision:** use `temporal-polyfill` for all date and time work, always in `Europe/London`.

**What was tested.** The same six shifts run in the unit tests and inside the built app, on Hermes (the engine that runs the app's code on phones).

| Night of 21:00 to 07:00 | Hours |
|---|---|
| Ordinary night | 10 |
| 27 March 2027, clocks go forward | 9 |
| 30 October 2027, clocks go back | 11 |

All six passed on an Android 11 emulator. A property test also checks random nights from 2020 to 2037.

**Limits**
- If the phone's own time zone data is out of date, results could differ. The phone check shows this.
- If a shift starts or ends inside the hour that is skipped or repeated, the library picks a side. Decision note 10 says what the engine does.
