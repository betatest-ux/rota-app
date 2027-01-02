import Constants from 'expo-constants';
import * as Linking from 'expo-linking';

import { t } from '@/i18n/en-GB';
import { links } from '@/links';
import { allRules } from '@/rules';
import { Body, Card, LinkRow } from '@/ui/Card';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { useLive } from '@/services/calendar/CalendarProvider';
import type { AdBadge } from '@/app/optional-ad';

/** The oldest check, so the page never claims more than is true. */
const checkedOn = Object.values(allRules)
  .flat()
  .map((set) => set.verifiedOn)
  .sort()[0]!;

export default function AboutScreen() {
  const badge = useLive((store) => store.setting<AdBadge>('adBadge', null));
  return (
    <Screen>
      <Card title={t.app.name}>
        <Text kind="strong">{t.app.partOf}</Text>
        <Body>{t.more.aboutText}</Body>
        <Body soft>{t.more.version(Constants.expoConfig?.version ?? '')}</Body>
      </Card>
      {badge ? (
        <Card title={t.optionalAd.badge}>
          <Body>{t.optionalAd.badgeText(badge.date)}</Body>
        </Card>
      ) : null}
      <Card title={t.more.kit}>
        <Body>{t.more.aboutKit}</Body>
        <LinkRow
          outside
          icon="care"
          label={t.app.visitSite}
          onPress={() => void Linking.openURL(links.home)}
        />
      </Card>
      <Card title={t.more.privacyTitle}>
        <Body>{t.more.privacy}</Body>
      </Card>
      <Card title={t.more.sourcesTitle}>
        <Body>{t.more.sources}</Body>
        <Body soft>{t.more.checkedOn(t.dates.dayAndYear(checkedOn))}</Body>
      </Card>
      <Card title={t.more.adviceTitle}>
        <Body>{t.more.advice}</Body>
      </Card>
      <Card title={t.more.licences}>
        <Body>{t.more.licencesText}</Body>
      </Card>
    </Screen>
  );
}
