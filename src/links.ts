// Every outside link in the app lives here (PLAN.md section 2.3). CI checks that each one loads.
// Links carry no tracking codes and no user data.
export const links = {
  home: 'https://socialcarekit.com/',
  sleepInPay: 'https://socialcarekit.com/rights/sleep-in-pay-explained/',
  sleepInChecker: 'https://socialcarekit.com/tools/sleep-in-pay-checker/',
  restBreaks: 'https://socialcarekit.com/rights/rest-breaks-and-long-shifts/',
  secondJobs: 'https://socialcarekit.com/rights/secondary-employment-48-hour-week/',
  workingTimeChecker: 'https://socialcarekit.com/tools/working-time-checker/',
  payslipGuide: 'https://socialcarekit.com/rights/payslips-what-to-check/',
  payslipChecker: 'https://socialcarekit.com/tools/payslip-checker/',
  travelTime: 'https://socialcarekit.com/rights/home-care-travel-time-and-minimum-wage/',
  holidayCalculator: 'https://socialcarekit.com/tools/holiday-accrual-calculator/',
  sickPay: 'https://socialcarekit.com/rights/statutory-sick-pay-care-workers/',
  zeroHours: 'https://socialcarekit.com/rights/zero-hours-contracts-care-workers/',
  agencyRights: 'https://socialcarekit.com/rights/agency-workers-rights-in-care/',
  visaRights: 'https://socialcarekit.com/rights/health-and-care-worker-visa-rights/',
  grievance: 'https://socialcarekit.com/rights/raising-a-grievance/',
  myKit: 'https://socialcarekit.com/my-kit/',
  courses: 'https://socialcarekit.com/courses/',
  trainingRecord: 'https://socialcarekit.com/tools/my-training-record/',
  wellbeing: 'https://socialcarekit.com/topics/wellbeing/',
  offers: 'https://socialcarekit.com/offers/',
  reportError: 'https://socialcarekit.com/report-error/',
  contact: 'https://socialcarekit.com/contact/',
  reportAd: 'https://support.google.com/google-ads/answer/7660847',
  shareCalendar: {
    google: 'https://support.google.com/calendar/answer/37082',
    apple: 'https://support.apple.com/en-gb/guide/iphone/iph7613c4fb/ios',
    outlook:
      'https://support.microsoft.com/en-gb/outlook/share-your-calendar-in-outlook-on-the-web',
  },
} as const;

/** Official guidance, and who to ring. Northern Ireland has its own. */
export const official = {
  greatBritain: {
    rest: 'https://www.gov.uk/rest-breaks-work',
    weeklyHours: 'https://www.gov.uk/maximum-weekly-working-hours',
    nights: 'https://www.gov.uk/night-working-hours',
    young: 'https://www.gov.uk/rest-breaks-work/young-workers',
    minimumWage: 'https://www.gov.uk/national-minimum-wage',
    holiday: 'https://www.gov.uk/holiday-entitlement-rights',
    sickPay: 'https://www.gov.uk/statutory-sick-pay/eligibility',
    advice: 'https://www.acas.org.uk/contact',
  },
  northernIreland: {
    rest: 'https://www.nidirect.gov.uk/articles/rest-breaks',
    weeklyHours: 'https://www.nidirect.gov.uk/articles/working-time-limits-48-hour-week',
    nights: 'https://www.nidirect.gov.uk/articles/working-night',
    young: 'https://www.nidirect.gov.uk/articles/rest-breaks',
    minimumWage: 'https://www.nidirect.gov.uk/articles/national-minimum-wage-and-living-wage',
    holiday: 'https://www.nidirect.gov.uk/articles/holiday-entitlements',
    sickPay: 'https://www.nidirect.gov.uk/articles/statutory-sick-pay',
    advice: 'https://www.lra.org.uk/contact',
  },
} as const;
export type Official = keyof typeof official.greatBritain;
