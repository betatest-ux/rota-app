import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet } from 'react-native';

import type { TimeOff } from '@/db/schema';
import type { Row } from '@/db/store';
import type { Period } from '@/domain/time/periods';
import { addDays } from '@/domain/time/periods';
import { t } from '@/i18n/en-GB';
import { links, official } from '@/links';
import { useLive } from '@/services/calendar/CalendarProvider';
import { leaveYearOn, readLeaveYear, readSickness } from '@/services/leave/leave';
import { Button } from '@/ui/Button';
import { Body, Card, LinkRow, Notice } from '@/ui/Card';
import { Choices } from '@/ui/Field';
import { Line } from '@/ui/Line';
import { PeriodBar } from '@/ui/PeriodBar';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { ShiftRow } from '@/ui/calendar/Entries';
import { useLooks } from '@/ui/calendar/useLooks';
import { useToday } from '@/ui/useNow';

type Job = Row<'job'>;
const setUp = (id: string) => router.push({ pathname: '/my-leave/[id]', params: { id } });
const openBooking = (id: string) => router.push({ pathname: '/time-off/[id]', params: { id } });
const book = (job: string, kind: TimeOff) =>
  router.push({ pathname: '/time-off/[id]', params: { id: 'new', job, kind } });
const site = (label: string, icon: 'care' | 'info', url: string) => (
  <LinkRow outside icon={icon} label={label} onPress={() => void Linking.openURL(url)} />
);

export default function LeaveScreen() {
  const today = useToday();
  const jobs = useLive((store) => store.jobs());
  const [wantedJob, setJob] = useState('');
  const [date, setDate] = useState(today);
  const job = jobs.find(({ id }) => id === wantedJob) ?? jobs[0];
  const year = job ? leaveYearOn(job, date) : null;
  const place = job?.nation === 'northern_ireland' ? 'northernIreland' : 'greatBritain';

  return (
    <Screen top>
      <Text kind="title" style={styles.title}>
        {t.leave.tab}
      </Text>
      {jobs.length > 1 ? (
        <Choices
          label={t.leave.job}
          value={job?.id ?? null}
          onChange={setJob}
          options={jobs.map(({ id, name }) => ({ value: id, label: name }))}
        />
      ) : null}
      {job && year ? (
        <>
          <PeriodBar period={year} label={t.dates.years(year.start, year.end)} onDate={setDate} />
          <Year key={`${job.id} ${year.start}`} job={job} year={year} today={today} />
        </>
      ) : null}
      {job && !year ? (
        <Card title={t.leave.start}>
          <Body>{t.leave.startHelp}</Body>
          <Button label={t.leave.setUp} onPress={() => setUp(job.id)} />
        </Card>
      ) : null}
      {job ? <Sickness job={job} today={today} place={place} /> : null}
      <Card>
        {job && year ? (
          <LinkRow icon="settings" label={t.leave.settings} onPress={() => setUp(job.id)} />
        ) : null}
        {site(t.leave.calculator, 'care', links.holidayCalculator)}
        {site(t.leave.official, 'info', official[place].holiday)}
      </Card>
    </Screen>
  );
}

function Year({ job, year, today }: { job: Job; year: Period; today: string }) {
  const looks = useLooks();
  const found = useLive(
    (store) => readLeaveYear(store, { job, year, today }),
    [job, year.start, year.end, today],
  );
  const { entitlement, carriedOverMinutes, balance, taken, booked, bookings, single } = found;
  const amount = (minutes: number) => t.dates.length(minutes);
  return (
    <>
      <Card title={t.leave.left}>
        {balance ? (
          <>
            <Text kind="time">{amount(Math.max(0, balance.remaining))}</Text>
            {balance.remaining < 0 ? <Notice>{t.leave.over(-balance.remaining)}</Notice> : null}
          </>
        ) : null}
        {entitlement.from === 'unknown' ? null : (
          <Line
            label={entitlement.from === 'hours' ? t.leave.builtUp : t.leave.entitlement}
            amount={amount(entitlement.minutes)}
          />
        )}
        {carriedOverMinutes > 0 ? (
          <Line label={t.leave.carriedOver} amount={amount(carriedOverMinutes)} />
        ) : null}
        <Line label={t.leave.taken} amount={amount(taken)} />
        <Line label={t.leave.booked} amount={amount(booked)} />
        {balance ? (
          <Text kind="small" soft>
            {t.leave.source(entitlement, job.nation)}
          </Text>
        ) : (
          <>
            <Body>{t.leave.source(entitlement, job.nation)}</Body>
            <Button label={t.leave.enter} onPress={() => setUp(job.id)} />
          </>
        )}
        <Text kind="small" soft>
          {t.leave.hoursNotDays}
        </Text>
      </Card>

      <Card title={t.leave.bookings}>
        {bookings.length + single.length === 0 ? <Body>{t.leave.noBookings}</Body> : null}
        {bookings.map((booking) => (
          <LinkRow
            key={booking.id}
            icon={booking.stillOn > 0 ? 'warning' : 'holiday'}
            label={t.leave.range(booking.startDate, booking.endDate)}
            detail={[
              t.leave.bookingDetail(booking.kind, booking.minutes),
              ...(booking.stillOn > 0 ? [t.leave.stillOn(booking.stillOn)] : []),
            ].join('. ')}
            onPress={() => openBooking(booking.id)}
          />
        ))}
        {single.map((shift) => (
          <ShiftRow key={shift.id} withDate shift={shift} looks={looks} />
        ))}
        <Button icon="add" label={t.leave.book} onPress={() => book(job.id, 'annual')} />
        <LinkRow
          icon="search"
          label={t.leave.planner}
          detail={t.leave.plannerDetail}
          onPress={() => router.push({ pathname: '/leave-planner/[id]', params: { id: job.id } })}
        />
      </Card>
    </>
  );
}

function Sickness(props: { job: Job; today: string; place: keyof typeof official }) {
  const { job, today, place } = props;
  const spells = useLive(
    (store) => readSickness(store, job, { start: addDays(today, -364), end: today }),
    [job, today],
  );
  const shifts = spells.reduce((total, spell) => total + spell.shifts, 0);
  return (
    <Card title={t.leave.sickness}>
      <Body>{t.leave.sickSummary(spells.length, shifts)}</Body>
      {spells.map((spell) => (
        <LinkRow
          key={spell.start}
          icon="sick"
          label={t.leave.range(spell.start, spell.end)}
          detail={t.leave.sickDetail(spell)}
          onPress={() =>
            spell.bookingId
              ? openBooking(spell.bookingId)
              : router.push({
                  pathname: '/time-off/[id]',
                  params: {
                    ...{ id: 'new', job: job.id, kind: 'sick' },
                    ...{ start: spell.start, end: spell.end },
                  },
                })
          }
        />
      ))}
      <Button
        kind="secondary"
        icon="add"
        label={t.leave.addSick}
        onPress={() => book(job.id, 'sick')}
      />
      <Text kind="small" soft>
        {t.leave.sickPrivate}
      </Text>
      {site(t.leave.sickGuide, 'care', links.sickPay)}
      {site(t.leave.sickOfficial, 'info', official[place].sickPay)}
    </Card>
  );
}

const styles = StyleSheet.create({ title: { paddingHorizontal: 4 } });
