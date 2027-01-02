import { Platform } from 'react-native';

import type { Ads, AdResult } from './types';
import { unitFor } from './units';

/** Long enough for a poor signal, and short enough not to keep anyone waiting. */
const LOADING = 20_000;

const unit = unitFor(
  Platform.OS === 'ios' ? 'ios' : 'android',
  process.env.EXPO_PUBLIC_STORE_BUILD === '1',
);

/**
 * The ads library is loaded here and nowhere else, and only after a tap. Until then it has done
 * nothing and sent nothing.
 */
type Library = typeof import('react-native-google-mobile-ads');
// eslint-disable-next-line @typescript-eslint/no-require-imports -- an import would run at once
const library = () => require('react-native-google-mobile-ads') as Library;

let started = false;
async function start({ default: mobileAds, ...lib }: Library, under18: boolean): Promise<void> {
  // Before starting, because Google may fetch an ad as soon as it starts.
  await mobileAds().setRequestConfiguration({
    maxAdContentRating: lib.MaxAdContentRating.G,
    publisherPrivacyPersonalizationState: 'disabled',
    ageRestrictedTreatment: under18
      ? lib.AgeRestrictedTreatment.TEEN
      : lib.AgeRestrictedTreatment.UNSPECIFIED,
  });
  if (!started) await mobileAds().initialize();
  started = true;
}

function play(lib: Library, adUnit: string, wanted: () => boolean): Promise<AdResult> {
  const ad = lib.RewardedAd.createForAdRequest(adUnit, { requestNonPersonalizedAdsOnly: true });
  return new Promise((resolve) => {
    let earned = false;
    const stops: (() => void)[] = [];
    const finish = (result: AdResult) => {
      clearTimeout(timer);
      stops.forEach((stop) => stop());
      resolve(result);
    };
    const timer = setTimeout(() => finish('none'), LOADING);
    stops.push(
      ad.addAdEventListener(lib.RewardedAdEventType.LOADED, () => {
        clearTimeout(timer);
        // Somebody who has left the screen has changed their mind.
        if (wanted()) ad.show().catch(() => finish('none'));
        else finish('left');
      }),
      ad.addAdEventListener(lib.RewardedAdEventType.EARNED_REWARD, () => {
        earned = true;
      }),
      ad.addAdEventListener(lib.AdEventType.CLOSED, () => finish(earned ? 'watched' : 'left')),
      ad.addAdEventListener(lib.AdEventType.ERROR, () => finish('none')),
    );
    ad.load();
  });
}

export const ads: Ads = {
  available: unit !== null,
  async watch({ under18, wanted }) {
    if (unit === null) return { result: 'none', canChangeConsent: false };
    let canChangeConsent = false;
    try {
      const lib = library();
      const consent = await lib.AdsConsent.gatherConsent();
      canChangeConsent =
        consent.privacyOptionsRequirementStatus ===
        lib.AdsConsentPrivacyOptionsRequirementStatus.REQUIRED;
      if (!consent.canRequestAds) return { result: 'none', canChangeConsent };
      if (!wanted()) return { result: 'left', canChangeConsent };
      await start(lib, under18);
      return { result: await play(lib, unit, wanted), canChangeConsent };
    } catch {
      // No signal, nothing to show, or a fault in the library. None of them matter to the rota.
      return { result: 'none', canChangeConsent };
    }
  },
  async changeConsent() {
    const { AdsConsent } = library();
    // Google's form needs fresh details, which are not kept after the app closes.
    await AdsConsent.requestInfoUpdate();
    await AdsConsent.showPrivacyOptionsForm();
  },
};
