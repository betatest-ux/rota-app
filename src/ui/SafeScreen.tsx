import { router } from 'expo-router';
import { Component, type ReactNode } from 'react';

import { t } from '@/i18n/en-GB';
import { Button } from '@/ui/Button';
import { Body, Card } from '@/ui/Card';
import { Screen } from '@/ui/Screen';

/** Keeps a mistake in one screen from closing the whole app. Nothing is sent anywhere. */
export class SafeScreen extends Component<
  { children: ReactNode; top?: boolean },
  { failed: boolean }
> {
  override state = { failed: false };
  static getDerivedStateFromError = () => ({ failed: true });
  override render() {
    if (!this.state.failed) return this.props.children;
    return (
      <Screen top={this.props.top}>
        <Card title={t.failed.title}>
          <Body>{t.failed.text}</Body>
          <Button label={t.trouble.tryAgain} onPress={() => this.setState({ failed: false })} />
          <Button
            kind="secondary"
            icon="backup"
            label={t.backup.title}
            onPress={() => router.push('/backup')}
          />
        </Card>
      </Screen>
    );
  }
}
export const safeScreen = ({ children }: { children: ReactNode }) => (
  <SafeScreen>{children}</SafeScreen>
);
/** The tabs have no bar above them. */
export const safeTab = ({ children }: { children: ReactNode }) => (
  <SafeScreen top>{children}</SafeScreen>
);
