# Launch checklist

In order. **You** means the owner.

1. **You:** open Expo, Apple Developer and Google Play accounts. Use the same developer name as the SocialCareKit app.
2. **You:** check the name on the UK trade mark register. The app ID can never change after the first upload.
3. **You:** do `docs/phone-checks.md` on an Android phone and an iPhone.
4. **You:** send at least 3 payslips and 5 rota photos with names covered, and a real My Kit backup. Claude Code tests with them.
5. **You:** ask Acas or an employment adviser to read decision notes 10, 14 and 16.
6. **You:** open AdMob and send the question in PLAN.md section 10. Or launch without the ad.
7. **You:** approve the website changes in `docs/website`. The privacy policy must be live before either store will accept the app.
8. **Claude Code:** add the real ad units, and a link to the live privacy policy on the About page. Apple wants one inside the app.
9. **Claude Code:** remove the phone test page, set the version to 1.0.0, and check the GOV.UK rates again.
10. Build with `eas build --profile production`, then upload to TestFlight and Google Play closed testing.
11. **You:** recruit testers on days, waking nights and sleep-ins. A new personal Google account needs 12 people for 14 days in a row.
12. Fill in the forms with `forms.md` and the listing with `listing.md`.
13. Test a required update on a Play test track, including a staged release (PLAN.md section 4.1).
14. Release on Google Play to 10%, then 50%, then 100%. Apple shows an update to everyone at once.
15. Release 1.0.1 and check that both stores ask people to update.
