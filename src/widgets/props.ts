// The widgets are bundled on their own, and any import that is not relative comes back empty.
import { widget } from '../i18n/en-GB/widget';

export type NextShiftProps = {
  label: string;
  /** "Tomorrow, 07:00 to 14:30", or what to do if there is nothing to show. */
  when: string;
  name: string;
  code: string;
  colour: string;
  ink: string;
};
export type WeekProps = {
  label: string;
  days: {
    day: string;
    number: string;
    today: boolean;
    code: string;
    colour: string;
    ink: string;
  }[];
};

const blank = { code: '', colour: '#0f5257', ink: '#ffffff' };
export const emptyNextShift: NextShiftProps = {
  ...blank,
  ...{ label: widget.next, name: widget.empty, when: widget.emptyHelp },
};
export const emptyWeek: WeekProps = {
  label: widget.week,
  days: ['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((day) => ({
    ...blank,
    ...{ day, number: '', today: false },
  })),
};
