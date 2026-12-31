import { t } from '@/i18n/en-GB';

export type NextShiftProps = { title: string; when: string };

export const emptyNextShift: NextShiftProps = { title: t.widget.title, when: t.widget.empty };
