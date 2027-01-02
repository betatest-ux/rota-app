import { dayAndYear } from './dates';

/* Google bans wording that steers people towards watching, such as asking for support. Say what
   happens and nothing more (PLAN.md section 10). */
export const optionalAd = {
  title: 'Optional video ad',
  offer:
    'Watch one video ad and get a thank-you badge on your About page. It doesn’t unlock any features.',
  data: 'The ad comes from Google and uses the internet. Google gets details such as your phone’s internet address and model. Nothing from your rota is sent. Google may first ask what you agree to.',
  watch: 'Watch ad',
  no: 'No thanks',
  loading: 'Getting the ad…',
  results: {
    watched: 'Thank you. The badge is on your About page.',
    left: 'The ad was not finished, so there is no badge.',
    none: 'No ad available right now.',
  },
  report: 'Report this ad',
  consent: 'Change what you agreed with Google',
  badge: 'Thank you',
  badgeText: (date: string) => `You watched a video ad on ${dayAndYear(date)}.`,
} as const;
