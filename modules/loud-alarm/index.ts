import { requireOptionalNativeModule } from 'expo';

/**
 * Apple's AlarmKit, which rings on silent and through a Focus. It needs iOS 26, so this is null
 * on Android, and `isAvailable` is false on older iPhones (docs/decisions/0008).
 */
type LoudAlarmModule = {
  isAvailable: boolean;
  /** Asks the first time. After that it says what was chosen. */
  requestAsync(): Promise<boolean>;
  /** Alarms of ours that have not rung yet. */
  listAsync(): Promise<string[]>;
  /** `id` is a UUID, `at` is milliseconds since 1970, and `sound` is a file in the app. */
  scheduleAsync(id: string, at: number, title: string, stop: string, sound: string): Promise<void>;
  cancelAsync(id: string): Promise<void>;
};

export default requireOptionalNativeModule<LoudAlarmModule>('LoudAlarm');
