# 4. Home screen widgets

**Date:** 31 December 2026. **Status:** settled. Tested on an Android emulator and an iPhone simulator, not on real phones.

**Decision:** use `expo-widgets` on both platforms. `react-native-android-widget` is not needed.

**What was tested.** On an Android 11 emulator, the Next shift widget drew in SocialCareKit colours, and changed when the app sent new text. It was shown in a small test screen, not on a real home screen. On an iPhone 17 simulator (iOS 26.5) a test adds the widget to the home screen and confirms it shows what the app sent. That test runs in CI.

**What to know before Phase 8** (done: see note 17)
- **Widget files must use relative imports.** They are bundled separately, and an import such as `@/i18n/en-GB` comes back empty and breaks the native build. Type checks and tests did not catch this. A lint rule and `npm run check:widgets` now do.
- **Android has no timeline.** On iPhone the app can hand over a list of future updates. On Android the widget changes only when the app updates it, so "next shift" would go stale if the app is not opened. Phase 8 must refresh it another way, for example when a reminder fires.
- **After a restore the widget shows old text** until the app is opened. Refresh every widget each time the app starts.
- Widgets that the user can configure are iPhone only in this version.
