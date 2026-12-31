# 2. Updates are required

**Date:** 31 December 2026. **Decided by:** the owner.

- When an update is available, the user must install it to carry on using the app. PLAN.md section 4.1 has the design.
- This adds one network request to an app that otherwise makes none. It carries no rota or personal data.
- The app does not block when there is no signal, when the phone cannot install the new version, or on iOS in the first 24 hours after a release. These exceptions were added in planning so that nobody is locked out by an update they cannot install.
- Trade-off: a faulty release reaches people faster, so every release is tested in beta first.
