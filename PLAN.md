# Rota app: build plan

A free shift planner and rota tracker for people who work in UK residential care: care homes, nursing homes, children's homes and supported living. Android and iOS.

Claude Code should read this file before starting any phase. Research was done on 31 December 2026; sources are in section 14. Items marked **[VERIFY]** came from secondary sources or general knowledge and must be checked against the official page before they are coded.

---

## 1. Product in brief

**Who it is for.** The individual worker: support workers, care assistants, seniors, nurses, waking-night staff, bank and agency staff. Managers come later (section 9, release 1.3).

**The promise.**
- Every feature is free. There is no premium tier, trial, subscription or account.
- No ad ever appears unless the user goes to one screen in Settings and chooses to watch one.
- The rota stays on the user's phone.
- Changing phone never loses the rota.

**Why it can beat what exists.** General shift calendars do not understand care work, and most charge for the useful parts.

| App | What it does well | Where it leaves a gap |
|---|---|---|
| My Shift Planner (4.8, 18k UK ratings) | Patterns, multiple rotas, overtime, pay, widgets, cloud sync | Shows ads. Remove Ads £2.99; Pro £0.99 a month, £9.99 a year or £49.99 lifetime; live sharing £0.79. Its privacy label lists location and identifiers used for tracking. One reviewer said changing a pattern overwrote their history |
| Work Shift Calendar (Shifter) | Fast "painting" of shifts, alarms, statistics | PRO is a paid unlock. Two shifts per day at most. Reviewers report failed purchase restores and lost rosters |
| CareShiftER | Nights, overlap warnings, undo, pay estimates | Paid after 30 days. US-style pay periods |
| RotaCloud, Deputy and similar | Full employer rota systems | Bought by the employer. The worker cannot choose them or keep their own record |

These come from App Store listings. The Google Play listings could not be read, so check them by hand before launch.

**Eight things that set this app apart**
1. **Sleep-ins modelled properly.** A late, sleep-in and early is one duty with three parts, and the app counts its hours in the three different ways that matter (section 4.2).
2. **Payslip check.** Compares what was worked with what was paid, and says which shifts explain the difference.
3. **Minimum wage check** that handles sleep-ins, unpaid handovers and training.
4. **Rest and hours checks** written in plain English, aware that residential care has special rules.
5. **History that cannot be overwritten.** Changing a pattern never alters past shifts.
6. **"What changed?"** When a revised rota is imported, the app lists added, moved and removed shifts.
7. **Leave planner** that shows how to get the longest break for the fewest leave hours.
8. **Backup that works**, tested on every release, because lost data is the most repeated complaint in this category.

**Out of scope.** Resident or care records, clinical notes, clocking in for an employer, chat, job adverts, legal or immigration advice.

---

## 2. Decisions already made

| Area | Decision | Reason |
|---|---|---|
| Framework | Expo SDK 58 (React Native 0.88), TypeScript strict | One codebase, and iOS can be built in the cloud without a Mac. SDK 59 is in pre-release: stay on 58 until launch |
| Navigation | `expo-router` | Default for Expo |
| Storage | `expo-sqlite` with `drizzle-orm` | Works offline, with typed queries and migrations |
| State | Database is the source of truth. `zustand` only for temporary UI state | Avoids two copies of the truth |
| Dates | `temporal-polyfill`, always `Europe/London` | All users work in the UK. Correct across clock changes |
| Server | None | No running costs, so the app can stay free, and there is no personal data to protect on a server |
| Accounts | None | Nothing to sign up for or delete |
| Analytics and crash SDKs | None | Use Play Console vitals and App Store Connect instead |
| Ads | `react-native-google-mobile-ads`, rewarded format only, loaded only after a tap | Section 8 |
| Builds | EAS Build and Submit | Container has no Xcode or simulators |
| Tests | Jest and `fast-check` for logic, React Native Testing Library for screens, Maestro for device flows | |

**Do not encrypt the database with SQLCipher.** Its key would live in the phone's Keychain or Keystore. An Android Keystore key does not move to a new phone, so the restored rota would be unreadable: the exact failure we are trying to avoid. Rely on the phone's own storage encryption, offer an app lock, and offer a passphrase on exported backups.

