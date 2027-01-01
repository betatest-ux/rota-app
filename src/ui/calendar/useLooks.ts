import { useMemo } from 'react';

import { t } from '@/i18n/en-GB';
import { useLive } from '@/services/calendar/CalendarProvider';
import type { Shift } from '@/services/calendar/days';
import { lookOf } from '@/ui/ShiftMark';

/** What is needed to draw any shift, read once for the whole screen. */
export function useLooks() {
  const jobs = useLive((store) => store.jobs());
  const types = useLive((store) => store.shiftTypes());
  return useMemo(() => {
    const jobOf = new Map(jobs.map((job) => [job.id, job]));
    const typeOf = new Map(types.map((type) => [type.id, type]));
    return {
      ...{ jobs, types },
      look: (shift: Pick<Shift, 'shiftTypeId' | 'jobId'>) =>
        lookOf(typeOf.get(shift.shiftTypeId ?? ''), jobOf.get(shift.jobId)),
      /** Only worth saying when there is more than one. */
      jobName: (jobId: string) => (jobs.length > 1 ? jobOf.get(jobId)?.name : undefined),
      jobColour: (jobId: string) => (jobs.length > 1 ? jobOf.get(jobId)?.colour : undefined),
    };
  }, [jobs, types]);
}
export type Looks = ReturnType<typeof useLooks>;

/** "waking night, 9pm to 7am, off sick" */
export function describe(shift: Shift, looks: Looks, clashes: boolean): string {
  const { dates, statuses, calendar } = t;
  return [
    looks.look(shift).name,
    looks.jobName(shift.jobId),
    dates.spokenShiftTimes(shift.segments),
    shift.status === 'planned' ? undefined : statuses[shift.status],
    clashes ? calendar.clash : undefined,
    shift.note ? calendar.hasNote : undefined,
  ]
    .filter((part) => part !== undefined)
    .join(', ');
}
