# My Shift Work Calendar

Part of SocialCareKit (https://socialcarekit.com). Free shift planner and rota tracker for UK residential care workers. Android and iOS, built with Expo. Read `PLAN.md` before starting work, and do one phase at a time.

## Product rules
- Every feature is free and unlimited: no premium tier, purchase, subscription, trial or account. Never add a purchase library, a lock or a usage limit.
- Everything in the PLAN.md section 3.2 table ships free in version 1.0. Don't drop or postpone a row without asking the owner.
- The app is called "My Shift Work Calendar", with the tagline "Rota planner". It is separate from the SocialCareKit app but part of SocialCareKit. Follow PLAN.md section 2 for the name, colours, links and rota import. Write the brand as "SocialCareKit".
- Website changes belong in the separate `betatest-ux/socialcarekit` repository. Ask the owner first.
- No ads except the single optional screen in PLAN.md section 10. Never label it "Support us": AdMob policy bans that wording.
- No server, analytics or crash SDK. The only network requests allowed are the update check and, if the user chooses to watch one, the ad.
- Updates are required when available. Follow PLAN.md section 4.1, including when not to block: never lock anyone out when they have no signal or their phone can't install the update.
- Changing a pattern must never alter past shifts.
- Never ask for or store residents' details.

## Code rules
- `src/domain` is pure TypeScript: no React Native, Expo or database imports.
- UK rates and limits live only in `src/rules`, with an effective date, source URL and verified date.
- Check anything marked **[VERIFY]** in PLAN.md on GOV.UK or legislation.gov.uk before coding it. Never fill in a rate from memory.
- Money is an integer in ten-thousandths of a pound. Durations are integer minutes. Time zone is `Europe/London`.
- Keep the three hour counts separate: working time, minimum wage hours, paid hours.
- Put all visible text in `src/i18n/en-GB`. Plain British English; "rota", not "roster". Checks say "worth checking", never "illegal".
- Do not add SQLCipher (PLAN.md section 4 explains why).

## Expo
- Expo changes every release. Read the docs for the installed SDK before using an API: `npx @expo/agent-cli docs:search <query>`.
- Install packages with `npx expo install <package>`, so versions match the SDK.
- `android/` and `ios/` are generated. Never edit them: change `app.json` or a config plugin.
- Expo Go cannot run this app. It needs a development build.

## Before calling work finished
- Run `npm run check`. It covers types, lint, the boundary rules, formatting, tests and the purchase library check. `npm run check:links` needs a connection.
- Write tests first for domain logic.
- Update PLAN.md if a decision changes, and add a note in `docs/decisions/`.
- Say what was not tested on a real phone.
