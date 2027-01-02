# 19. The optional ad

**Date:** 2 January 2027. **Status:** built with Google's test ads. Hidden in store builds until the owner has an AdMob account and Google has agreed to the wording.

**What it does.** One row in **More** opens a screen with two equal buttons, **Watch ad** and **No thanks**. Finishing the ad puts a thank-you note on the About page. Nothing else changes.

**Checked against Google's rules** ([rewarded ads policy](https://support.google.com/admob/answer/7313578), read 2 January 2027). People must be told what they do and what they get, and must choose it. "Watch this ad to support our business" is Google's own example of banned wording, so the screen only describes the ad and the badge.

**Nothing runs before the tap**
- The ads library is loaded by the **Watch ad** button, not when the app opens.
- Google's measuring at start-up is turned off.
- The app gives up permission to read the phone's advertising id, and the permissions for interest-based ads.
- A test goes through the app and fails if any screen uses the internet. On the Android emulator, the system's own count of the app's traffic must be zero until the ad.
- On 2 January 2027 that count found 2.9 MB at the first start. A library that comes with React Native asks Google Play services for a newer emoji font, and Android counts the download against the app. `plugins/with-no-font-download.js` turns it off, and the count is now zero. On older phones, the newest emoji may show as empty boxes.

**When it runs**
- Google's consent form comes first. If it has been shown, the ad screen keeps a way back to it, as Google requires.
- Ads are limited to those suitable for everyone, and are never personalised. If the user has said they are under 18, Google is told to treat them as a teenager.
- One tap asks for one ad. If none comes in 20 seconds, the screen says so and stops.

**To turn it on for the stores**
1. Open an AdMob account and add the Android and iPhone apps.
2. Ask AdMob support to confirm the wording and the badge. Keep the reply.
3. In AdMob, under Privacy and messaging, publish the European message (it covers the UK).
4. Put the two rewarded ad units in `src/services/ads/units.ts` and the two app ids in `app.json`. A test fails if they do not match.

**If Google says no:** delete `src/services/ads`, `src/app/optional-ad.tsx` and the `react-native-google-mobile-ads` package. Nothing else depends on them.

**Not tested:** a real ad, the consent form in the UK, and a real phone.
