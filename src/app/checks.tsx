import { useState } from 'react';

import { type CheckSettings, checkIds } from '@/domain/rest/review';
import { t } from '@/i18n/en-GB';
import { workingTimeOn } from '@/rules';
import { useCalendar, useLive } from '@/services/calendar/CalendarProvider';
import { checkNation, readCheckSettings } from '@/services/hours/hours';
import { Button } from '@/ui/Button';
import { Body, Card, Notice } from '@/ui/Card';
import { Choices, Field, SwitchRow } from '@/ui/Field';
import { Screen } from '@/ui/Screen';
import { useToday } from '@/ui/useNow';

const young = new Set(['young_day', 'young_week', 'young_night']);
const adultOnly = new Set(['average_week', 'night_average', 'long_night']);

export default function CheckSettingsScreen() {
  const { store } = useCalendar();
  const settings = useLive(readCheckSettings);
  const rules = workingTimeOn(useLive(checkNation), useToday());
  const adult = rules.known ? rules.rule.adult : null;
  const mostWeeks = adult?.maxAgreedAveragingWeeks ?? 0;
  const save = (part: Partial<CheckSettings>) =>
    store.change('settings', () => store.saveSetting('checks', { ...settings, ...part }));

  const [weeks, setWeeks] = useState(String(settings.agreedWeeks ?? ''));
  const [label, setLabel] = useState(settings.weeklyLimit?.label ?? '');
  const [limit, setLimit] = useState(
    settings.weeklyLimit ? String(Number((settings.weeklyLimit.minutes / 60).toFixed(2))) : '',
  );
  const weeksOk = weeks === '' || (Number(weeks) >= 1 && Number(weeks) <= mostWeeks);
  const limitHours = Number(limit.replace(',', '.'));
  const limitOk = limit === '' || (limitHours >= 1 && limitHours <= 168);

  return (
    <Screen>
      <Card title={t.hours.about}>
        <SwitchRow
          label={t.hours.under18}
          help={t.hours.under18Help}
          value={settings.under18}
          onChange={(under18) => save({ under18 })}
        />
        {settings.under18 ? null : (
          <>
            <SwitchRow
              label={t.hours.roundTheClock}
              help={
                adult
                  ? t.hours.roundTheClockHelp(
                      adult.averagingWeeksRoundTheClockCare,
                      adult.averagingWeeks,
                    )
                  : undefined
              }
              value={settings.roundTheClockCare}
              onChange={(roundTheClockCare) => save({ roundTheClockCare })}
            />
            <SwitchRow
              label={t.hours.optOut}
              value={settings.optedOut}
              onChange={(optedOut) => save({ optedOut })}
            />
            <SwitchRow
              label={t.hours.strain}
              help={t.hours.strainHelp}
              value={settings.specialStrain}
              onChange={(specialStrain) => save({ specialStrain })}
            />
            <Choices
              label={t.hours.restBasis}
              value={settings.restBasis}
              onChange={(restBasis) => save({ restBasis })}
              options={(['week', 'fortnight'] as const).map((value) => ({
                ...{ value, label: t.hours.restBasisOptions[value] },
              }))}
            />
            <Field
              label={t.hours.agreed}
              help={t.hours.agreedHelp}
              value={weeks}
              keyboardType="number-pad"
              maxLength={2}
              onChangeText={(text) => setWeeks(text.replace(/\D/g, ''))}
              onEndEditing={() => {
                if (weeksOk) save({ agreedWeeks: weeks === '' ? null : Number(weeks) });
              }}
            />
            {weeksOk ? null : <Notice>{t.hours.badWeeks(mostWeeks)}</Notice>}
          </>
        )}
      </Card>

      <Card title={t.hours.limit}>
        <Body soft>{t.hours.limitHelp}</Body>
        <Field
          label={t.hours.limitHours}
          value={limit}
          keyboardType="decimal-pad"
          maxLength={6}
          onChangeText={setLimit}
        />
        <Field
          label={t.hours.limitName}
          help={t.hours.limitNameExample}
          value={label}
          maxLength={60}
          onChangeText={setLabel}
        />
        {limitOk ? null : <Notice>{t.hours.badLimit}</Notice>}
        <Button
          kind="secondary"
          label={t.edit.save}
          disabled={!limitOk}
          accessibilityLabel={`${t.edit.save}: ${t.hours.limit}`}
          onPress={() =>
            save({
              weeklyLimit:
                limit === ''
                  ? null
                  : {
                      label: label.trim() || t.hours.limitDefault,
                      minutes: Math.round(limitHours * 60),
                    },
            })
          }
        />
      </Card>

      <Card title={t.hours.which}>
        {checkIds
          .filter((check) => !(settings.under18 ? adultOnly : young).has(check))
          .map((check) => (
            <SwitchRow
              key={check}
              label={t.checkWords[check].name}
              value={!settings.off.includes(check)}
              onChange={(on) =>
                save({
                  off: on
                    ? settings.off.filter((each) => each !== check)
                    : [...settings.off, check],
                })
              }
            />
          ))}
        <Body soft>{t.hours.howItDiffers}</Body>
      </Card>
    </Screen>
  );
}