---

## 3. Architecture

```
app/                  screens (expo-router)
src/domain/           pure TypeScript, no React Native imports
  time/ shifts/ patterns/ hours/ rest/ pay/ leave/ payslip/ import/
src/rules/            UK rules as dated data, plus a loader
src/db/               schema, migrations, repositories
src/services/         notifications, calendar, backup, sharing, widgets, ads
src/ui/               design tokens and components
src/i18n/en-GB/       every visible string
e2e/                  Maestro flows
site/                 privacy policy, support page, app-ads.txt
docs/decisions/       short decision records
```

**Rules**
- `src/domain` never imports from React Native, Expo or the database. Enforce with a lint rule.
- Money is an integer in ten-thousandths of a pound. Durations are integer minutes. No floating-point money. Round once per payslip line.
- Shifts store local London wall time and also a computed duration.
- Ads code lives in one file and is imported by one screen. Enforce with a lint rule.

### Data model

| Table | Key fields |
|---|---|
| `job` | name, employer, workplace, colour, UK nation, contract type (fixed or irregular hours), contracted hours, start date |
| `shift_type` | job, name, short code, colour, icon, default segments |
| `pattern`, `pattern_version` | cycle length, list of days, `effective_from`, `effective_to` |
| `shift` | job, date, status (planned, worked, swapped, cancelled, sick, leave), origin (manual, pattern, import), `pattern_version_id`, `user_edited`, note |
| `shift_segment` | shift, kind, start, end, unpaid break minutes, order |
| `shift_actual` | segment, actual start and end, break taken, awake minutes during a sleep-in, reason |
| `pay_rule` | job, kind, amount, days, time window, priority, `effective_from` |
| `pay_period`, `payslip` | dates, pay date, entered hours, gross, deductions, net |
| `leave_year`, `leave_booking` | entitlement, unit, carry-over, linked shifts |
| `reminder`, `settings`, `change_log` | `change_log` powers undo |

**Segment kinds:** `work`, `waking_night`, `sleep_in`, `on_call_home`, `on_call_site`, `training`, `supervision`, `travel_between_sites`.

**How patterns and history work.** Generate real shift rows 24 months ahead and extend on launch. Changing a pattern creates a new version from a chosen date. Regeneration touches only rows on or after that date that the user has not edited. Always show a preview of what will change, and allow undo.

---

## 4. UK rules engine

### 4.1 Rules are data
Each rule set is a JSON file with `effectiveFrom`, `nation`, `sourceUrl` and `verifiedOn`. Never put a rate or limit in code. If a calculation needs a date later than the newest rates, say "Rates after this date aren't in the app yet" rather than guessing.

### 4.2 One sleep-in, three hour counts
This is the most important idea in the engine. Never reduce a shift to a single "hours" number.

| Count | Sleep-in hours included | Used for |
|---|---|---|
| **Working time** | All of it: the worker must be on site **[VERIFY]** | 48-hour average, rest gaps |
| **Minimum wage hours** | Only time awake for the purposes of working, if suitable sleeping facilities are provided and the worker is expected to sleep for most of it | Minimum wage check |
| **Paid hours** | Whatever the employer's terms say: usually a flat amount, plus an hourly rate if woken | Pay estimate, payslip check |

If the worker is repeatedly woken, show a note that the shift may count as a waking night for minimum wage.

### 4.3 Limits and rates

**Working time (adults)**

| Rule | Value |
|---|---|
| Weekly average | 48 hours over 17 weeks. Can be longer by agreement, up to 52 weeks. Opt-out must be voluntary and written, and can be cancelled with 7 days' notice (up to 3 months if agreed) |
| All jobs | Hours from every job are added together |
| Daily rest | 11 hours between working days |
| Weekly rest | 24 hours each week, or 48 hours each fortnight |
| Break | 20 minutes when working more than 6 hours |
| Night worker | Regularly works at least 3 hours between 11pm and 6am |
| Night limit | Average 8 hours in 24, usually over 17 weeks, with no opt-out. Absolute 8-hour limit if the work involves special hazards or strain |
| Compensatory rest | Equal to the rest that was missed |

