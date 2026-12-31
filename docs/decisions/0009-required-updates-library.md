# 9. How required updates are checked

**Date:** 31 December 2026. **Status:** approach chosen. It cannot be tested end to end until the app is on a Play test track. Builds on decision 2.

**Android:** use `expo-in-app-updates` (0.14.0 when checked, for SDK 58). It supports Play's immediate full-screen update, resumes an interrupted one and reports when the user cancels. No native module of our own is needed. Google's page says immediate updates work from Android 5.0; this app needs Android 7.0 or later.

**iPhone:** use our own request to Apple's lookup, `https://itunes.apple.com/lookup?bundleId=...&country=gb`.
- The library's iPhone side does not return the oldest iOS version the update supports. Without that, a person with an older phone would be locked out, which decision 2 forbids.
- Tested on 31 December 2026 against other live apps. It returned the version, the oldest supported iOS and the release date.
- Apple lets the answer be cached for up to 24 hours, so a new version can be noticed late. That is acceptable: it delays the prompt and never blocks anyone wrongly.
- Apple's separate *search* service returned empty answers at times. Any empty, slow or odd answer must count as "no update known", and the app opens.

**Still open**
- Google's page does not say whether a staged rollout prompts only the phones it has reached. PLAN.md section 4.1 keeps this as **[VERIFY]**.
- The lookup returns nothing for this app until it is on the App Store. Test with simulated answers until then.
- The library is not installed yet. Phase 11 adds it.
