# My Shift Work Calendar, Rota Planner: build plan

Part of [SocialCareKit](https://socialcarekit.com), the free toolkit for UK care staff. A free shift planner and rota tracker for people who work in UK residential care: care homes, nursing homes, children's homes and supported living. Android and iOS.

Claude Code should read this file before starting any phase. Research was done on 31 December 2026; sources are in section 16. Items marked **[VERIFY]** came from secondary sources or general knowledge and must be checked against the official page before they are coded.

---

## 1. Product in brief

**Who it is for.** The individual worker: support workers, care assistants, seniors, nurses, waking-night staff, bank and agency staff. Managers come later (section 11, release 1.3).

**The promise.**
- Every feature is free, with no limits. There is no premium tier, trial, subscription, in-app purchase or account.
- Everything the competitors we checked charge for is included free in version 1.0 (section 3).
- No ad ever appears unless the user goes to one screen in Settings and chooses to watch one.
- The rota stays on the user's phone unless they choose to back it up, sync it or share it.
- Changing phone never loses the rota.

**Why it can beat what exists.** General shift calendars do not understand care work, and most charge for the useful parts.

| App | What it does well | Where it leaves a gap |
|---|---|---|
| My Shift Planner (4.8, 18k UK ratings) | Patterns, multiple rotas, overtime, pay, widgets, cloud sync | Shows ads. Remove Ads £2.99; Pro £0.99 a month, £9.99 a year or £49.99 lifetime; live sharing £0.79. Its privacy label lists location and identifiers used for tracking. One reviewer said changing a pattern overwrote their history |
| Work Shift Calendar (Shifter) | Fast "painting" of shifts, alarms, statistics | PRO is a paid unlock. Two shifts per day at most. Reviewers report failed purchase restores and lost rosters |
| Supershift | Clean design, reports, cloud sync, watch app | Phone calendar export, PDF export, showing other calendars and custom alarm sounds are Pro: $3.99 a month, $9.99 a year or $39.99 lifetime (US prices) |
| CareShiftER | Nights, overlap warnings, undo, pay estimates | Paid after 30 days. US-style pay periods |
| RotaCloud, Deputy and similar | Full employer rota systems | Bought by the employer. The worker cannot choose them or keep their own record |

These come from App Store listings. The Google Play listings could not be read, so check them by hand before launch.

**Eight things that set this app apart**
1. **Sleep-ins modelled properly.** A late, sleep-in and early is one duty with three parts, and the app counts its hours in the three different ways that matter (section 6.2).
2. **Payslip check.** Compares what was worked with what was paid, and says which shifts explain the difference.
3. **Minimum wage check** that handles sleep-ins, unpaid handovers and training.
4. **Rest and hours checks** written in plain English, aware that residential care has special rules.
5. **History that cannot be overwritten.** Changing a pattern never alters past shifts.
6. **"What changed?"** When a revised rota is imported, the app lists added, moved and removed shifts.
7. **Leave planner** that shows how to get the longest break for the fewest leave hours.
8. **Backup that works**, tested on every release, because lost data is the most repeated complaint in this category.

**Out of scope.** Resident or care records, clinical notes, clocking in for an employer, chat, job adverts, legal or immigration advice.

---

## 2. Part of SocialCareKit

[SocialCareKit](https://socialcarekit.com) gives UK social care staff free tools, templates, guides and courses with no sign-up. This app is its rota and shift planner. The website explains the rules; the app applies them to the user's own shifts.

**How the three pieces fit together**

| Piece | Role |
|---|---|
| socialcarekit.com | Guides, rights, calculators, templates, courses |
| SocialCareKit app (`com.socialcarekit.app`) | The website's tools on a phone, with training and CPD records |
| **My Shift Work Calendar** (this app) | Full rota, hours, pay and leave, fully native and offline |

**This is a separate app.** The owner has confirmed it is not merged into the SocialCareKit app. It has its own icon, store listings, privacy policy and releases.

The website already has a simple [Shift Rota tool](https://socialcarekit.com/tools/shift-rota/) with five shift types, patterns, reminders and calendar export. Keep it as the quick browser version, and let this app be the full one.

### 2.1 Name and identity
- App name: **My Shift Work Calendar**, with "Rota planner" as the tagline. The owner chose "My Shift Work Calendar Rota Planner", which is 35 characters. Both stores allow 30, so it is split between the title and the subtitle.
- Store title: **My Shift Work Calendar: Rota** (28 characters). Subtitle: **Rota planner for care workers** (29 characters).
- App ID: `com.socialcarekit.myshiftworkcalendar`. It can still change until the first store upload.
- Very similar names exist, including several apps called "Shift Work Calendar" on the App Store. Search results will be crowded, so the icon and "Part of SocialCareKit" matter.
- Always show "Part of SocialCareKit" near the name in the listings, on the setup screen and on the About page.
- Always write the brand as **SocialCareKit**, as the website does.
- Use the website's look: teal `#0f5257`, amber `#f4a259`, background `#f6f9f9`, text `#1c2b2d`, Plus Jakarta Sans headings and Inter body text. Bundle the fonts in the app. Check contrast in the dark theme.
- The icon belongs to the same family as the SocialCareKit app icon, but is easy to tell apart.

### 2.2 Where the app says so
- **First screen of setup:** "Part of SocialCareKit, free tools for UK care staff."
- **More tab:** a "SocialCareKit" section with the links below.
- **About page:** what SocialCareKit is, and a link to the website.
- **Shared images and PDFs:** a small "Made with My Shift Work Calendar, part of SocialCareKit" footer that the user can turn off.
- **Store listings:** the first paragraph says it is part of SocialCareKit. Developer website is socialcarekit.com.

### 2.3 Links from the app
Each check and calculation links to the matching SocialCareKit page, next to its GOV.UK link.

| In the app | Opens |
|---|---|
| Sleep-in pay | [Sleep-in pay explained](https://socialcarekit.com/rights/sleep-in-pay-explained/) and [checker](https://socialcarekit.com/tools/sleep-in-pay-checker/) |
| Rest gaps and long shifts | [Rest breaks and long shifts](https://socialcarekit.com/rights/rest-breaks-and-long-shifts/) |
| 48-hour average, second jobs | [Second jobs and the 48-hour week](https://socialcarekit.com/rights/secondary-employment-48-hour-week/) and [checker](https://socialcarekit.com/tools/working-time-checker/) |
| Payslip check | [What to check on a payslip](https://socialcarekit.com/rights/payslips-what-to-check/) and [checker](https://socialcarekit.com/tools/payslip-checker/) |
| Travel between visits | [Travel time and minimum wage](https://socialcarekit.com/rights/home-care-travel-time-and-minimum-wage/) |
| Leave | [Holiday calculator](https://socialcarekit.com/tools/holiday-accrual-calculator/) |
| Sickness | [Sick pay for care workers](https://socialcarekit.com/rights/statutory-sick-pay-care-workers/) |
| Zero-hours and agency jobs | [Zero hours](https://socialcarekit.com/rights/zero-hours-contracts-care-workers/), [agency rights](https://socialcarekit.com/rights/agency-workers-rights-in-care/) |
| Personal weekly hours limit | [Health and Care Worker visa rights](https://socialcarekit.com/rights/health-and-care-worker-visa-rights/) |
| Raising a pay problem | [Raising a grievance](https://socialcarekit.com/rights/raising-a-grievance/) |
| More tab | [Courses](https://socialcarekit.com/courses/), [training record](https://socialcarekit.com/tools/my-training-record/), [wellbeing](https://socialcarekit.com/topics/wellbeing/), [offers](https://socialcarekit.com/offers/), [report an error](https://socialcarekit.com/report-error/), [contact](https://socialcarekit.com/contact/) |

- Links open in the phone's browser and carry no tracking codes or user data. Every check still explains itself offline.
- Keep all links in one file. CI checks that each one still loads.
- Do not promote SocialCareKit's paid document pack in this app. Nothing inside it should ask for money.

### 2.4 Bring your rota across
Existing Shift Rota users must not have to start again.
- Import the website's **My Kit backup** file: JSON with `kind: "sck-my-kit"`. The rota is a JSON string under `data.sck_rota_v1`, holding `types`, `patterns` and `shifts`.
- Map the breaks, notes, colours and codes. Shift type `sleep` becomes a `sleep_in` segment. `src: "pattern"` becomes origin `pattern`, anything else `manual`.
- Read only the rota. Ignore certificates, names, courses and every other key. Treat the file as untrusted and validate each field.
- Afterwards, remind the user to turn off shift reminders in the SocialCareKit app, so they are not reminded twice.

### 2.5 Keep the site and the app in agreement
- `npm run check:website-rates` compares `src/rules` with the website's `site/src/data/rates.json` and reports any difference. CI runs it. All 28 figures matched on 31 December 2026.
- The two will differ in one place: the website tool flags any single week over 48 hours, while this app uses the legal average over 17 or 26 weeks. Explain this in the app's help text.

### 2.6 Changes needed on the website
These belong in the separate `betatest-ux/socialcarekit` repository and need the owner's go-ahead.
1. A page for the app with store links. Link to it from the Shift Rota tool, My Kit and the tools list.
2. **A separate privacy policy for this app.** The current policy says "No advertising, ad networks or trackers". That stays true for the website but would be wrong for an app with an optional ad. It must also explain the update check (section 4.1).
3. `https://socialcarekit.com/app-ads.txt`, which AdMob looks for. It does not exist yet.

---

## 3. Every feature is free

### 3.1 The rules
1. No feature is locked, limited, timed or marked "Pro". That covers the number of jobs, patterns, shifts, imports, exports and years.
2. No in-app purchases, subscriptions, trials, donations or licence keys. CI fails if a purchase library is added.
3. Watching the optional ad unlocks nothing. No code outside the ad screen and About page may read the badge.
4. Features added later are free too.
5. If a feature would cost money to run, find a design that does not, or leave it out. Never charge for it.

### 3.2 What others charge for, free here in version 1.0

| Feature | Who charges for it | Built in phase |
|---|---|---|
| No banner or pop-up ads | My Shift Planner, Shifter | All |
| Pay calculation | My Shift Planner, WorkTime | 6 |
| Automatic overtime, with weekly and monthly thresholds | My Shift Planner | 6 |
| Hours and pay reports | My Shift Planner | 9 |
| Multiple patterns | My Shift Planner | 4 |
| Multiple jobs and calendars | My Shift Planner | 3 |
| More than one shift a day | My Shift Planner | 3 |
| Personal appointments beside shifts | My Shift Planner | 3 |
| Custom icons and extra colours | My Shift Planner, Shifter | 3 |
| Pictures on shifts | Shifter | 3 |
| Annual leave tracking | My Shift Planner | 7 |
| Shift reminders | My Shift Planner (its FAQ), WorkTime | 8 |
| Choice of alarm sounds | Supershift | 8 |
| Home screen widget | Shift Work Calendar | 8 |
| Sync to Google, Apple or Outlook calendars | My Shift Planner, Supershift, Shifter, Shift2Cal, WorkTime, Shift Work Calendar | 8 |
| See other calendars beside your shifts | My Shift Planner, Supershift | 8 |
| Live sharing | My Shift Planner (separate subscription) | 8 |
| PDF export | Supershift | 9 |
| Import calendars and shifts | Shifter | 9 |
| Rota import from photo, PDF or spreadsheet | Shift2Cal (first one free) | 9 |
| Compare with colleagues' shifts | Shift Work Calendar | 9 |
| Backup to your own cloud storage | Shifter | 2 |
| Future years | ShiftLife Organizer | 4 |

Sources: the My Shift Planner, Shifter and Supershift rows come from the makers' own pages. The rest come from rival apps' comparison articles. My Shift Planner's FAQ dates from 2022. Spoke also sells upgrades but does not list what they are, so check it by hand. Checked again from the makers' pages on 2 January 2027: nothing they charge for is missing here, and My Shift Planner has since made several patterns free (decision note 22).

**Beyond any of them,** also free: true sleep-in duties, payslip check, minimum wage check, rest checks for care work, "What changed?", leave planner, protected history and SocialCareKit guidance beside each result.

### 3.3 Live sharing and cloud backup without a server
- **Live sharing:** the app writes shifts to a calendar the user picks on their phone. If they have shared that calendar with a partner in Google, Apple or Outlook, changes reach the partner automatically. The app gives step-by-step setup. Pay is never written to it.
- **"When are we both off?"** works live by reading a partner's shared calendar on the phone, or as a snapshot from a QR code or file.
- **Cloud backup:** the app keeps one backup file up to date in a place the user picks, such as iCloud Drive or Google Drive.
- **Limit to be honest about:** this is not instant two-way syncing of one rota across two phones. The user can restore the latest backup on a second device.

---

## 4. Decisions already made

| Area | Decision | Reason |
|---|---|---|
| Framework | Expo SDK 58 (React Native 0.88), TypeScript strict | One codebase, and iOS can be built in the cloud without a Mac. SDK 59 is in pre-release: stay on 58 until launch |
| Navigation | `expo-router` | Default for Expo |
| Storage | `expo-sqlite` with `drizzle-orm`, and our own migrations | Works offline, with typed queries. Decision note 11 |
| State | Database is the source of truth. `zustand` only for temporary UI state | Avoids two copies of the truth |
| Dates | `temporal-polyfill`, always `Europe/London` | All users work in the UK. Correct across clock changes |
| Server | None | No running costs, so the app can stay free, and there is no personal data to protect on a server |
| Accounts | None | Nothing to sign up for or delete |
| Analytics and crash SDKs | None | Use Play Console vitals and App Store Connect instead |
| Ads | `react-native-google-mobile-ads`, rewarded format only, loaded only after a tap | Section 10 |
| Builds | EAS Build and Submit | Container has no Xcode or simulators |
| Updates | Required as soon as one is available | Section 4.1 |
| Widgets | `expo-widgets` on both platforms | Decision note 4 |
| Reading rota photos | Apple Vision on iPhone, Tesseract on Android, through our own `modules/read-rota` | Both work with no connection and send nothing. Google ML Kit was dropped because it reports usage. Decision note 18 |
| Alarms | `expo-notifications` on Android. A small module using Apple's AlarmKit on iPhones with iOS 26 or later | Decision note 8 |
| Backup file | A small module of our own, `modules/backup-file` | Decision notes 6 and 11 |
| Tests | Jest and `fast-check` for logic, React Native Testing Library for screens, Maestro for device flows | |

**Do not encrypt the database with SQLCipher.** Its key would live in the phone's Keychain or Keystore. An Android Keystore key does not move to a new phone, so the restored rota would be unreadable: the exact failure we are trying to avoid. Rely on the phone's own storage encryption, offer an app lock, and offer a passphrase on exported backups.

### 4.1 Required updates
When a newer version is available for the user's phone, the app must be updated before it can be used. This has to ship in version 1.0, because it cannot be added to copies people already have.

**What the user sees.** A full screen that cannot be dismissed: "Update needed. Get the latest version to carry on." It has one main button, **Update now**. It also shows the next shift and a **Back up my rota** button, so nobody is caught out just before work. Reminders and widgets keep working.

**How it works**

| | Android | iOS |
|---|---|---|
| Finding out | Google Play's in-app updates service | Apple has no equivalent, so ask Apple's public App Store lookup for the latest version number |
| Updating | Play's "immediate" full-screen update. If the user cancels, return to the Update needed screen. If interrupted, resume it | Open the app's App Store page |

- Check when the app opens and when it returns to the screen after 6 hours or more.
- The check sends no rota or personal data. Like any web request, it shows the phone's internet address to Google or Apple.
- Compare version numbers as numbers, so 1.10 is newer than 1.9.

**When not to block.** An update cannot be required if it cannot be installed.
- **No signal, or the check fails:** the app opens as normal and checks again next time. It must never lock someone out of their rota in a building with no reception.
- **Phone too old for the new version:** do not block. Explain once that this phone cannot get newer versions.
- **iOS, first 24 hours after release:** wait. The new version can be listed before every phone can download it, and this gives time to pull a bad release.

**Looking after users**
- Take a database snapshot before an update starts and again before any migration.
- Every version must open data from every earlier version, including when several versions were skipped.
- Release in batches, about once a month at most, except for urgent fixes. Each release interrupts every user.
- On iOS, a phased release does not limit required updates, because the lookup shows the new version to everyone. Test each release on TestFlight first.
- On Android, confirm with a test release that a staged rollout prompts only the phones it has reached **[VERIFY]**.

---

## 5. Architecture

```
src/app/              screens (expo-router)
src/domain/           pure TypeScript, no React Native imports
  time/ shifts/ patterns/ hours/ rest/ pay/ leave/ payslip/ import/
src/rules/            UK rules as dated data, plus a loader
src/db/               schema, migrations, repositories
src/services/         notifications, calendar, backup, sharing, widgets, ads
src/ui/               design tokens and components
src/widgets/          home screen widgets
src/links.ts          every outside link
src/i18n/en-GB/       every visible string
e2e/                  Maestro flows
docs/decisions/       short decision records
```

**Rules**
- `src/domain` never imports from React Native, Expo or the database. Enforce with a lint rule.
- Money is an integer in ten-thousandths of a pound. Durations are integer minutes. No floating-point money. Round once per payslip line.
- Shifts store local London wall time and also a computed duration.
- Every outside link lives in one file (section 2.3).
- Ads code lives in one file and is imported by one screen. Enforce with a lint rule.

### Data model

| Table | Key fields |
|---|---|
| `job` | name, employer, workplace, colour, UK nation, contract type (fixed or irregular hours), contracted hours, start date |
| `shift_type` | job, name, short code, colour, icon, default segments |
| `pattern`, `pattern_version` | list of days, `effective_from`. A version lasts until the next one starts |
| `shift` | job, date, status (planned, worked, swapped, cancelled, sick, leave), origin (manual, pattern, import), `pattern_version_id`, `user_edited`, note. Its parts, planned and actual, are in the same row (decision note 11): kind, start, end, breaks, awake minutes during a sleep-in |
| `pay_rule` | job, kind, amount, days, time window, priority, `effective_from` |
| `pay_period`, `payslip` | dates, pay date, entered hours, gross, deductions, net |
| `leave_year`, `leave_booking` | entitlement, unit, carry-over, linked shifts |
| `appointment` | personal events: title, start, end, colour |
| `attachment` | shift, picture file, added date |
| `setting`, `change_log` | `change_log` powers undo |
| `reminder` | what it is for, job, shift types, how long before, loud or not, sound, on or off |

There is no table for calendar events. Each event in the phone's calendar carries its shift's id, so events are updated and not duplicated, even on a new phone (decision note 17).

**Segment kinds:** `work`, `waking_night`, `sleep_in`, `on_call_home`, `on_call_site`, `training`, `supervision`, `travel_between_sites`.

**How patterns and history work.** Generate real shift rows 24 months ahead and extend on launch. Changing a pattern creates a new version from a chosen date. Regeneration touches only rows on or after that date that the user has not edited. Always show a preview of what will change, and allow undo.

---

## 6. UK rules engine

### 6.1 Rules are data
Each rule set is a JSON file with `effectiveFrom`, `nation`, `sourceUrl` and `verifiedOn`. Never put a rate or limit in code. If a calculation needs a date later than the newest rates, say "Rates after this date aren't in the app yet" rather than guessing.

### 6.2 One sleep-in, three hour counts
This is the most important idea in the engine. Never reduce a shift to a single "hours" number.

| Count | Sleep-in hours included | Used for |
|---|---|---|
| **Working time** | All of it: the worker must be on site | 48-hour average, rest gaps |
| **Minimum wage hours** | Only time awake for the purposes of working, if suitable sleeping facilities are provided and the worker is expected to sleep for most of it | Minimum wage check |
| **Paid hours** | Whatever the employer's terms say: usually a flat amount, plus an hourly rate if woken | Pay estimate, payslip check |

If the worker is repeatedly woken, show a note that the shift may count as a waking night for minimum wage.

### 6.3 Limits and rates

**Working time (adults)**

| Rule | Value |
|---|---|
| Weekly average | 48 hours, usually over 17 weeks. **26 weeks for residential and other round-the-clock care** (reg. 4(5) and 21(c)). Up to 52 weeks by collective or workforce agreement. Opt-out must be voluntary and written, and can be cancelled with 7 days' notice (up to 3 months if agreed) |
| All jobs | Hours from every job are added together |
| Daily rest | 11 hours between working days |
| Weekly rest | 24 hours each week, or 48 hours each fortnight. It should normally be on top of the 11 hours' daily rest, so 35 hours (reg. 11(7)) |
| Break | 20 minutes when working more than 6 hours |
| Night worker | Regularly works at least 3 hours between 11pm and 6am |
| Night limit | Average 8 hours in 24, usually over 17 weeks, with no opt-out. Absolute 8-hour limit if the work involves special hazards or strain |
| Compensatory rest | Equal to the rest that was missed |

- **48-hour average formula (reg. 4):** `(A + B) / C`. `A` is hours in the period, `B` is hours from the next working days replacing leave and sickness days, `C` is weeks.
- **Night average formula (reg. 6):** normal hours ÷ (days in the period − weekly rest days).
- **Residential care exception (reg. 21):** residential institutions can delay rest and breaks, and go over the night limit, if they give the same rest later. It does not remove the 48-hour limit, and it does not cover under 18s. A short gap is therefore "worth checking", not automatically a breach.
- **Under 18:** 8 hours a day, 40 hours a week with no averaging, 12 hours daily rest, 48 hours weekly rest, 30-minute break after 4.5 hours.
- **Northern Ireland** has its own regulations (2016 No. 49). The limits above are the same.

**Minimum wage**

| Age | From April 2026 | From April 2027 |
|---|---|---|
| 21 and over | £12.71 | £13.21 |
| 18 to 20 | £10.85 | £11.27 |
| Under 18, and apprentices | £8.00 | £8.31 |

- A new rate applies from the first pay period **starting** on or after 1 April.
- The rate, including the age band, is the one that applies on the first day of the pay period.
- Overtime, night and weekend premiums above the basic rate do not count towards minimum wage pay. Nor does pay for rest breaks (reg. 10(h) and (j)).
- The check covers hourly paid work only. Salaried hours follow different rules, so say so.
- Leave flat sleep-in, on-call and shift payments out of the check and tell the user. They are allowances, which do not count (reg. 10(k), HMRC manual NMWM09090).
- Travel between clients or sites counts. Commuting does not.
- Required training counts.

**Holiday**
- Regular hours: 5.6 weeks a year, capped at 28 days. Track it in hours, because 12-hour shifts make "days" misleading.
- Irregular hours and part-year workers in Great Britain: 12.07% of hours worked in each pay period, rounded to the nearest hour. **Northern Ireland's regulations have no such rate**, so explain that and let the user enter their own figure.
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
- **Sick pay from day one:** in force. GOV.UK says it is paid from the first full day of illness.

### 6.4 Wording
- Say "worth checking", never "illegal" or "your employer owes you".
- Every check has a "Why am I seeing this?" panel: the rule, the numbers used, a GOV.UK link, the matching SocialCareKit page and Acas contact details.
- Every pay figure is labelled as an estimate.
- Each check can be turned off.

### 6.5 Worked examples (must be automated tests)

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

## 7. Features in version 1.0

**Calendar and shifts**
- Month, week and agenda views, and a "next shift" card with a countdown.
- Paint mode: pick a shift type, tap days. A shift takes two taps to add.
- Any number of shifts per day, split shifts and multi-part duties.
- Several jobs, each with its own colour. Clash warnings across jobs.
- Starter shift types: Early, Late, Long day, Waking night, Sleep-in, Late + sleep-in + early, On call, Training, Supervision, Annual leave, Sick.
- Personal appointments beside shifts, without affecting hours or pay.
- Custom shift types with any colour and a full icon set.
- Pictures on shifts, kept on the phone and left out of anything shared.
- Copy a week, bulk edit, undo, search, private notes.
- Bank holidays for England and Wales, Scotland, and Northern Ireland, bundled from GOV.UK data.

**Patterns**
- As many patterns as the user wants, running together or one after another, extended for as long as they are in use.
- Templates: 2 on 2 off, 4 on 4 off, 2-2-3, alternate weekends, rolling 2, 3 and 4 week rotas, 24-hour duties with days off.
- Custom builder of any length, live preview, "which day of the cycle are you on?" helper.

**Hours**
- Planned against worked, with quick "finished late", "missed break" and "woken in the night" entries.
- Totals by week, pay period, month and year against contracted hours.
- Rest gap, weekly rest, 48-hour average and night checks.
- Personal weekly hours limit with a label the user types. It covers situations such as a visa condition without the app asking for or storing immigration status.

**Pay**
- Hourly rates with start dates, so a rise does not change past pay.
- Automatic overtime after a daily, weekly, monthly or pay-period threshold, or after contracted hours.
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
- Choice of reminder and alarm sounds, including a loud alarm that works in silent mode where the phone allows it.
- Home screen widgets: next shift, and this week.
- Automatic sync to a Google, Apple or Outlook calendar on the phone. Titles default to "Work" for privacy.
- Show events from other phone calendars beside shifts.
- Live sharing through a shared calendar (section 3.3).

**Sharing and moving data**
- Share a week or month as an image, PDF, text or calendar file, with pay always left out.
- Import a rota from a photo, screenshot, PDF, spreadsheet, CSV, calendar file or pasted text, read on the phone. The user confirms every shift, then the original is deleted from the app.
- Import from SocialCareKit's Shift Rota tool (section 2.4).
- "What changed?" screen after every import.
- Compare rotas with a partner, friend or colleagues: "When are we both off?"
- Hours and pay reports by week, month, pay period or year, as PDF and CSV. Useful in a pay query.
- Backup and restore (section 8).

**SocialCareKit.** Guidance links beside every result and in the More tab (section 2.3).

**Confidentiality.** Under every notes field and picture button, show: "Don't include residents' names or details."

---

## 8. Data safety

1. **Phone backup.** Include the database in Android Auto Backup and iCloud device backup. The database is one file that is complete after every change (decision note 11). Android limits this backup to 25 MB per app, so leave pictures out of it and put them in the user's own backup file.
2. **Own backup file.** One tap exports a versioned file with an optional passphrase. Offer to keep one file up to date in cloud storage the user picks.
3. **Local snapshots.** Keep the last 7 daily copies. Take another before every migration, import, restore and pattern change.
4. **Restore preview.** Show "412 shifts, 2 jobs, last changed 3 March" before anything is replaced. Offer merge or replace. A failed restore leaves existing data untouched.
5. **Status in Settings.** "Last backed up 2 days ago". One gentle nudge after 30 days without a backup.
6. **Release gate.** Every release must pass a real move to a new phone on both platforms, and open a backup made by every earlier version.

---

## 9. Design

- **Recognisably SocialCareKit.** Same colours, fonts and tone as the website (section 2.1).
- **Readable half-asleep at 5am.** Large times, strong contrast, a true dark theme, main actions within thumb reach.
- **Never colour alone.** Every shift shows a short code as well as a colour.
- **Accessible.** WCAG 2.2 AA, text up to 200%, full VoiceOver and TalkBack labels such as "Tuesday 4 May, waking night, 9pm to 7am". Minimum target 48 px.
- **Plain English**, around reading age 11. "Rota", not "roster". Many care workers speak English as a second language.
- **Setup in under two minutes:** job, usual shifts, optional pattern. Pay is optional and can wait.
- **Five tabs:** Calendar, Hours, Pay, Leave, More.
- Every screen has useful empty, loading and error states.
- Ask for each permission only when it is first needed, and explain why.

---

## 10. The optional ad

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
- Automated test: a full session that avoids this screen makes no network requests except the update check (section 4.1).

**What this means for the store listings**
- Google Play must show **"Contains ads"**, even though the ad is optional. Do not advertise "No ads". Say **"No ads unless you choose to watch one"**.
- Privacy labels must declare the data Google's SDK collects, even though it is optional.
- Expect very little income. The plan keeps running costs near zero for this reason.

**Owner action before Phase 10:** ask AdMob support to confirm the wording and the badge as a reward. If they refuse, remove the feature and launch without it. Nothing else depends on it.

---

## 11. After launch

All of these are free as well.

**1.1 Payslip and paperwork**
- Take-home estimate: tax code, Scottish bands, National Insurance, pension, student loan.
- Dates for DBS, mandatory training, supervision and professional registration (NMC, SSSC, Social Care Wales, NISCC), with reminders. Dates only, no certificates. Offer to bring in dates from SocialCareKit's My training record.
- Mileage log. Sick pay estimate.
- Watch apps.

**1.2 Life around shifts**
- Swap helper: creates a message for a colleague and checks rest gaps before you agree.
- Interactive widgets and Live Activities.
- Translations, chosen from user requests and checked by native speakers.

**1.3 Rota planner for the home**
- A senior or manager builds a weekly rota on their own device.
- Minimum cover per shift, such as one medication-trained and one driver. Shows gaps, clashes, short rest and unfair spread of weekends and nights.
- Export a wall-ready PDF. Each worker imports their own shifts by QR code or file.
- No live syncing between devices. That would need a server, accounts, running costs and UK GDPR duties for staff data.

---

## 12. Build phases

One phase at a time, in order. Each ends with passing tests, a commit and a short summary. Do not start the next phase until its "Done when" list is met.

### Phase 0: Foundations and risky unknowns
- Create the Expo SDK 58 project, strict TypeScript, linting, Jest, folder structure and GitHub Actions.
- Add lint rules for the `domain` and ads boundaries.
- Settle these unknowns with small experiments, each with a note in `docs/decisions/`:
  - Do `temporal-polyfill` and the London time zone work correctly on Hermes?
  - Is `expo-widgets` good enough on Android, or is `react-native-android-widget` needed?
  - Does the database survive Android Auto Backup and iCloud restore?
  - Can the app keep updating one backup file in iCloud Drive and Google Drive?
  - How well does on-phone text recognition read real rota photos and PDFs?
  - Can both platforms sound a loud alarm in silent mode?
  - Required updates: does `expo-in-app-updates` cover Android's immediate update, or is a small native module needed? Is Apple's lookup reliable enough?
- Add CI checks that block purchase libraries and test every SocialCareKit link.

**Done when:** CI is green, a development build opens on a real Android phone and iPhone, and all seven notes are written.

**Status, 31 December 2026:** built, with notes 3 to 9 written and most answers tested on an Android emulator and an iPhone simulator. The iPhone test runs in CI when the app changes. Saving to a chosen backup file on iPhone needs our own code (note 6, Phase 2). **Still open:** the owner's checks on a real Android phone and iPhone, listed in `docs/phone-checks.md`. After those, delete `src/probes` and `src/app/phone-checks.tsx`.

### Phase 1: Rules engine
- Verify every **[VERIFY]** item needed for 1.0 against GOV.UK or legislation.gov.uk. Record the URL and date.
- Build `time`, `shifts`, `patterns`, `hours`, `rest`, `pay` and `leave` as pure functions.
- Write the section 6.5 examples as tests first.
- Add property tests. Segments always sum to the duty. Regenerating a pattern twice gives the same result. Past shifts never change.

**Done when:** all worked examples pass, branch coverage of `src/domain` is at least 95%, and no rate appears outside `src/rules`.

**Status, 31 December 2026:** done. Decision note 10 lists the sources and the choices made. Checking payslips and reading rotas are not part of this phase.

### Phase 2: Database and backup
- Schema, migrations, repositories, change log and undo.
- Write the iPhone module that remembers the chosen backup file (decision note 6). Keep pictures out of the phone backup (note 5).
- Snapshots, export, preview and restore, plus the backup file kept up to date in the user's own cloud storage. Do this now, not at the end.

**Done when:** a 5-year, 3-job data set exports and restores identically, and a corrupted file is refused without harming existing data.

**Status, 1 January 2027:** built, and tested on an Android emulator. On an iPhone simulator, saving, saving again after a restart and opening the file all work. Decision note 11 has the design and results. **Still open:** Google Drive, iCloud Drive and a move between real phones, which need the owner's phones (`docs/phone-checks.md`).

### Phase 3: Design system and calendar
- SocialCareKit colours and fonts, light and dark themes, core components.
- Setup flow, month, week and agenda views, paint mode, shift editor, multi-part duties, several jobs, custom icons and colours, appointments, pictures, bank holidays.
- "Part of SocialCareKit" on the setup and About screens.

**Done when:** a new user can enter a month of shifts in under two minutes, and scrolling is smooth with 5 years of data on a low-cost Android phone.

**Status, 1 January 2027:** built, and tested on an Android emulator, in the light and dark themes and with text at double size. Entering a month of 12 shifts takes 16 taps. Reading a month out of five years takes about 3 thousandths of a second on a computer. Decision note 12 has the choices made. **Still open:** the two-minute and scrolling checks, which need a person with a real low-cost phone (`docs/phone-checks.md`).

### Phase 4: Patterns
- Templates, custom builder, several patterns at once, preview, versioning, safe regeneration.

**Done when:** a pattern change is previewed, applied and undone, with history intact.

**Status, 1 January 2027:** done, and tested on an Android emulator. Decision note 13 has the choices made.

### Phase 5: Hours and rest
- Planned against worked, quick entries, totals, all checks with explanations and SocialCareKit links.

**Done when:** each check has a test for the exact limit, just below it and just above it, and its text has been compared with GOV.UK.

**Status, 1 January 2027:** built, with those tests and that comparison done. Decision note 14 has the choices made. **Still open:** an employment adviser or Acas to read notes 10 and 14.

### Phase 6: Pay
- Rates, automatic overtime, enhancements, pay periods, gross estimate, minimum wage check, payslip check.

**Done when:** at least 3 real, anonymised payslips from different employers match to the penny, or the difference is explained.

**Status, 2 January 2027:** built, and tested with made-up rotas, including on an Android emulator and an iPhone simulator. Decision note 15 has the choices made. **Still open:** the payslips above. None has been tried yet, so the owner needs to collect them.

### Phase 7: Leave
- Entitlement, accrual, bookings, sickness, leave planner.

**Done when:** regular, irregular, mid-year starter and 12-hour shift cases all pass.

**Status, 1 January 2027:** built, and those cases pass. Decision note 16 has the choices made. **Still open:** an employment adviser to confirm how sleep-ins count for irregular hours leave.

### Phase 8: Reminders, widgets and calendars
- Reminders, alarm sounds and widgets. Write the AlarmKit module for iPhone (decision note 8).
- Refresh Android widgets without the app being opened, and refresh every widget when the app starts (note 4).
- Show shifts in the phone calendar and other calendars in the app. Write the live sharing setup guide.
- Keep only the next few weeks of reminders scheduled: iOS allows 64 at a time. Refresh on launch and after edits.
- Android: `USE_EXACT_ALARM` is allowed for calendar apps that show event notifications. Complete the Play declaration.
- Update existing calendar events rather than duplicating them.

**Done when:** reminders fire correctly across a restart, a clock change and an edited shift, and a shift change reaches a second person's phone through a shared calendar.

**Status, 2 January 2027:** built, and tested on an Android emulator and an iPhone simulator. Reminders, the widgets and putting shifts in the phone's calendar work on both. On Android, reminders also come after a restart and with the app closed. Decision note 17 has the choices made. **Still open:** the loud alarm on iPhone, which a simulator cannot show (note 8), and the owner's checks that an alarm is heard and that a change reaches a second phone (`docs/phone-checks.md`).

### Phase 9: Sharing and import
- Image, PDF, text, calendar and CSV output. Hours and pay reports.
- Import from photo, PDF, spreadsheet, CSV, calendar file, pasted text and SocialCareKit's My Kit backup, with "What changed?".
- Photo import: never guess an unclear code. The sleep-in code "SI" was the one most often misread (decision note 7).
- Compare rotas by QR code or file.

**Done when:** importing the same file twice changes nothing, a real My Kit backup imports correctly, photo import works on at least 5 real rota layouts, and no shared output contains pay unless it is a pay report the user asked for.

**Status, 2 January 2027:** built, and tested with made-up rotas on a computer, an Android emulator and an iPhone simulator, from choosing a photo to sharing the result. Decision note 18 has the choices made. **Still open:** real rota photos and a real My Kit backup, which the owner needs to provide.

### Phase 10: Optional ad
- Build section 10 exactly.

**Done when:** the network test passes, refusal and failure paths work, and AdMob's reply is on file.

**Status, 2 January 2027:** built with Google's test ads, and the network test and the refusal and failure paths pass on a computer. Google's test ad played on an iPhone simulator and an Android emulator. On Android, the app used no data at all until the ad. Decision note 19 has the choices made. It stays hidden in store builds until real ad units are added. **Still open:** the owner's AdMob account and Google's reply.

### Phase 11: Quality pass
- Accessibility audit with VoiceOver and TalkBack at 200% text. Performance on an old phone. Dark theme check.
- Move-to-new-phone test on both platforms.
- Build required updates exactly as in section 4.1. Test: update available, no update, no signal, check fails, user cancels, download interrupted, phone too old, and two versions skipped.
- Run `/code-review` and `/security-review`, then fix what they find.

**Done when:** every required-update case passes on real phones using a Play test track, with the iOS lookup simulated until launch, and no known data-loss or accessibility-blocking bug remains.

**Status, 2 January 2027:** built and reviewed. Required updates pass every case in tests on a computer, the code and security reviews are done and their findings fixed (decision note 21), and the app lock promised in section 4 was added (note 20). **Still open, as they need real phones:** VoiceOver and TalkBack, an old phone, moving to a new phone, and updates from a Play test track.

### Phase 12: Beta and launch
- Website changes from section 2.6.
- Store listings that say the app is part of SocialCareKit, screenshots, privacy labels, age rating, "Contains ads".
- Recheck the section 3.2 table against the live competitor apps. Anything paid that is missing gets built or reported to the owner.
- TestFlight and Google Play closed testing with real care workers on days, waking nights and sleep-ins.
- Staged Google Play release: 10%, 50%, 100%.

**Done when:** every row of section 3.2 works free of charge, both stores approve the app and it has run for a week at 100% without a serious fault. Then prove required updates work with version 1.0.1 on both stores.

**Status, 2 January 2027:** the store texts, form answers, launch checklist, pictures (`docs/store`) and website drafts (`docs/website`) are written, and the competitor recheck is done (decision note 22). **Still open, as they need the owner's accounts, approval or testers:** everything in `docs/store/launch-checklist.md`.

---

## 13. What the owner needs to do

| When | Task |
|---|---|
| Before Phase 0 ends | Create an Expo account. Have an Android phone and an iPhone available for testing, and follow `docs/phone-checks.md`. The iPhone build needs a paid Apple Developer account; the Android one does not |
| Before Phase 9 | Collect 5 or more real rota photos or PDFs with different layouts. Cover every name first |
| Before Phase 5 ends | Ask Acas or an employment adviser to read decision note 10 and the wording of the checks |
| Before Phase 6 | Collect 3 or more anonymised payslips with matching rotas from people who agree to share them |
| Before Phase 10 | Open an AdMob account and send the question in section 10 |
| Before first store upload | Check "My Shift Work Calendar" on the UK trade mark register and reserve the store title on both stores, because similar names exist. Fix the app ID. **The ID can never change after publishing** |
| By Phase 8 | Have a Google Play account ready as well. Both stores charge a fee. Use the same ones as the SocialCareKit app, so both appear under one developer |
| Before Phase 12 | Approve the website changes in section 2.6 |
| By Phase 9 | Recruit testers. New personal Google accounts need **12 testers opted in for 14 days in a row** before release. Aim for 20 |
| Every February | Ask Claude Code to update the April rates, then release before 1 April |

---

## 14. Working with Claude Code

Start each phase in a new session with:

> Read CLAUDE.md and PLAN.md. Do Phase N only. List the tasks, write the tests first, build it, run every check, and tell me what you verified, what you couldn't, and what I need to test on my phone.

**What can be checked in the cloud container:** logic, database, component tests, linting, type checks and browser previews of screens. GitHub's Mac machines can also check the iPhone app on a simulator, including its widget (`.github/workflows/ios.yml`). **What cannot:** sound, silent mode, phone backup and restore, calendar sync, ads and anything that depends on a real phone. Those need a build on a real phone, so Claude Code must say plainly when something is untested on a device.

---

## 15. Risks

| Risk | Response |
|---|---|
| A wrong legal or pay figure | Dated rules with sources, worked examples, cautious wording, yearly review. Ask Acas or an employment adviser to look over the text before launch |
| AdMob rejects the wording | Section 10: launch without the ad |
| Lost data | Section 8, built in Phase 2 and tested on every release |
| Too much in version 1.0 | If time runs short, move the leave planner, sickness log and "this week" widget to 1.1. Never cut backup, sleep-ins, accessibility or anything in section 3.2 |
| Notes contain resident details | Prompt under every notes field, nothing leaves the phone, notes left out of sharing by default |
| Rules differ across the UK | Nation is set per job, and each rule names the nations it covers |
| The name is close to existing apps, so it could be refused, challenged or confused | Use the longer store title and SocialCareKit branding. Reserve the name early, and have a second choice ready |
| A faulty required update reaches everyone at once | Section 4.1: beta first, hold the iOS prompt for 24 hours, few releases, snapshot before updating |
| Two SocialCareKit apps confuse people | Clear names and icons, one sentence on each listing saying which does what, and rota import (section 2.4) |
| Rota photos are read wrongly | The user confirms every shift. Manual entry is always as easy to reach |
| Not enough testers | Recruit early, as the 14-day clock delays the Google launch |

---

## 16. Sources

**Law and rates**
- [Night working hours](https://www.gov.uk/night-working-hours), [rest breaks](https://www.gov.uk/rest-breaks-work), [young workers](https://www.gov.uk/rest-breaks-work/young-workers), [compensatory rest](https://www.gov.uk/rest-breaks-work/compensatory-rest)
- [Maximum weekly hours](https://www.gov.uk/maximum-weekly-working-hours) and [what counts](https://www.gov.uk/maximum-weekly-working-hours/calculating-your-working-hours)
- [Hours that count for minimum wage](https://www.gov.uk/guidance/calculating-the-minimum-wage/working-hours-for-which-the-minimum-wage-must-be-paid), [current rates](https://www.gov.uk/national-minimum-wage-rates), [April 2027 rates](https://www.gov.uk/government/news/lpc-recommendations-take-the-national-living-wage-to-1321)
- [Holiday reforms](https://www.gov.uk/government/publications/simplifying-holiday-entitlement-and-holiday-pay-calculations/holiday-pay-and-entitlement-reforms-from-1-january-2024) and [Acas on irregular hours](https://www.acas.org.uk/irregular-hours-and-part-year-workers)
- [Income tax](https://www.gov.uk/income-tax-rates), [National Insurance](https://www.gov.uk/national-insurance-rates-letters), [mileage](https://www.gov.uk/government/publications/rates-and-allowances-travel-mileage-and-fuel-allowances/travel-mileage-and-fuel-rates-and-allowances), [bank holidays data](https://www.gov.uk/bank-holidays.json)
- [Fair Pay Agreement response](https://www.gov.uk/government/consultations/fair-pay-agreement-process-in-adult-social-care/outcome/fair-pay-agreement-process-in-adult-social-care-government-response)
- Employment Rights Act timing (secondary): [Trowers & Hamlins](https://www.trowers.com/insights/employment-rights-act-2025-implementation-timeline-update), [timeline tracker](https://employmentrightsbill.com/guide/employment-rights-act-2025-timeline/)

**Stores, ads and tools**
- [Android in-app updates](https://developer.android.com/guide/playcore/in-app-updates), [Apple phased releases](https://developer.apple.com/help/app-store-connect/update-your-app/release-a-version-update-in-phases)
- [AdMob rewarded ad policy](https://support.google.com/admob/answer/7313578?hl=en), [AdMob consent](https://support.google.com/admob/answer/13554116)
- [Apple review guidelines](https://developer.apple.com/app-store/review/guidelines/)
- [Google Play testing rule](https://support.google.com/googleplay/android-developer/answer/14151465?hl=en-GB), [target API level](https://support.google.com/googleplay/android-developer/answer/11926878?hl=en), [exact alarms](https://support.google.com/googleplay/android-developer/answer/16558241)
- [Expo SDK 58](https://expo.dev/changelog/sdk-58), [widgets](https://docs.expo.dev/versions/latest/sdk/widgets/), [SQLite](https://docs.expo.dev/versions/latest/sdk/sqlite/), [Google Mobile Ads for React Native](https://docs.page/invertase/react-native-google-mobile-ads)

**SocialCareKit**
- [Website](https://socialcarekit.com), [repository](https://github.com/betatest-ux/socialcarekit) (read at commit `d4830b7`), [privacy policy](https://socialcarekit.com/privacy/)

**Competitors**
- What is paid: [My Shift Planner Pro Pack](https://myshiftplanner.com/faq-items/whats-in-the-pro-pack), [Shifter](https://www.lrhsoft.com/wsc.html), [Supershift](https://apps.apple.com/us/app/supershift-shift-calendar/id1104165041), and comparison articles written by rivals [Shift2Cal](https://shift2cal.com/en/blog/best-shift-calendar-apps-2027/) and [Spoke](https://shiftdays.co/compare/best-shift-calendar-apps/)
- [My Shift Planner](https://apps.apple.com/gb/app/my-shift-planner-calendar/id645662133), [Work Shift Calendar (Shifter)](https://apps.apple.com/au/app/work-shift-calendar-shifter/id1523513035), [CareShiftER](https://apps.apple.com/us/app/careshifter/id6756596239)
