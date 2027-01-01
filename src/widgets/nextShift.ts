// The widget is bundled on its own, and any import that is not relative comes back empty.
import { widget } from '../i18n/en-GB/widget';

export type NextShiftProps = { title: string; when: string };

export const emptyNextShift: NextShiftProps = { title: widget.title, when: widget.empty };