- **48-hour average formula (reg. 4) [VERIFY]:** `(A + B) / C`. `A` is hours in the period, `B` is hours from the next working days replacing leave and sickness days, `C` is weeks.
- **Night average formula (reg. 6) [VERIFY]:** normal hours ÷ (days in the period − weekly rest days).
- **Residential care exception (reg. 21) [VERIFY]:** residential institutions can delay rest if they give compensatory rest. A short gap is therefore "worth checking", not automatically a breach.
- **Under 18:** 8 hours a day, 40 hours a week with no averaging, 12 hours daily rest, 48 hours weekly rest, 30-minute break after 4.5 hours.
- **Northern Ireland** has its own regulations **[VERIFY]** each rule separately.

**Minimum wage**

| Age | From April 2026 | From April 2027 |
|---|---|---|
| 21 and over | £12.71 | £13.21 |
| 18 to 20 | £10.85 | £11.27 |
| Under 18, and apprentices | £8.00 | £8.31 |

- A new rate applies from the first pay period **starting** on or after 1 April.
- Overtime, night and weekend premiums above the basic rate do not count towards minimum wage pay **[VERIFY]**.
- Leave any flat sleep-in payment out of the check and tell the user, until its treatment is confirmed **[VERIFY]**.
- Travel between clients or sites counts. Commuting does not.
- Required training counts.

**Holiday**
- Regular hours: 5.6 weeks a year, capped at 28 days. Track it in hours, because 12-hour shifts make "days" misleading.
- Irregular hours and part-year workers in Great Britain: 12.07% of hours worked in each pay period, rounded to the nearest hour. Northern Ireland differs **[VERIFY]**.
- Support rolled-up holiday pay as a separate payslip line.
- Contracts can be more generous, so entitlement can always be edited.

**Tax year 2026/27 (release 1.1)**
- England, Wales and Northern Ireland: £12,570 personal allowance; 20% to £50,270; 40% to £125,140; 45% above.
- National Insurance category A: 8% from £242.01 to £967 a week, then 2%.
- Scottish bands **[VERIFY]**. 2027/28 figures **[VERIFY]** once published.
- Mileage allowance: 55p a mile for the first 10,000 miles, then 25p.

**Changes to watch.** Design for these but do not build until confirmed.
- **Employment Rights Act 2025:** guaranteed-hours offers, reasonable notice of shifts, and pay for shifts cancelled at short notice. No confirmed start date; sources disagree on whether 2027 still holds. From version 1.0, record *when* each shift was added, changed or cancelled, so users already have the history when the right begins.
- **Adult social care Fair Pay Agreement (England):** first agreement expected by April 2028.
- **Sick pay from day one:** reported in force since 6 April 2026 **[VERIFY]**.

### 4.4 Wording
- Say "worth checking", never "illegal" or "your employer owes you".
- Every check has a "Why am I seeing this?" panel: the rule, the numbers used, a GOV.UK link and Acas contact details.
- Every pay figure is labelled as an estimate.
- Each check can be turned off.

### 4.5 Worked examples (must be automated tests)

| # | Case | Expected |
|---|---|---|
| 1 | Late 14:00–22:30, sleep-in 22:30–07:00, early 07:00–14:30, no unpaid breaks, awake 45 min | Working time 24h 30m. Minimum wage hours 16h 45m |
| 2 | Same duty, £13.00 an hour, £60 sleep-in payment, awake time paid hourly | £277.75 gross |
| 3 | Night 21:00–07:00 starting 27 March 2027 | 9 hours |
| 4 | Night 21:00–07:00 starting 30 October 2027 | 11 hours |
| 5 | Late ends 22:00, early starts 07:00 | 9-hour gap, 2 hours short of 11 |
| 6 | Irregular worker, 130 hours in the pay period | 16 hours of holiday (15.69 rounded) |
| 7 | 160 minimum wage hours, £2,000 counted pay, aged 21+, May 2026 | £12.50 an hour, £33.60 short |
| 8 | Pay period 22 March to 21 April 2027 | Uses £12.71, not £13.21 |
| 9 | £12.00 basic, £18.00 on Sundays, May 2026 | Checked at £12.00, so flagged |
| 10 | Four on, four off, 12-hour shifts, 1-hour unpaid break | Averages 38.5 hours a week |
| 11 | Pattern changed from 1 June | Every shift before 1 June is unchanged |

