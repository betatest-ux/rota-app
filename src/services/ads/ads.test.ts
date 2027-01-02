import app from '../../../app.json';
import eas from '../../../eas.json';
import { ownUnits, testUnits, unitFor } from './units';
import { ads } from './index';

const steps: string[] = [];
let consent = { canRequestAds: true, privacyOptionsRequirementStatus: 'NOT_REQUIRED' };
let fails = false;
const listeners = new Map<string, () => void>();
const mockStep = (name: string, value?: unknown) => {
  steps.push(name);
  if (fails) throw new Error('no signal');
  return value;
};
const mockConsent = () => consent;
const mockListeners = listeners;
jest.mock('react-native-google-mobile-ads', () => ({
  __esModule: true,
  default: () => ({
    setRequestConfiguration: async (options: object) => mockStep(JSON.stringify(options)),
    initialize: async () => mockStep('start'),
  }),
  AdsConsent: {
    gatherConsent: async () => mockStep('consent', mockConsent()),
    requestInfoUpdate: async () => mockStep('look'),
    showPrivacyOptionsForm: async () => mockStep('form'),
  },
  AdsConsentPrivacyOptionsRequirementStatus: { REQUIRED: 'REQUIRED' },
  MaxAdContentRating: { G: 'G' },
  AgeRestrictedTreatment: { TEEN: 'teen', UNSPECIFIED: 'unspecified' },
  RewardedAd: {
    createForAdRequest: (unit: string, options: object) => {
      mockStep(`ask ${unit} ${JSON.stringify(options)}`);
      return {
        addAdEventListener: (event: string, listener: () => void) => {
          mockListeners.set(event, listener);
          return () => mockListeners.delete(event);
        },
        load: () => mockStep('load'),
        show: async () => mockStep('show'),
      };
    },
  },
  RewardedAdEventType: { LOADED: 'loaded', EARNED_REWARD: 'earned' },
  AdEventType: { CLOSED: 'closed', ERROR: 'error' },
}));

beforeEach(() => {
  steps.length = 0;
  listeners.clear();
  fails = false;
  consent = { canRequestAds: true, privacyOptionsRequirementStatus: 'NOT_REQUIRED' };
});
const settle = () => jest.advanceTimersByTimeAsync(0);
const watch = (wanted = () => true, under18 = false) => ads.watch({ under18, wanted });

beforeAll(() => jest.useFakeTimers());
afterAll(() => jest.useRealTimers());

test('asks for consent first, then for one family ad that is not personalised', async () => {
  const result = watch(undefined, true);
  await settle();
  listeners.get('loaded')!();
  listeners.get('earned')!();
  listeners.get('closed')!();
  expect(await result).toEqual({ result: 'watched', canChangeConsent: false });
  expect(steps).toEqual([
    'consent',
    JSON.stringify({
      maxAdContentRating: 'G',
      publisherPrivacyPersonalizationState: 'disabled',
      ageRestrictedTreatment: 'teen',
    }),
    'start',
    `ask ${testUnits.ios} {"requestNonPersonalizedAdsOnly":true}`,
    ...['load', 'show'],
  ]);
  expect(listeners.size).toBe(0);
});

test('no consent means no ad, and nothing else is asked for', async () => {
  consent = { canRequestAds: false, privacyOptionsRequirementStatus: 'REQUIRED' };
  expect(await watch()).toEqual({ result: 'none', canChangeConsent: true });
  expect(steps).toEqual(['consent']);
});

test('no signal, no ad and a slow ad all end quietly, with no second try', async () => {
  fails = true;
  expect((await watch()).result).toBe('none');
  fails = false;
  const empty = watch();
  await settle();
  listeners.get('error')!();
  expect((await empty).result).toBe('none');
  steps.length = 0;
  const slow = watch();
  await jest.advanceTimersByTimeAsync(20_000);
  expect((await slow).result).toBe('none');
  expect(steps.filter((step) => step === 'load')).toHaveLength(1);
});

test('closing the ad early, or leaving the screen, earns no badge and shows nothing', async () => {
  const early = watch();
  await settle();
  listeners.get('loaded')!();
  listeners.get('closed')!();
  expect((await early).result).toBe('left');
  steps.length = 0;
  let here = true;
  const gone = watch(() => here);
  await settle();
  here = false;
  listeners.get('loaded')!();
  expect((await gone).result).toBe('left');
  expect(steps).not.toContain('show');
  steps.length = 0;
  // Left while Google was still asking about consent.
  expect((await watch(() => false)).result).toBe('left');
  expect(steps).toEqual(['consent']);
});

test('Google’s form can be opened again', async () => {
  await ads.changeConsent();
  expect(steps).toEqual(['look', 'form']);
});

test('real ads are only ever asked for by a store build', () => {
  expect(unitFor('android', false, 'own')).toBe(testUnits.android);
  expect(unitFor('ios', true, 'own')).toBe('own');
  // Without the owner's units, a store build has no ad screen at all.
  expect(unitFor('ios', true, null)).toBeNull();
  expect(eas.build.production.env.EXPO_PUBLIC_STORE_BUILD).toBe('1');
  expect(JSON.stringify([eas.build.preview, eas.build.development])).not.toContain('STORE_BUILD');
});

test('the app ids belong to the same account as the ad units, and nothing is measured', () => {
  const entry = app.expo.plugins.find((each) => each[0] === 'react-native-google-mobile-ads');
  const options = entry![1] as Record<string, unknown>;
  const account = (id: unknown) => /ca-app-pub-\d+/.exec(String(id))![0];
  expect(account(options.androidAppId)).toBe(account(ownUnits.android ?? testUnits.android));
  expect(account(options.iosAppId)).toBe(account(ownUnits.ios ?? testUnits.ios));
  expect(options.delayAppMeasurementInit).toBe(true);
  expect(options).not.toHaveProperty('userTrackingUsageDescription');
  expect(app.expo.android.blockedPermissions).toContain('com.google.android.gms.permission.AD_ID');
});
