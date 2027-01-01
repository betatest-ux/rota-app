import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import type { NewRow, Row } from '@/db/store';
import { type CheckId, type Finding, findingKey } from '@/domain/rest/review';
import { addDays, mondayOf } from '@/domain/time/periods';
import { t } from '@/i18n/en-GB';
import { type Official, links, official } from '@/links';
import { workingTimeOn } from '@/rules';
import { useCalendar, useLive } from '@/services/calendar/CalendarProvider';
import { checkNation, checkShifts, readCheckSettings } from '@/services/hours/hours';
import { Button } from '@/ui/Button';
import { Body, Card, LinkRow } from '@/ui/Card';
import { Sheet } from '@/ui/Sheet';
import { Text } from '@/ui/Text';
import { space } from '@/ui/theme';

/** Where each check is explained: the official page, and ours. */
const guides: Record<CheckId, { official: Official; guide: string }> = {
  daily_rest: { official: 'rest', guide: links.restBreaks },
  long_day: { official: 'rest', guide: links.restBreaks },
  weekly_rest: { official: 'rest', guide: links.restBreaks },
  break: { official: 'rest', guide: links.restBreaks },
  break_not_entered: { official: 'rest', guide: links.restBreaks },
  average_week: { official: 'weeklyHours', guide: links.secondJobs },
  night_average: { official: 'nights', guide: links.restBreaks },
  long_night: { official: 'nights', guide: links.restBreaks },
  sleep_in_awake: { official: 'nights', guide: links.sleepInPay },
  weekly_limit: { official: 'weeklyHours', guide: links.visaRights },
  young_day: { official: 'young', guide: links.restBreaks },
  young_week: { official: 'young', guide: links.restBreaks },
  young_night: { official: 'young', guide: links.restBreaks },
};

/** "Why am I seeing this?": the rule, the numbers, and where to read more or get advice. */
function CheckSheet({ finding, onClose }: { finding: Finding; onClose: () => void }) {
  const { store } = useCalendar();
  const settings = useLive(readCheckSettings);
  const nation = useLive(checkNation);
  const { check } = finding;
  const words = t.checkWords[check];
  const rules = workingTimeOn(nation, finding.date);
  const place = nation === 'northern_ireland' ? 'northernIreland' : 'greatBritain';
  const open = (url: string) => void Linking.openURL(url);
  return (
    <Sheet title={words.name} onClose={onClose}>
      <Body>{words.found(finding, settings.weeklyLimit?.label ?? '')}</Body>
      <Card title={t.hours.why}>
        {rules.known
          ? words.rule(rules.rule, settings).map((text) => <Body key={text}>{text}</Body>)
          : null}
      </Card>
      <Card title={t.hours.whatNow}>
        <Body>{t.nextSteps[check]}</Body>
        {check === 'break_not_entered' ? (
          <LinkRow
            icon="paint"
            label={t.edit.shiftTypes}
            onPress={() => {
              onClose();
              router.push('/shift-types');
            }}
          />
        ) : null}
        <LinkRow
          outside
          icon="info"
          label={t.hours.govUk}
          onPress={() => open(official[place][guides[check].official])}
        />
        <LinkRow
          outside
          icon="care"
          label={t.hours.guide}
          onPress={() => open(guides[check].guide)}
        />
        <LinkRow
          outside
          icon="phone"
          label={t.hours.advice[place]}
          onPress={() => open(official[place].advice)}
        />
        <Text kind="small" soft>
          {t.more.advice}
        </Text>
      </Card>
      <Button
        kind="quiet"
        label={t.hours.turnOff}
        onPress={() => {
          onClose();
          store.change('settings', () =>
            store.saveSetting('checks', { ...settings, off: [...settings.off, check] }),
          );
        }}
      />
    </Sheet>
  );
}

/** These are about a week or longer, and say so themselves. */
const ownDate = new Set<CheckId>([
  ...(['average_week', 'night_average', 'weekly_rest'] as const),
  ...(['weekly_limit', 'young_week'] as const),
]);
const SHOWN = 3;
/** One heading for each kind of check, and the newest few of each. */
export function CheckList({ findings }: { findings: Finding[] }) {
  const [open, setOpen] = useState<Finding | null>(null);
  const [all, setAll] = useState<CheckId[]>([]);
  const label = useLive((store) => readCheckSettings(store).weeklyLimit?.label ?? '');
  const unknown = findings.filter(({ check }) => check === 'break_not_entered');
  const kinds = [...new Set(findings.map(({ check }) => check))].filter(
    (check) => check !== 'break_not_entered',
  );
  // The same answer fixes all of these, so they are one line.
  const missing: Finding | undefined = unknown[0] && {
    ...unknown[0],
    dutyIds: unknown.flatMap(({ dutyIds }) => dutyIds),
  };
  return (
    <>
      {kinds.map((check) => {
        const own = findings.filter((finding) => finding.check === check);
        const shown = all.includes(check) ? own : own.slice(0, SHOWN);
        return (
          <View key={check} style={{ gap: space.xs }}>
            {shown.map((finding) => (
              <LinkRow
                key={findingKey(finding)}
                icon="warning"
                label={t.checkWords[check].name}
                detail={
                  (ownDate.has(check) ? '' : `${t.dates.shortDay(finding.date)}: `) +
                  t.checkWords[check].found(finding, label)
                }
                onPress={() => setOpen(finding)}
              />
            ))}
            {own.length > shown.length ? (
              <Button
                kind="quiet"
                label={t.hours.showAll(own.length)}
                accessibilityLabel={`${t.hours.showAll(own.length)}: ${t.checkWords[check].name}`}
                onPress={() => setAll([...all, check])}
              />
            ) : null}
          </View>
        );
      })}
      {missing ? (
        <LinkRow
          icon="info"
          label={t.checkWords.break_not_entered.name}
          detail={t.checkWords.break_not_entered.found(missing, label)}
          onPress={() => setOpen(missing)}
        />
      ) : null}
      {open ? <CheckSheet finding={open} onClose={() => setOpen(null)} /> : null}
    </>
  );
}

/** What a shift would mean for rest and hours, before it is saved. */
export function ShiftChecks({ row }: { row: NewRow<'shift'> }) {
  const findings = useLive(
    (store) => {
      const sunday = addDays(mondayOf(row.date), 6);
      // A short rest is found on the shift after it, which can be in the week after.
      const near = { start: row.date, end: addDays(sunday, 3) };
      return checkShifts(store, near, row as Row<'shift'>).filter(({ check, date, dutyIds }) =>
        dutyIds.length > 0
          ? dutyIds.includes(row.id) && check !== 'break_not_entered'
          : date === sunday || date === row.date,
      );
    },
    [row],
  );
  if (findings.length === 0) return null;
  return (
    <Card title={t.hours.checks}>
      <CheckList findings={findings} />
    </Card>
  );
}
