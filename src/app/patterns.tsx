import { router } from 'expo-router';

import { t } from '@/i18n/en-GB';
import { useCalendar, useLive } from '@/services/calendar/CalendarProvider';
import type { PatternInUse } from '@/services/calendar/patterns';
import { Button } from '@/ui/Button';
import { Body, Card, LinkRow } from '@/ui/Card';
import { Screen } from '@/ui/Screen';

function stateOf({ current, next }: PatternInUse): string {
  if (!current && !next) return t.patterns.ended;
  const now = current ? t.patterns.repeats(current.cycle.length) : null;
  if (!next) return now!;
  const { starts, stops, changes } = t.patterns;
  const words = next.cycle.length === 0 ? stops : current ? changes : starts;
  return [now, words(next.effectiveFrom)].filter(Boolean).join(' · ');
}

export default function PatternsScreen() {
  const { patterns } = useCalendar();
  const list = useLive(() => patterns.list());
  const jobs = useLive((store) => store.jobs());
  return (
    <Screen>
      <Body soft>{t.patterns.help}</Body>
      <Card>
        {list.length === 0 ? <Body>{t.patterns.none}</Body> : null}
        {list.map((each) => (
          <LinkRow
            key={each.pattern.id}
            icon="week"
            label={each.pattern.name}
            detail={[
              jobs.length > 1 ? jobs.find(({ id }) => id === each.pattern.jobId)?.name : null,
              stateOf(each),
            ]
              .filter(Boolean)
              .join(' · ')}
            onPress={() =>
              router.push({ pathname: '/pattern/[id]', params: { id: each.pattern.id } })
            }
          />
        ))}
      </Card>
      <Button
        icon="add"
        label={t.patterns.add}
        onPress={() => router.push({ pathname: '/pattern/[id]', params: { id: 'new' } })}
      />
    </Screen>
  );
}
