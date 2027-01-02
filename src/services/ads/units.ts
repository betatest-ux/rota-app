/**
 * The owner's own ad units. Empty until the AdMob account is ready and Google has agreed to the
 * wording (PLAN.md section 10). A store build without them hides the ad screen completely.
 * When adding them, change the two app ids in app.json as well.
 */
export const ownUnits: Record<'android' | 'ios', string | null> = { android: null, ios: null };

/** Google's public test units. They always show a test ad and earn nothing. */
export const testUnits = {
  android: 'ca-app-pub-3940256099942544/5224354917',
  ios: 'ca-app-pub-3940256099942544/1712485313',
} as const;

/** Only a store build may ask for a real ad. Tapping real ads while testing can close the account. */
export function unitFor(
  platform: 'android' | 'ios',
  storeBuild: boolean,
  own: string | null = ownUnits[platform],
): string | null {
  return storeBuild ? own : testUnits[platform];
}
