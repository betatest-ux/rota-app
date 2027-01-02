import { useState } from 'react';

import type { AppearanceSetting } from '@/app/_layout';
import { t } from '@/i18n/en-GB';
import { useCalendar, useLive } from '@/services/calendar/CalendarProvider';
import { Button } from '@/ui/Button';
import { Body, Card, Notice } from '@/ui/Card';
import { Choices, SwitchRow } from '@/ui/Field';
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
      <LockCard />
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

function LockCard() {
  const { lock } = useCalendar();
  const [on, setOn] = useState(lock.isOn);
  const [impossible, setImpossible] = useState(false);
  const change = async (next: boolean) => {
    setImpossible((await lock.change(next)) === 'impossible');
    setOn(lock.isOn());
  };
  return (
    <Card>
      <SwitchRow
        label={t.lock.setting}
        help={t.lock.help}
        value={on}
        onChange={(next) => void change(next)}
      />
      {impossible ? <Notice>{t.lock.impossible}</Notice> : null}
    </Card>
  );
}
