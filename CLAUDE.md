# Rota app

Free shift planner and rota tracker for UK residential care workers. Android and iOS, built with Expo. Read `PLAN.md` before starting work, and do one phase at a time.

## Product rules
- Every feature is free: no premium tier, subscription, trial or account.
- No ads except the single optional screen in PLAN.md section 8. Never label it "Support us": AdMob policy bans that wording.
- No server, analytics or crash SDK. The app makes no network requests unless the user chooses to watch an ad.
- Changing a pattern must never alter past shifts.
- Never ask for or store residents' details.

## Code rules
- `src/domain` is pure TypeScript: no React Native, Expo or database imports.
- UK rates and limits live only in `src/rules`, with an effective date, source URL and verified date.
- Check anything marked **[VERIFY]** in PLAN.md on GOV.UK or legislation.gov.uk before coding it. Never fill in a rate from memory.
- Money is an integer in ten-thousandths of a pound. Durations are integer minutes. Time zone is `Europe/London`.
- Keep the three hour counts separate: working time, minimum wage hours, paid hours.
- Put all visible text in `src/i18n/en-GB`. Plain British English; "rota", not "roster". Checks say "worth checking", never "illegal".
- Do not add SQLCipher (PLAN.md section 2 explains why).

## Before calling work finished
- Write tests first for domain logic. Run type check, lint and all tests.
- Update PLAN.md if a decision changes, and add a note in `docs/decisions/`.
- Say what was not tested on a real phone.
