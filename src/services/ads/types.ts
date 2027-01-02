/** `left` is closed early, or no longer wanted. `none` is no ad, no signal or a fault. */
export type AdResult = 'watched' | 'left' | 'none';

export type Ads = {
  /** False in a store build with no ad units, which hides the screen. */
  available: boolean;
  /** Plays one ad. Never tries again by itself. `wanted` is false once the screen has closed. */
  watch(options: {
    under18: boolean;
    wanted: () => boolean;
  }): Promise<{ result: AdResult; canChangeConsent: boolean }>;
  /** Shows Google's form again. */
  changeConsent(): Promise<void>;
};
