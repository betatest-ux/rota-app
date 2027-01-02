# 9. How required updates are checked

**Date:** 31 December 2026. **Status:** built on 2 January 2027. It cannot be tested end to end until the app is on a Play test track. Builds on decision 2.

**Android:** use `expo-in-app-updates` (0.14.0 when checked, for SDK 58). It supports Play's immediate full-screen update, resumes an interrupted one and reports when the user cancels. No native module of our own is needed. Google's page says immediate updates work from Android 5.0; this app needs Android 7.0 or later.

**iPhone:** use our own request to Apple's lookup, `https://itunes.apple.com/lookup?bundleId=...&country=gb`.
- The library's iPhone side does not return the oldest iOS version the update supports. Without that, a person with an older phone would be locked out, which decision 2 forbids.
- Tested on 31 December 2026 against other live apps. It returned the version, the oldest supported iOS and the release date.
- Apple lets the answer be cached for up to 24 hours, so a new version can be noticed late. That is acceptable: it delays the prompt and never blocks anyone wrongly.
- Apple's separate *search* service returned empty answers at times. Any empty, slow or odd answer must count as "no update known", and the app opens.

**Still open**
- Google's page does not say whether a staged rollout prompts only the phones it has reached. PLAN.md section 4.1 keeps this as **[VERIFY]**.
- The lookup returns nothing for this app until it is on the App Store. Test with simulated answers until then.
- Google Play only offers versions the phone can install, so the "phone too old" message is only needed on iPhone.

## How it was built (2 January 2027)

- `src/domain/updates` decides, `src/services/updates` asks the store, and `src/ui/UpdateGate.tsx` covers the app. Tests cover every case in PLAN.md section 4.1 except a download that is really interrupted.
- **Google Play can answer from memory with no signal.** Left alone, that would lock people out in a building with no reception. So the app first asks the phone whether it can reach the internet, and opens if the signal goes while the update screen is showing.
- If the update cannot start, the app opens and asks again another time.
- An update that was interrupted carries on by itself once. After that the user has to tap, or somebody who cancels would be sent straight back to Google Play.
- The screens underneath are hidden, not closed, so nothing being typed is lost if the app opens again.
- A safety copy of the rota is made when **Update now** is tapped, and again before the database changes.
- If the rota itself cannot be opened, the update screen still appears, because a newer version may be the cure.
