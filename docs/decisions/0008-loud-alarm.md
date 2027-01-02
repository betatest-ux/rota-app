# 8. A loud alarm when the phone is on silent

**Date:** 31 December 2026. **Status:** works on an Android emulator. The iPhone code is written (note 17).

**Android:** `expo-notifications` is enough, with `delivery: 'alarmClock'`, a channel that uses the alarm sound setting, and `USE_EXACT_ALARM`.
- Tested on an Android 11 emulator with the ringer on silent and the screen off. The alarm fired within a second of the set time, and Android's log shows it played as an alarm sound.
- **Do Not Disturb is not settled.** Android's default setting lets alarms through, but the emulator turned Do Not Disturb off again before the alarm fired.
- Some makers, such as Xiaomi and Samsung, restrict background apps. Test on at least one of them.

**iPhone:** ordinary notification sounds do not play in silent mode. On an iPhone simulator the reminder appeared on time with the app in the background; a simulator cannot show whether it would be heard.
- Apple's AlarmKit does. Apple's WWDC25 session 230 says its alerts break through silent mode and the current Focus. It needs iOS 26, the `NSAlarmKitUsageDescription` text and the user's permission.
- The one Expo library found (`expo-alarm-kit` 0.1.11) would make the whole app require iOS 26. Phase 8 should write a small module that uses AlarmKit only where it exists, so older iPhones keep working.
- **No loud alarm has been seen to ring on an iPhone yet.** On 2 January 2027 a simulator accepted a test alarm, then showed nothing with the phone on its home screen. An Apple engineer says [alarms do not work properly in the simulator](https://developer.apple.com/forums/thread/806998) and to test on a real iPhone, so this must be checked before launch.
- On older iPhones, use a time-sensitive notification and say clearly that it stays quiet in silent mode.

**In the app:** always offer "Test my alarm", and never promise that an alarm will wake someone.
