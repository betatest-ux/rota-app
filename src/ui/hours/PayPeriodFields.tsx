import { type PeriodRule, periodContaining } from '@/domain/time/periods';
import { t } from '@/i18n/en-GB';
import { Body, Card, Notice } from '@/ui/Card';
import { Choices, Field } from '@/ui/Field';
import { DateField } from '@/ui/TimeField';
import { useToday } from '@/ui/useNow';

/** False while the day of the month is missing or cannot be right. */
export const isPeriod = (rule: PeriodRule | undefined) =>
  rule?.every !== 'month' || (rule.startDay >= 1 && rule.startDay <= 31);

const kinds = ['none', 'week', 'fortnight', 'four_weeks', 'month'] as const;

export function PayPeriodFields(props: {
  value: PeriodRule | undefined;
  onChange: (rule: PeriodRule | undefined) => void;
}) {
  const today = useToday();
  const { value, onChange } = props;
  const now = value && isPeriod(value) ? periodContaining(value, today) : null;
  return (
    <Card title={t.payPeriods.title}>
      <Choices
        label={t.payPeriods.every}
        value={value && value.every !== 'year' ? value.every : 'none'}
        options={kinds.map((kind) => ({ value: kind, label: t.payPeriods.options[kind] }))}
        onChange={(kind) => {
          if (kind === 'none') onChange(undefined);
          else if (kind === 'month') onChange({ every: kind, startDay: 1 });
          else onChange({ every: kind, from: value && 'from' in value ? value.from : today });
        }}
      />
      {value && 'from' in value ? (
        <>
          <DateField
            label={t.payPeriods.from}
            value={value.from}
            onChange={(from) => onChange({ ...value, from })}
          />
          <Body soft>{t.payPeriods.fromHelp}</Body>
        </>
      ) : null}
      {value?.every === 'month' ? (
        <Field
          label={t.payPeriods.startDay}
          help={t.payPeriods.startDayHelp}
          value={value.startDay === 0 ? '' : String(value.startDay)}
          keyboardType="number-pad"
          maxLength={2}
          onChangeText={(text) =>
            onChange({ every: 'month', startDay: Number(text.replace(/\D/g, '')) })
          }
        />
      ) : null}
      {now ? <Body>{t.payPeriods.now(now.start, now.end)}</Body> : null}
      {isPeriod(value) ? null : <Notice>{t.payPeriods.badDay}</Notice>}
    </Card>
  );
}
