import * as Sharing from 'expo-sharing';
import { type ReactNode, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { t } from '@/i18n/en-GB';
import { type Preview, backupName } from '@/services/backup/backups';
import { BackupError } from '@/services/backup/errors';
import { useCalendar } from '@/services/calendar/CalendarProvider';
import { pickBackup, withTemporaryFile } from '@/services/calendar/phone';
import { Button } from '@/ui/Button';
import { Body, Card } from '@/ui/Card';
import { minimumTarget, space, useTheme } from '@/ui/theme';

/** Short enough to type, long enough that trying every common one takes a very long time. */
const MINIMUM_PASSPHRASE = 8;

export default function BackupScreen() {
  const theme = useTheme();
  const { bottom } = useSafeAreaInsets();
  const { backups, store } = useCalendar();
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<Preview | null>(null);
  /** A file waiting for its passphrase. */
  const [locked, setLocked] = useState<Uint8Array | null>(null);
  const [settingPassphrase, setSettingPassphrase] = useState(false);
  const status = backups.status();

  /** One thing at a time, and every problem is explained. */
  async function run(work: () => Promise<string | null> | string | null) {
    if (busy) return;
    setBusy(true);
    setMessage(t.backup.working);
    // Some of the work is done in one go, so let the message appear first.
    await new Promise((resolve) => setTimeout(resolve, 50));
    try {
      setMessage(await work());
    } catch (error) {
      setMessage(t.backup.problems[error instanceof BackupError ? error.problem : 'notSaved']);
    } finally {
      setBusy(false);
    }
  }

  const open = (file: Uint8Array, passphrase?: string) =>
    run(async () => {
      try {
        setPreview(await backups.open(file, passphrase));
        setLocked(null);
      } catch (error) {
        if (!(error instanceof BackupError) || error.problem !== 'needsPassphrase') throw error;
        setLocked(file);
      }
      return null;
    });
  const share = () =>
    run(async () => {
      const bytes = await backups.makeFile();
      await withTemporaryFile(backupName(Date.now()), bytes, (uri) =>
        Sharing.shareAsync(uri, { mimeType: 'application/octet-stream', UTI: 'public.data' }),
      );
      return null;
    });

  /** The message stays above the page, because the buttons can be a long way down it. */
  const page = (key: string, children: ReactNode) => (
    <View style={styles.screen}>
      {message ? (
        <Text accessibilityLiveRegion="polite" style={[styles.note, { color: theme.text }]}>
          {message}
        </Text>
      ) : null}
      {/* The key makes each page start at the top. */}
      <ScrollView
        key={key}
        testID="page"
        contentContainerStyle={[styles.content, { paddingBottom: space.m + bottom }]}
        keyboardShouldPersistTaps="handled"
      >
        {children}
      </ScrollView>
    </View>
  );

  if (preview) {
    const restore = (how: 'replace' | 'merge') =>
      run(() => {
        backups.restore(preview, how);
        store.changed();
        setPreview(null);
        return t.backup.restored;
      });
    return page(
      'preview',
      <>
        <Card title={t.backup.previewTitle}>
          <Body>{t.backup.summary(preview.summary)}</Body>
          <Body soft>{t.backup.onThisPhone(preview.current)}</Body>
        </Card>
        <Card title={t.backup.merge}>
          <Body>{t.backup.mergeHelp}</Body>
          <Body>{t.backup.difference(preview.merge.shift)}</Body>
          <Button label={t.backup.merge} onPress={() => void restore('merge')} />
        </Card>
        <Card title={t.backup.replace}>
          <Body>{t.backup.replaceHelp}</Body>
          <Body>{t.backup.difference(preview.replace.shift)}</Body>
          <Button label={t.backup.replace} onPress={() => void restore('replace')} />
        </Card>
        <Button label={t.backup.cancel} onPress={() => setPreview(null)} />
      </>,
    );
  }

  return page(
    'main',
    <>
      <Card title={t.backup.fileTitle}>
        <Body>{status.fileName ? t.backup.fileChosen(status.fileName) : t.backup.fileHelp}</Body>
        {status.failed ? (
          <>
            <Body>{t.backup.notSince(status.savedAt)}</Body>
            <Body>{t.backup.problems[status.failed.problem]}</Body>
          </>
        ) : status.savedAt !== null ? (
          <Body soft>{t.backup.lastSaved(status.savedAt, status.outOfDate)}</Body>
        ) : null}
        {status.fileName ? (
          <Button
            label={t.backup.now}
            onPress={() => void run(() => backups.updateFile().then(() => t.backup.done))}
          />
        ) : null}
        <Button
          label={status.fileName ? t.backup.chooseAnother : t.backup.choose}
          onPress={() =>
            void run(async () => ((await backups.chooseFile()) ? t.backup.done : null))
          }
        />
        {status.fileName ? (
          <Button
            label={t.backup.stop}
            onPress={() =>
              void run(() => {
                backups.stopUsingFile();
                return t.backup.stopped;
              })
            }
          />
        ) : null}
      </Card>

      <Card title={t.backup.passphraseTitle}>
        <Body>{status.hasPassphrase ? t.backup.passphraseOn : t.backup.passphraseHelp}</Body>
        {settingPassphrase ? (
          <PassphraseForm
            twice
            label={t.backup.passphraseSave}
            onDone={(passphrase) =>
              void run(async () => {
                await backups.setPassphrase(passphrase);
                setSettingPassphrase(false);
                await backups.updateFile();
                return t.backup.passphraseSaved;
              })
            }
          />
        ) : (
          <Button
            label={status.hasPassphrase ? t.backup.passphraseChange : t.backup.passphraseSet}
            onPress={() => setSettingPassphrase(true)}
          />
        )}
        {status.hasPassphrase ? (
          <Button
            label={t.backup.passphraseRemove}
            onPress={() =>
              void run(async () => {
                await backups.setPassphrase(null);
                await backups.updateFile();
                return t.backup.passphraseRemoved;
              })
            }
          />
        ) : null}
      </Card>

      <Card title={t.backup.shareTitle}>
        <Body>{t.backup.shareHelp}</Body>
        <Button label={t.backup.share} onPress={() => void share()} />
      </Card>

      <Card title={t.backup.restoreTitle}>
        <Body>{t.backup.restoreHelp}</Body>
        {locked ? (
          <PassphraseForm label={t.backup.unlock} onDone={(typed) => void open(locked, typed)} />
        ) : null}
        <Button
          label={t.backup.openFile}
          onPress={() => {
            void (async () => {
              const file = await pickBackup().catch(() => undefined);
              if (file === undefined) setMessage(t.backup.problems.noAccess);
              else if (file) await open(file);
            })();
          }}
        />
      </Card>

      <Card title={t.backup.copiesTitle}>
        <Body>{t.backup.copiesHelp}</Body>
        {backups.copies().map((copy) => (
          <Button
            key={copy.file}
            label={t.backup.copy(copy.at, copy.reason)}
            onPress={() =>
              void run(() => {
                setPreview(backups.openCopy(copy));
                return null;
              })
            }
          />
        ))}
      </Card>
    </>,
  );
}

function PassphraseForm(props: {
  label: string;
  /** Asks for it twice, because a mistake in a new one could lock the backup for good. */
  twice?: boolean;
  onDone: (passphrase: string) => void;
}) {
  const theme = useTheme();
  const [first, setFirst] = useState('');
  const [second, setSecond] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const field = (label: string, value: string, onChange: (text: string) => void) => (
    <TextInput
      accessibilityLabel={label}
      placeholder={label}
      placeholderTextColor={theme.textSoft}
      value={value}
      onChangeText={onChange}
      secureTextEntry
      autoCapitalize="none"
      autoCorrect={false}
      style={[styles.input, { color: theme.text, borderColor: theme.textSoft }]}
    />
  );
  const finish = () => {
    if (props.twice && first.length < MINIMUM_PASSPHRASE) {
      setProblem(t.backup.passphraseShort(MINIMUM_PASSPHRASE));
    } else if (props.twice && first !== second) setProblem(t.backup.passphraseDifferent);
    else if (first !== '') props.onDone(first);
  };
  return (
    <>
      {field(t.backup.passphrase, first, setFirst)}
      {props.twice ? field(t.backup.passphraseAgain, second, setSecond) : null}
      {problem ? <Body>{problem}</Body> : null}
      <Button label={props.label} onPress={finish} />
    </>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: space.m, gap: space.m },
  note: {
    fontSize: 17,
    lineHeight: 26,
    fontWeight: '600',
    paddingHorizontal: space.m,
    paddingTop: space.m,
  },
  input: {
    minHeight: minimumTarget,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: space.m,
    fontSize: 17,
  },
});
