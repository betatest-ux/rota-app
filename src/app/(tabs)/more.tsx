import * as Linking from 'expo-linking';
import { type Href, router } from 'expo-router';
import { StyleSheet } from 'react-native';

import { t } from '@/i18n/en-GB';
import { links } from '@/links';
import { ads } from '@/services/ads';
import { Body, Card, LinkRow } from '@/ui/Card';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import type { IconName } from '@/ui/Icon';

const page = (label: string, icon: IconName, to: Href) => (
  <LinkRow key={label} label={label} icon={icon} onPress={() => router.push(to)} />
);
const site = (label: string, icon: IconName, url: string) => (
  <LinkRow
    key={label}
    outside
    label={label}
    icon={icon}
    onPress={() => void Linking.openURL(url)}
  />
);

export default function MoreScreen() {
  return (
    <Screen top>
      <Text kind="title" style={styles.title}>
        {t.more.tab}
      </Text>
      <Card title={t.more.rota}>
        {page(t.patterns.title, 'week', '/patterns')}
        {page(t.edit.jobs, 'work', '/jobs')}
        {page(t.edit.shiftTypes, 'paint', '/shift-types')}
        {page(t.importing.title, 'list', '/import')}
        {page(t.reminders.title, 'bell', '/reminders')}
        {page(t.backup.open, 'backup', '/backup')}
        {page(t.more.settings, 'settings', '/settings')}
      </Card>
      <Card title={t.sharing.card}>
        {page(t.sharing.title, 'share', '/share')}
        {page(t.together.title, 'heart', '/compare')}
        {page(t.calendars.title, 'calendar', '/calendars')}
        {page(t.reports.title, 'chart', '/report')}
      </Card>
      <Card title={t.more.kit}>
        <Body>{t.app.partOf}</Body>
        {site(t.app.visitSite, 'care', links.home)}
        {site(t.more.courses, 'training', links.courses)}
        {site(t.more.trainingRecord, 'checks', links.trainingRecord)}
        {site(t.more.wellbeing, 'heart', links.wellbeing)}
        {site(t.more.offers, 'gift', links.offers)}
        {site(t.more.reportError, 'flag', links.reportError)}
        {site(t.more.contact, 'phone', links.contact)}
        <Text kind="small" soft>
          {t.more.kitHelp}
        </Text>
      </Card>
      <Card>
        {page(t.more.about, 'info', '/about')}
        {ads.available ? page(t.optionalAd.title, 'shown', '/optional-ad') : null}
        {inStores ? null : page(t.checks.open, 'checks', '/phone-checks')}
      </Card>
    </Screen>
  );
}

/** The page for testing a phone is not for the public. */
const inStores = process.env.EXPO_PUBLIC_STORE_BUILD === '1';

const styles = StyleSheet.create({ title: { paddingHorizontal: 4 } });
