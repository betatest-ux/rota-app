import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { t } from '@/i18n/en-GB';
import { useCalendar, useLive } from '@/services/calendar/CalendarProvider';
import { Button, IconButton } from '@/ui/Button';
import { Body, Card, LinkRow } from '@/ui/Card';
import { Screen } from '@/ui/Screen';
import { ShiftMark, lookOf } from '@/ui/ShiftMark';

export default function ShiftTypesScreen() {
  const { actions } = useCalendar();
  const types = useLive((store) => store.shiftTypes());
  const jobs = useLive((store) => store.jobs());
  return (
    <Screen>
      <Body soft>{t.edit.shiftTypesHelp}</Body>
      <Button
        icon="add"
        label={t.edit.newShiftType}
        onPress={() => router.push({ pathname: '/shift-type/[id]', params: { id: 'new' } })}
      />
      <Card>
        {types.map((type, i) => (
          <View key={type.id} style={styles.row}>
            <View style={styles.grow}>
              <LinkRow
                label={type.name}
                detail={[
                  t.dates.shiftTimes(type.segments),
                  jobs.find((job) => job.id === type.jobId)?.name,
                  type.hidden ? t.edit.isHidden : undefined,
                ]
                  .filter(Boolean)
                  .join(' · ')}
                mark={<ShiftMark look={lookOf(type, undefined)} status={type.status} />}
                onPress={() =>
                  router.push({ pathname: '/shift-type/[id]', params: { id: type.id } })
                }
              />
            </View>
            <IconButton
              icon="up"
              label={t.edit.moveUp(type.name)}
              disabled={i === 0}
              onPress={() => actions.move('shift_type', type.id, -1)}
            />
            <IconButton
              icon="down"
              label={t.edit.moveDown(type.name)}
              disabled={i === types.length - 1}
              onPress={() => actions.move('shift_type', type.id, 1)}
            />
          </View>
        ))}
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  grow: { flex: 1 },
});
