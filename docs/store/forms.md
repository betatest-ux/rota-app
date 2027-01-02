# Answers for the store forms

Written 2 January 2027 from Google's and Apple's own pages, for version 1.0 **with** the optional ad. The forms change, so read each question before copying an answer. The owner signs these off: both stores hold the developer responsible.

**If you launch without the ad:** the ad row stays hidden until real ad units are added, and Google's ad library never starts. Then answer **no** to ads, and **no data collected** in both privacy forms.

## Google Play

| Form | Answer |
|---|---|
| Ads | **Yes, contains ads.** It applies even though the ad is optional |
| App access | Everything works without an account |
| Target age | 16 to 17, and 18 and over. Not made for children |
| Content rating | Utility or productivity. No to violence, sex, drugs, gambling and talking to other users |
| News, government, finance | No. The app estimates pay. It does not move, lend or invest money |
| Health | No health features. Sickness is only a list of dates off work, used for leave and hours |
| Advertising ID | **No.** The app removes that permission |
| Exact alarms | Calendar app that shows event notifications, and alarms. Say: "A shift calendar. Users choose alarms and reminders before shifts, which must go off on time or they miss work." |
| Privacy policy | The new page on socialcarekit.com. **It must be live first** |

### Data safety

Does the app collect or share data? **Yes**, only through Google's ad library, and only after the user taps **Watch ad**. It is encrypted on the way. There is no account to delete.

| Type | Collected | Shared | User can choose | Why |
|---|---|---|---|---|
| Approximate location (worked out from the internet address) | Yes | Yes | Yes | Advertising, analytics, fraud prevention |
| App interactions (such as watching the video) | Yes | Yes | Yes | Same |
| Crash logs and diagnostics | Yes | Yes | Yes | Same |
| Device or other IDs | Yes | Yes | Yes | Same. Not the advertising ID |

Rota, pay, leave, pictures, calendars and notes: **not collected**. They never leave the phone unless the user sends them.

## Apple

### Privacy labels

| Type | Use | Linked to the user | Tracking |
|---|---|---|---|
| Coarse location | Third-party advertising, analytics | See below | No |
| Device ID | Third-party advertising, analytics | See below | No |
| Advertising data | Third-party advertising, analytics | See below | No |
| Product interaction | Third-party advertising, analytics | See below | No |
| Crash data | Analytics, app functionality | See below | No |
| Performance data | Analytics, third-party advertising | See below | No |

- **Linked:** in Xcode, choose **Generate Privacy Report** for the finished build and copy what Google's library says about itself. Google's web page does not say, so this is not filled in from a guess.
- **Tracking:** the app never asks for Apple's tracking permission, so it cannot read the advertising ID, and it asks Google for non-personalised ads. If the privacy report says a type is used for tracking, **stop and ask before submitting**, because Apple would then expect the tracking question.

### Age rating

Advertising: **yes**. Everything else: **no**, including medical or wellness, messaging, user content, web access, location sharing and dating. This should give 4+.

### Encryption

`app.json` answers this already: only the phone's own standard encryption is used, for backups with a passphrase. Confirm it when asked.

### Notes for the reviewer

```
No account is needed. Setup takes under a minute: type any job name, tap Next twice, then choose to add shifts yourself.

More > Optional video ad plays one rewarded ad, only when the user taps Watch ad. It gives a badge on the About page and unlocks nothing. There is no other advertising and there are no purchases. A Report this ad link is on the same page.

Loud alarms use AlarmKit and are only set when the user picks "Loud alarm" for a reminder.

If a newer version is on the App Store, the app asks the user to update. It never blocks anyone who is offline or whose phone cannot run the newer version, and the next shift and a backup stay available.

Pay and working time figures are estimates with links to GOV.UK, Acas and nidirect.
```