For cases 3 and 4, some employers pay a flat 10 hours. Add a per-job setting for pay; working time always uses real hours.

---

## 5. Features in version 1.0

**Calendar and shifts**
- Month, week and agenda views, and a "next shift" card with a countdown.
- Paint mode: pick a shift type, tap days. A shift takes two taps to add.
- Any number of shifts per day, split shifts and multi-part duties.
- Several jobs, each with its own colour. Clash warnings across jobs.
- Starter shift types: Early, Late, Long day, Waking night, Sleep-in, Late + sleep-in + early, On call, Training, Supervision, Annual leave, Sick.
- Copy a week, bulk edit, undo, search, private notes.
- Bank holidays for England and Wales, Scotland, and Northern Ireland, bundled from GOV.UK data.

**Patterns**
- Templates: 2 on 2 off, 4 on 4 off, 2-2-3, alternate weekends, rolling 2, 3 and 4 week rotas, 24-hour duties with days off.
- Custom builder of any length, live preview, "which day of the cycle are you on?" helper.

**Hours**
- Planned against worked, with quick "finished late", "missed break" and "woken in the night" entries.
- Totals by week, pay period, month and year against contracted hours.
- Rest gap, weekly rest, 48-hour average and night checks.
- Personal weekly hours limit with a label the user types. It covers situations such as a visa condition without the app asking for or storing immigration status.

**Pay**
- Hourly rates with start dates, so a rise does not change past pay.
- Enhancements by night, weekend, bank holiday and overtime. Users choose whether they stack or the highest wins.
- Flat sleep-in, on-call and per-shift payments.
- Weekly, fortnightly, four-weekly and monthly pay periods, with cut-off dates.
- Gross estimate, minimum wage check, payslip check of hours and gross pay.

**Leave**
- Entitlement, booked, taken and remaining, in hours, with leave year start and carry-over.
- Leave planner: pick a month, see which leave gives the longest run of days off.
- Sickness log.

**Reminders and phone features**
- Reminders before shifts, with different lead times for earlies and nights. Payday and pay cut-off reminders.
- Home screen widgets: next shift, and this week.
- Add shifts to the phone calendar. Titles default to "Work" for privacy.

**Sharing and moving data**
- Share a week or month as an image, PDF, text or calendar file, with pay always left out.
- Import calendar and CSV files, with the "What changed?" screen.
- Working hours report as PDF and CSV, useful in a pay query.
- Backup and restore (section 6).

**Confidentiality.** Under every notes field, show: "Don't include residents' names or details."

---

## 6. Data safety

1. **Phone backup.** Include the database in Android Auto Backup and iCloud device backup. Checkpoint the database whenever the app goes to the background.
2. **Own backup file.** One tap exports a versioned file with an optional passphrase. Offer to save to a folder the user picks.
3. **Local snapshots.** Keep the last 7 daily copies. Take another before every migration, import, restore and pattern change.
4. **Restore preview.** Show "412 shifts, 2 jobs, last changed 3 March" before anything is replaced. Offer merge or replace. A failed restore leaves existing data untouched.
5. **Status in Settings.** "Last backed up 2 days ago". One gentle nudge after 30 days without a backup.
6. **Release gate.** Every release must pass a real move to a new phone on both platforms, and open a backup made by every earlier version.

---

## 7. Design

- **Readable half-asleep at 5am.** Large times, strong contrast, a true dark theme, main actions within thumb reach.
- **Never colour alone.** Every shift shows a short code as well as a colour.
- **Accessible.** WCAG 2.2 AA, text up to 200%, full VoiceOver and TalkBack labels such as "Tuesday 4 May, waking night, 9pm to 7am". Minimum target 48 px.
- **Plain English**, around reading age 11. "Rota", not "roster". Many care workers speak English as a second language.
- **Setup in under two minutes:** job, usual shifts, optional pattern. Pay is optional and can wait.
- **Five tabs:** Calendar, Hours, Pay, Leave, More.
- Every screen has useful empty, loading and error states.
- Ask for each permission only when it is first needed, and explain why.

