# 10. The UK rules, and how the engine applies them

**Date:** 31 December 2026. **Status:** built and tested. An employment adviser has not reviewed it.

Every rule below was read on 31 December 2026 from legislation.gov.uk, GOV.UK or HMRC's manual. "Reg." means a regulation of the [Working Time Regulations 1998](https://www.legislation.gov.uk/uksi/1998/1833/contents) or the [National Minimum Wage Regulations 2015](https://www.legislation.gov.uk/uksi/2015/621/contents).

## What changed from the plan

| Rule | The plan said | The law says |
|---|---|---|
| 48-hour average | 17 weeks | **26 weeks** for residential and other round-the-clock care ([reg. 4(5)](https://www.legislation.gov.uk/uksi/1998/1833/regulation/4) with [21(c)](https://www.legislation.gov.uk/uksi/1998/1833/regulation/21)). 17 for others, such as most home care |
| Weekly rest | 24 hours | 24 hours, normally on top of the daily rest, so 35 ([reg. 11(7)](https://www.legislation.gov.uk/uksi/1998/1833/regulation/11)). The engine reports both |
| 12.07% holiday in Northern Ireland | To check | [Its regulations](https://www.legislation.gov.uk/nisr/2016/49/contents) have no such rate, so the app does not calculate one |
| Flat sleep-in payment | To check | Does not count towards the minimum wage: [reg. 10(k)](https://www.legislation.gov.uk/uksi/2015/621/regulation/10) and HMRC's [NMWM09090](https://www.gov.uk/hmrc-internal-manuals/national-minimum-wage-manual/nmwm09090) |
| Pay for rest breaks | Not mentioned | Does not count, and nor do the minutes ([reg. 10(h)](https://www.legislation.gov.uk/uksi/2015/621/regulation/10), [35(3)](https://www.legislation.gov.uk/uksi/2015/621/regulation/35)) |

Confirmed as planned: extra rates do not count towards the minimum wage ([NMWM09270](https://www.gov.uk/hmrc-internal-manuals/national-minimum-wage-manual/nmwm09270)); only time awake to work counts in a sleep-in, if there is somewhere suitable to sleep ([GOV.UK](https://www.gov.uk/guidance/calculating-the-minimum-wage/working-hours-for-which-the-minimum-wage-must-be-paid)); the rate is the one on the first day of the pay period (reg. 4B); 12.07% rounds to the nearest hour ([reg. 15B](https://www.legislation.gov.uk/uksi/1998/1833/regulation/15B)); and Northern Ireland's working time limits match Great Britain's.

## Choices the law or the plan leaves open

- **No guessing.** Minimum wage data covers April 2024 to March 2028, and bank holidays 2021 to 2029. Outside those dates the engine says it does not know. Working time rules start on 1 January 2024, the earliest date checked; earlier shifts are refused, so screens must leave them out.
- **The hour that happens twice in October.** The engine takes the first one unless told. `clockChange` tells a screen when to ask which one the user means.
- **The hour skipped in March.** The time moves on an hour, as phones do. If that makes a shift end before it starts, the engine refuses it, and the screen must ask the user to correct the time.
- **Breaks and time awake have a length but no time of day,** so they are shared evenly across the shift. This matters only when part of a shift earns an extra rate.
- **A shift belongs to the pay period, and to the 48-hour average, by the date it starts.**
- **Extra rates change at midnight,** so a Friday night earns a Saturday rate from 00:00. A setting makes the whole shift follow its start instead, because some employers do that.
- **A split shift is one working day.** The gap inside it is not a missed daily rest, but the whole day can still be too long.
- **Weekly rest is measured from Monday to Sunday,** as the regulations say. Time off that crosses Sunday midnight is split between the two weeks, so a screen should show the whole gap beside the result.
- **A flat payment that also covers time awake.** The minimum wage check leaves the payment out, so it will show a shortfall for that time. The screen must say the payment was left out and that the result is uncertain.
- **A sleep-in alone does not ask for a 20-minute break.** Only time awake counts for that check.
- **Mostly awake.** The app suggests a sleep-in may really be a waking night when more than half of it was spent working. That line is ours: the law sets no number.
- **Deleted pattern shifts** must be kept as cancelled rows, or the next change would bring them back.

## Not covered

Salaried hours, piece work, minimum wage deductions, accommodation charges, holiday built up during sick or family leave for irregular hours, and the exceptions that let under 18s work nights. Results for under 18s must say that exceptions exist.
