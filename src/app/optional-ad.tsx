import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';

import { t } from '@/i18n/en-GB';
import { links } from '@/links';
import { ads } from '@/services/ads';
import type { AdResult } from '@/services/ads/types';
import { useCalendar } from '@/services/calendar/CalendarProvider';
import { readCheckSettings } from '@/services/hours/hours';
import { Button } from '@/ui/Button';
import { Body, Card, LinkRow, Notice } from '@/ui/Card';
import { Screen } from '@/ui/Screen';
import { useToday } from '@/ui/useNow';

/** One ad for each tap. It never starts, repeats or asks by itself (PLAN.md section 10). */
export default function OptionalAdScreen() {
  const { store, told } = useCalendar();
  const today = useToday();
  const here = useRef(true);
  const [state, setShown] = useState<'asking' | 'loading' | AdResult>('asking');
  const [canChange, setCanChange] = useState(() => told.has('ads.consent'));
  useEffect(() => {
    here.current = true;
    return () => {
      here.current = false;
    };
  }, []);

  const watch = async () => {
    setShown('loading');
    const { result, canChangeConsent } = await ads.watch({
      under18: readCheckSettings(store).under18,
      wanted: () => here.current,
    });
    if (canChangeConsent) told.remember('ads.consent');
    if (result === 'watched')
      store.quietly(() => store.saveSetting('adBadge', { date: today } satisfies AdBadge));
    if (!here.current) return;
    setCanChange((before) => before || canChangeConsent);
    setShown(result);
  };

  return (
    <Screen>
      <Card>
        <Body>{t.optionalAd.offer}</Body>
        <Body soft>{t.optionalAd.data}</Body>
        {state === 'none' || state === 'left' ? (
          <Notice>{t.optionalAd.results[state]}</Notice>
        ) : null}
        {state === 'watched' ? (
          <Body>{t.optionalAd.results.watched}</Body>
        ) : (
          // Both look the same, so that neither is pushed.
          <>
            <Button
              kind="secondary"
              label={state === 'loading' ? t.optionalAd.loading : t.optionalAd.watch}
              disabled={state === 'loading'}
              onPress={() => void watch()}
            />
            <Button kind="secondary" label={t.optionalAd.no} onPress={() => router.back()} />
          </>
        )}
      </Card>
      {state === 'watched' || state === 'left' || canChange ? (
        <Card>
          {state === 'watched' || state === 'left' ? (
            <LinkRow
              outside
              icon="flag"
              label={t.optionalAd.report}
              onPress={() => void Linking.openURL(links.reportAd)}
            />
          ) : null}
          {canChange ? (
            <LinkRow
              icon="settings"
              label={t.optionalAd.consent}
              onPress={() => void ads.changeConsent().catch(() => setShown('none'))}
            />
          ) : null}
        </Card>
      ) : null}
    </Screen>
  );
}
export type AdBadge = { date: string } | null;
