import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { periodContaining } from '@/domain/time/periods';
import { t } from '@/i18n/en-GB';
import { useLive } from '@/services/calendar/CalendarProvider';
import { leaveYearOn, planLeave, readLeaveYear } from '@/services/leave/leave';
import { Body, Card, LinkRow } from '@/ui/Card';
import { Choices } from '@/ui/Field';
import { PeriodBar } from '@/ui/PeriodBar';
import { Screen } from '@/ui/Screen';
import { useToday } from '@/ui/useNow';

const amounts = [1, 2, 3, 4, 6, 8] as const;

export default function LeavePlannerScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const today = useToday();
  const job = useLive((store) => store.get('job', id), [id]);
  const [maxShifts, setMaxShifts] = useState<number>(4);
  const [date, setDate] = useState(today);
  const month = periodContaining({ every: 'month', startDay: 1 }, date);
  const year = job ? leaveYearOn(job, date < today ? today : date) : null;
  const left = useLive(
    (store) => (job && year ? readLeaveYear(store, { job, year, today }).balance : null),
    [job, year?.start, today],
  );
  // With no allowance set up there is nothing to keep within.
  const budgetMinutes = left ? Math.max(0, left.remaining) : Number.MAX_SAFE_INTEGER;
  const ideas = useLive(
    (store) => (job ? planLeave(store, { job, month, today, maxShifts, budgetMinutes }) : []),
    [job, month.start, today, maxShifts, budgetMinutes],
  );
  if (!job) {
    return (
      <Screen>
        <Body>{t.edit.gone}</Body>
      </Screen>
    );
  }
  return (
    <Screen>
      <Body>{t.leave.plannerHelp}</Body>
      <PeriodBar period={month} label={t.dates.month(month.start)} onDate={setDate} />
      <Choices
        label={t.leave.plannerShifts}
        help={left ? t.leave.leftNow(Math.max(0, left.remaining)) : undefined}
        value={maxShifts}
        onChange={setMaxShifts}
        options={amounts.map((value) => ({ value, label: t.leave.shiftChoice(value) }))}
      />
      <Card>
        {ideas.length === 0 ? <Body>{t.leave.plannerNone}</Body> : null}
        {ideas.map((idea) => (
          <LinkRow
            key={idea.start}
            icon="holiday"
            label={t.leave.ideaTitle(idea)}
            detail={t.leave.ideaDetail(idea)}
            onPress={() =>
              router.push({
                pathname: '/time-off/[id]',
                params: { id: 'new', job: id, kind: 'annual', start: idea.start, end: idea.end },
              })
            }
          />
        ))}
      </Card>
      <Body soft>{t.leave.plannerNote}</Body>
    </Screen>
  );
}
