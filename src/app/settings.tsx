import type { AppearanceSetting } from '@/app/_layout';
import { t } from '@/i18n/en-GB';
import { useCalendar, useLive } from '@/services/calendar/CalendarProvider';
import { Button } from '@/ui/Button';
import { Body, Card } from '@/ui/Card';
import { Choices } from '@/ui/Field';
import { Screen } from '@/ui/Screen';

export default function SettingsScreen() {
  const { store, keeper } = useCalendar();
  const appearance = useLive((s) => s.setting<AppearanceSetting>('appearance', 'system'));
  const weekStart = useLive((s) => s.setting('weekStart', 0));
  const save = (id: string, value: unknown) =>
    store.change('settings', () => store.saveSetting(id, value));
  return (
    <Screen>
      <Card>
        <Choices
          label={t.more.appearance}
          value={appearance}
          onChange={(value) => save('appearance', value)}
          options={(['system', 'light', 'dark'] as const).map((value) => ({
            ...{ value, label: t.more.appearances[value] },
          }))}
        />
        <Choices
          label={t.more.weekStart}
          value={weekStart}
          onChange={(value) => save('weekStart', value)}
          options={t.dates.weekdays.map((label, value) => ({ value, label }))}
        />
      </Card>
      <Card title={t.more.widgets}>
        <Body>{t.more.widgetsHelp[keeper.phone.canAddWidgets ? 'button' : 'byHand']}</Body>
        {keeper.phone.canAddWidgets
          ? (['next', 'week'] as const).map((widget) => (
              <Button
                key={widget}
                kind="secondary"
                icon="add"
                label={t.more.addWidget[widget]}
                onPress={() => keeper.phone.addWidget(widget)}
              />
            ))
          : null}
      </Card>
    </Screen>
  );
}
