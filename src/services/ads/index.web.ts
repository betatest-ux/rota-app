/* Only for looking at screens in a browser while building them. Nothing here reaches a phone. */
import type { Ads } from './types';

export const ads: Ads = {
  available: true,
  watch: async () => ({ result: 'watched', canChangeConsent: true }),
  changeConsent: async () => undefined,
};