---

## 8. The optional ad

**Constraint.** Google's rewarded ad policy bans text that steers people towards watching, and gives "watch this ad to support our business" as its example. Asking users to view ads in any other format is also banned. So the button **must not say "Support us"**. Breaking this risks the AdMob account.

**Design that fits the rules**
- One row in More: **"Optional video ad"**.
- The screen says: "Watch one video ad and get a thank-you badge on your About page. It doesn't unlock any features."
- Two equal buttons: **Watch ad** and **No thanks**.
- The badge is cosmetic, stays in the app and is awarded only when the ad completes.
- After the ad: "Thank you", with a **Report this ad** link (Apple guideline 2.5.18).
- Each tap plays one ad. It never repeats, prompts, sends a notification or shows a red dot.

**Technical rules**
- Do not start the ads SDK until the user taps **Watch ad**. Set `delayAppMeasurementInit: true`.
- Show Google's consent form at that point only. Request non-personalised ads. Never show Apple's tracking prompt.
- Family-suitable content rating (G). Use test ad units in every non-production build.
- If no ad is available or the phone is offline: "No ad available right now." Never retry in a loop.
- Automated test: a full session that avoids this screen makes no network requests at all.

**What this means for the store listings**
- Google Play must show **"Contains ads"**, even though the ad is optional. Do not advertise "No ads". Say **"No ads unless you choose to watch one"**.
- Privacy labels must declare the data Google's SDK collects, even though it is optional.
- Expect very little income. The plan keeps running costs near zero for this reason.

**Owner action before Phase 10:** ask AdMob support to confirm the wording and the badge as a reward. If they refuse, remove the feature and launch without it. Nothing else depends on it.

---

## 9. After launch

**1.1 Payslip and paperwork**
- Take-home estimate: tax code, Scottish bands, National Insurance, pension, student loan.
- Import a rota from a photo, PDF or pasted text, read on the phone. The user confirms every shift, and the image is then deleted.
- Dates for DBS, mandatory training, supervision and professional registration (NMC, SSSC, Social Care Wales, NISCC), with reminders. Dates only, no certificates.
- Mileage log. Sick pay estimate.
- Loud alarms that work in silent mode, where the phone allows.

**1.2 Life around shifts**
- Compare rotas with a partner or friend through a QR code or file: "When are we both off?"
- Swap helper: creates a message for a colleague and checks rest gaps before you agree.
- Interactive widgets, Live Activities, watch apps.
- Translations, chosen from user requests and checked by native speakers.

**1.3 Rota planner for the home**
- A senior or manager builds a weekly rota on their own device.
- Minimum cover per shift, such as one medication-trained and one driver. Shows gaps, clashes, short rest and unfair spread of weekends and nights.
- Export a wall-ready PDF. Each worker imports their own shifts by QR code or file.
- No live syncing between devices. That would need a server, accounts, running costs and UK GDPR duties for staff data.

---

## 10. Build phases

One phase at a time, in order. Each ends with passing tests, a commit and a short summary. Do not start the next phase until its "Done when" list is met.

### Phase 0: Foundations and risky unknowns
- Create the Expo SDK 58 project, strict TypeScript, linting, Jest, folder structure and GitHub Actions.
- Add lint rules for the `domain` and ads boundaries.
- Settle these unknowns with small experiments, each with a note in `docs/decisions/`:
  - Do `temporal-polyfill` and the London time zone work correctly on Hermes?
  - Is `expo-widgets` good enough on Android, or is `react-native-android-widget` needed?
  - Does the database survive Android Auto Backup and iCloud restore?
  - Can the app keep access to a chosen backup folder on both platforms?

**Done when:** CI is green, a development build opens on a real Android phone and iPhone, and all four notes are written.

### Phase 1: Rules engine
- Verify every **[VERIFY]** item needed for 1.0 against GOV.UK or legislation.gov.uk. Record the URL and date.
- Build `time`, `shifts`, `patterns`, `hours`, `rest`, `pay` and `leave` as pure functions.
- Write the section 4.5 examples as tests first.
- Add property tests. Segments always sum to the duty. Regenerating a pattern twice gives the same result. Past shifts never change.

