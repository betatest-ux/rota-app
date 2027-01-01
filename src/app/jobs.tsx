import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { t } from '@/i18n/en-GB';
import { useLive } from '@/services/calendar/CalendarProvider';
import { Button } from '@/ui/Button';
import { Card, LinkRow } from '@/ui/Card';
import { Screen } from '@/ui/Screen';

export default function JobsScreen() {
  const jobs = useLive((store) => store.jobs());
  return (
    <Screen>
      <Card>
        {jobs.map((job) => (
          <LinkRow
            key={job.id}
            label={job.name}
            detail={[job.employer, t.nations[job.nation]].filter(Boolean).join(' · ')}
            mark={<View style={[styles.dot, { backgroundColor: job.colour }]} />}
            onPress={() => router.push({ pathname: '/job/[id]', params: { id: job.id } })}
          />
        ))}
      </Card>
      <Button
        icon="add"
        label={t.edit.newJob}
        onPress={() => router.push({ pathname: '/job/[id]', params: { id: 'new' } })}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({ dot: { width: 24, height: 24, borderRadius: 12 } });
