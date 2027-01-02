# 14. Hours and checks

1 January 2027. Phase 5.

## What counts as worked

- A planned shift that has finished counts as worked as planned. Asking people to confirm every shift would be a chore, and most would stop.
- The quick entries (finished late, missed my break, minutes awake) are worked out from the plan and saved as the real times. The plan is kept, so the two can be compared, and used as evidence in a pay query.
- Paid hours are the main number, because contracts and payslips use them. Leave and sickness count towards contracted hours. Working time and minimum wage hours are shown when they differ.
- **No break entered is not the same as no break.** The app cannot know anybody's break, so it asks for it once, and only says a break was missed when somebody has entered 0 or tapped "I missed my break".

## The checks

Each has an automated test one minute inside the limit, exactly on it and one minute past it (`src/domain/rest/review.test.ts`).

- **The 48-hour average looks ahead.** It finds the first week in the next six months that would go over, while there is still time to say no to a shift.
- It stays quiet when the app has too little of the rota to know. It still shows the average after four weeks, and says which shifts it is based on.
- Until the app has four weeks of the rota, the average is not shown at all. A week or two would give a figure that looks alarming and means nothing.
- Weekly rest can be by week or by fortnight. Fortnights are counted from a fixed Monday, so they do not move with the dates on the screen.
- A check on a week belongs to the day that week ends, so it is never counted in two months.
- **Every check can be turned off,** from its own explanation or in Check settings. Nothing is called illegal.
- The personal weekly limit has a name the user types. The app does not ask why.

## Compared with GOV.UK

Read on 1 January 2027. The wording in `src/i18n/en-GB/hours.ts` matches these pages:

| Page | Last changed by GOV.UK |
|---|---|
| [Rest breaks at work](https://www.gov.uk/rest-breaks-work) | 13 March 2015 |
| [Maximum weekly working hours](https://www.gov.uk/maximum-weekly-working-hours) | 9 March 2015 |
| [Night working hours](https://www.gov.uk/night-working-hours) | 4 September 2015 |

Two things GOV.UK leaves out come from the law itself (note 10): 26 weeks for round-the-clock care, and weekly rest on top of daily rest.

GOV.UK lists jobs "where 24-hour staffing is required" as an exception to the 48-hour week. The regulations only lengthen the average for them ([reg. 21](https://www.legislation.gov.uk/uksi/1998/1833/regulation/21) does not remove reg. 4), so the app still shows the check. **An employment adviser should confirm this.**

Workers in Northern Ireland see nidirect and the Labour Relations Agency instead of GOV.UK and Acas.

## Speed

Times of day are now worked out with plain arithmetic, except on the two days a year when the clocks change. A test compares it with the date library. A year of checks went from about 150 to 50 thousandths of a second on a computer.
