import { requireOptionalNativeModule } from 'expo';

/**
 * Changes Android's home screen widgets at set times, without the app being opened. iPhones can do
 * this by themselves, so there this is null (docs/decisions/0017).
 */
type WidgetClockModule = {
  /** `entries` is JSON: a list of `{ at, props }`, soonest first, `at` in milliseconds since 1970. */
  setTimeline(widget: string, entries: string): void;
  /** Whether this phone's home screen lets an app offer to add a widget. */
  canAdd(): boolean;
  /** Asks the phone to offer the widget. The user says yes or no there. */
  add(widget: string): boolean;
};

export default requireOptionalNativeModule<WidgetClockModule>('WidgetClock');