**Done when:** all worked examples pass, branch coverage of `src/domain` is at least 95%, and no rate appears outside `src/rules`.

### Phase 2: Database and backup
- Schema, migrations, repositories, change log and undo.
- Snapshots, export, preview and restore. Do this now, not at the end.

**Done when:** a 5-year, 3-job data set exports and restores identically, and a corrupted file is refused without harming existing data.

### Phase 3: Design system and calendar
- Tokens, light and dark themes, core components.
- Setup flow, month, week and agenda views, paint mode, shift editor, multi-part duties, several jobs, bank holidays.

**Done when:** a new user can enter a month of shifts in under two minutes, and scrolling is smooth with 5 years of data on a low-cost Android phone.

### Phase 4: Patterns
- Templates, custom builder, preview, versioning, safe regeneration.

**Done when:** a pattern change is previewed, applied and undone, with history intact.

### Phase 5: Hours and rest
- Planned against worked, quick entries, totals, all checks with explanations.

**Done when:** each check has a test for the exact limit, just below it and just above it, and its text has been compared with GOV.UK.

### Phase 6: Pay
- Rates, enhancements, pay periods, gross estimate, minimum wage check, payslip check.

**Done when:** at least 3 real, anonymised payslips from different employers match to the penny, or the difference is explained.

### Phase 7: Leave
- Entitlement, accrual, bookings, sickness, leave planner.

**Done when:** regular, irregular, mid-year starter and 12-hour shift cases all pass.

### Phase 8: Reminders, widgets and calendar
- Keep only the next few weeks of reminders scheduled: iOS allows 64 at a time. Refresh on launch and after edits.
- Android: `USE_EXACT_ALARM` is allowed for calendar apps that show event notifications. Complete the Play declaration.
- Widgets and phone calendar sync, updating existing events rather than duplicating them.

**Done when:** reminders fire correctly across a restart, a clock change and an edited shift.

### Phase 9: Sharing and import
- Image, PDF, text, calendar and CSV output. Calendar and CSV import with "What changed?". Hours report.

**Done when:** importing the same file twice changes nothing, and no shared output contains pay unless it is the hours report and the user asked for it.

### Phase 10: Optional ad
- Build section 8 exactly.

**Done when:** the no-network test passes, refusal and failure paths work, and AdMob's reply is on file.

### Phase 11: Quality pass
- Accessibility audit with VoiceOver and TalkBack at 200% text. Performance on an old phone. Dark theme check.
- Move-to-new-phone test on both platforms.
- Run `/code-review` and `/security-review`, then fix what they find.

**Done when:** no known data-loss or accessibility-blocking bug remains.

### Phase 12: Beta and launch
- Privacy policy, support page and `app-ads.txt` on a small static site.
- Store listings, screenshots, privacy labels, age rating, "Contains ads".
- TestFlight and Google Play closed testing with real care workers on days, waking nights and sleep-ins.
- Staged Google Play release: 10%, 50%, 100%.

**Done when:** both stores approve the app and it has run for a week at 100% without a serious fault.

---

## 11. What the owner needs to do

| When | Task |
|---|---|
| Before Phase 0 ends | Create an Expo account. Have an Android phone and an iPhone available for testing |
| Before Phase 6 | Collect 3 or more anonymised payslips with matching rotas from people who agree to share them |
| Before Phase 10 | Open an AdMob account and send the question in section 8 |
| Before first store upload | Choose the name, check it is free on both stores and the UK trade mark register, and fix the app ID. **The ID can never change after publishing** |
| By Phase 8 | Join the Apple Developer Program and open a Google Play developer account. Both charge a fee |
| By Phase 9 | Recruit testers. New personal Google accounts need **12 testers opted in for 14 days in a row** before release. Aim for 20 |
| Every February | Ask Claude Code to update the April rates, then release before 1 April |

---

## 12. Working with Claude Code

Start each phase in a new session with:

> Read CLAUDE.md and PLAN.md. Do Phase N only. List the tasks, write the tests first, build it, run every check, and tell me what you verified, what you couldn't, and what I need to test on my phone.

**What can be checked in the cloud container:** logic, database, component tests, linting, type checks and browser previews of screens. **What cannot:** iOS, widgets, reminders, backup, calendar sync and ads. Those need a build on a real phone, so Claude Code must say plainly when something is untested on a device.

---

## 13. Risks

| Risk | Response |
|---|---|
| A wrong legal or pay figure | Dated rules with sources, worked examples, cautious wording, yearly review. Ask Acas or an employment adviser to look over the text before launch |
| AdMob rejects the wording | Section 8: launch without the ad |
| Lost data | Section 6, built in Phase 2 and tested on every release |
| Too much in version 1.0 | If time runs short, move the leave planner, CSV import and "this week" widget to 1.1. Never cut backup, sleep-ins or accessibility |
| Notes contain resident details | Prompt under every notes field, nothing leaves the phone, notes left out of sharing by default |
| Rules differ across the UK | Nation is set per job, and each rule names the nations it covers |
| Not enough testers | Recruit early, as the 14-day clock delays the Google launch |

---

## 14. Sources

**Law and rates**
- [Night working hours](https://www.gov.uk/night-working-hours), [rest breaks](https://www.gov.uk/rest-breaks-work), [young workers](https://www.gov.uk/rest-breaks-work/young-workers), [compensatory rest](https://www.gov.uk/rest-breaks-work/compensatory-rest)
- [Maximum weekly hours](https://www.gov.uk/maximum-weekly-working-hours) and [what counts](https://www.gov.uk/maximum-weekly-working-hours/calculating-your-working-hours)
- [Hours that count for minimum wage](https://www.gov.uk/guidance/calculating-the-minimum-wage/working-hours-for-which-the-minimum-wage-must-be-paid), [current rates](https://www.gov.uk/national-minimum-wage-rates), [April 2027 rates](https://www.gov.uk/government/news/lpc-recommendations-take-the-national-living-wage-to-1321)
- [Holiday reforms](https://www.gov.uk/government/publications/simplifying-holiday-entitlement-and-holiday-pay-calculations/holiday-pay-and-entitlement-reforms-from-1-january-2024) and [Acas on irregular hours](https://www.acas.org.uk/irregular-hours-and-part-year-workers)
- [Income tax](https://www.gov.uk/income-tax-rates), [National Insurance](https://www.gov.uk/national-insurance-rates-letters), [mileage](https://www.gov.uk/government/publications/rates-and-allowances-travel-mileage-and-fuel-allowances/travel-mileage-and-fuel-rates-and-allowances), [bank holidays data](https://www.gov.uk/bank-holidays.json)
- [Fair Pay Agreement response](https://www.gov.uk/government/consultations/fair-pay-agreement-process-in-adult-social-care/outcome/fair-pay-agreement-process-in-adult-social-care-government-response)
- Employment Rights Act timing (secondary): [Trowers & Hamlins](https://www.trowers.com/insights/employment-rights-act-2025-implementation-timeline-update), [timeline tracker](https://employmentrightsbill.com/guide/employment-rights-act-2025-timeline/)

**Stores, ads and tools**
- [AdMob rewarded ad policy](https://support.google.com/admob/answer/7313578?hl=en), [AdMob consent](https://support.google.com/admob/answer/13554116)
- [Apple review guidelines](https://developer.apple.com/app-store/review/guidelines/)
- [Google Play testing rule](https://support.google.com/googleplay/android-developer/answer/14151465?hl=en-GB), [target API level](https://support.google.com/googleplay/android-developer/answer/11926878?hl=en), [exact alarms](https://support.google.com/googleplay/android-developer/answer/16558241)
- [Expo SDK 58](https://expo.dev/changelog/sdk-58), [widgets](https://docs.expo.dev/versions/latest/sdk/widgets/), [SQLite](https://docs.expo.dev/versions/latest/sdk/sqlite/), [Google Mobile Ads for React Native](https://docs.page/invertase/react-native-google-mobile-ads)

**Competitors**
- [My Shift Planner](https://apps.apple.com/gb/app/my-shift-planner-calendar/id645662133), [Work Shift Calendar (Shifter)](https://apps.apple.com/au/app/work-shift-calendar-shifter/id1523513035), [CareShiftER](https://apps.apple.com/us/app/careshifter/id6756596239)
