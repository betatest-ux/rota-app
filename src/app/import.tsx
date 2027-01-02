import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';

import type { RotaChange } from '@/domain/import/changes';
import type { Meanings } from '@/domain/import/meanings';
import type { KitRota } from '@/domain/import/my-kit';
import { type FoundPerson, type FoundRota, moveRota } from '@/domain/import/table';
import { t } from '@/i18n/en-GB';
import { links } from '@/links';
import { useCalendar, useLive } from '@/services/calendar/CalendarProvider';
import { files } from '@/services/files';
import { NoCamera, type PickedFile } from '@/services/files/types';
import { type Opened, openPasted, openRota } from '@/services/import/open-rota';
import { Button } from '@/ui/Button';
import { Body, Card, LinkRow, Notice } from '@/ui/Card';
import { Choices, Field } from '@/ui/Field';
import { Screen } from '@/ui/Screen';
import { ChangesStep } from '@/ui/import/ChangesStep';
import { CodesStep } from '@/ui/import/CodesStep';
import { useLeaveCheck } from '@/ui/useLeaveCheck';
import { useToday } from '@/ui/useNow';

type Found = { rota: FoundRota; kit: KitRota | null; skipped: number };
type Step =
  | { at: 'choose' }
  | { at: 'reading'; page: number; pages: number }
  | ({ at: 'who' } & Found)
  | ({ at: 'codes'; person: FoundPerson } & Found)
  | ({ at: 'changes'; person: FoundPerson; meanings: Meanings } & Found)
  | { at: 'done'; saved: number; kit: KitRota | null };

/** Brings a rota in: choose it, say which row and what the codes mean, then check every change. */
export default function ImportScreen() {
  const today = useToday();
  const { importer, patterns } = useCalendar();
  const jobs = useLive((store) => store.jobs());
  const [chosenJob, setJob] = useState<string | null>(null);
  const jobId = chosenJob ?? (jobs.length === 1 ? jobs[0]!.id : null);
  const [step, setStep] = useState<Step>({ at: 'choose' });
  const [problem, setProblem] = useState<string | null>(null);
  const [pasting, setPasting] = useState(false);
  const [text, setText] = useState('');
  const [picture, setPicture] = useState<string | null>(null);
  const [carriedOn, setCarriedOn] = useState(false);
  /** The app's own copy of what was chosen. It goes as soon as it is no longer needed. */
  const copy = useRef<string | null>(null);
  const forget = () => {
    if (copy.current) files.forget(copy.current);
    copy.current = null;
  };
  useEffect(() => () => void (copy.current && files.forget(copy.current)), []);

  useLeaveCheck(step.at === 'codes' || step.at === 'changes');

  const startAgain = (why: string | null = null) => {
    forget();
    setPicture(null);
    setProblem(why);
    setStep({ at: 'choose' });
  };
  const show = (opened: Opened, job: string) => {
    if ('problem' in opened) return startAgain(t.importing.problems[opened.problem]);
    const person = importer.whoIs(opened.rota, job);
    setStep(person ? { at: 'codes', person, ...opened } : { at: 'who', ...opened });
  };
  const open = async (pick: () => Promise<PickedFile | null>, isPicture: boolean) => {
    setProblem(null);
    if (!jobId) return;
    try {
      const picked = await pick();
      if (!picked) return;
      copy.current = picked.url;
      setPicture(isPicture ? picked.url : null);
      setStep({ at: 'reading', page: 1, pages: 1 });
      const opened = await openRota({
        ...{ url: picked.url, bytes: () => files.bytes(picked.url), reader: files.reader, today },
        onPage: (page, pages) => setStep({ at: 'reading', page, pages }),
      });
      show(opened, jobId);
    } catch (error) {
      startAgain(
        error instanceof NoCamera ? t.importing.noCamera : t.importing.problems.cannotOpen,
      );
    }
  };

  if (step.at === 'reading') {
    return (
      <Screen>
        <Card>
          <Body>{t.importing.reading(step.page, step.pages)}</Body>
        </Card>
      </Screen>
    );
  }

  if (step.at === 'who' && jobId) {
    return (
      <Screen>
        <Card title={t.importing.whoTitle}>
          <Body soft>{t.importing.whoHelp}</Body>
          {step.rota.people.map((person, i) => (
            <LinkRow
              key={`${i} ${person.name}`}
              label={person.name || t.importing.noName(i + 1)}
              detail={t.importing.row(
                person.days.flatMap((day) => (day.text === '' ? [] : [day.text])),
              )}
              onPress={() => setStep({ ...step, at: 'codes', person })}
            />
          ))}
        </Card>
        <Button kind="quiet" label={t.importing.again} onPress={() => startAgain()} />
      </Screen>
    );
  }

  if (step.at === 'codes' && jobId) {
    const { rota, person } = step;
    return (
      <CodesStep
        rota={rota}
        person={person}
        types={importer.typesFor(jobId)}
        questions={importer.questions(person, jobId, step.kit)}
        onFirst={(first) => {
          const moved = moveRota(rota, first);
          setStep({
            ...step,
            rota: { ...moved, sure: rota.sure },
            person: moved.people[rota.people.indexOf(person)]!,
          });
        }}
        onAgain={() => startAgain()}
        onNext={(meanings) => setStep({ ...step, at: 'changes', meanings })}
      />
    );
  }

  if (step.at === 'changes' && jobId) {
    const { person, meanings, kit } = step;
    const save = (changes: RotaChange[]) => {
      importer.apply({
        ...{ jobId, changes, meanings, name: person.name },
        cycle: kit?.pattern?.cycle,
      });
      forget();
      setPicture(null);
      setStep({ at: 'done', saved: changes.length, kit });
    };
    return (
      <ChangesStep
        jobId={jobId}
        picture={picture}
        skipped={step.skipped}
        comparison={importer.compare(person, jobId, meanings)}
        onBack={() => setStep({ ...step, at: 'codes' })}
        onSave={save}
      />
    );
  }

  if (step.at === 'done' && jobId) {
    const { kit, saved } = step;
    const draft = kit && !carriedOn ? importer.patternFrom(kit, jobId) : null;
    return (
      <Screen
        footer={<Button grow label={t.importing.close} onPress={() => router.dismissTo('/')} />}
      >
        <Card title={t.importing.doneTitle}>
          <Body>{t.importing.done(saved)}</Body>
          {kit ? <Body>{t.importing.remindersHelp}</Body> : null}
          {carriedOn ? <Body>{t.importing.carriedOn}</Body> : null}
        </Card>
        {draft ? (
          <Card title={t.importing.patternTitle}>
            <Body>{t.importing.patternHelp(draft.name, t.dates.dayAndYear(draft.from))}</Body>
            <Button
              label={t.importing.carryOn}
              onPress={() => {
                patterns.apply({ ...draft, name: draft.name || t.patterns.edit });
                setCarriedOn(true);
              }}
            />
          </Card>
        ) : null}
      </Screen>
    );
  }

  return (
    <Screen>
      {problem ? <Notice>{problem}</Notice> : null}
      <Body>{t.importing.help}</Body>
      <Body soft>{t.importing.private}</Body>
      {jobs.length > 1 ? (
        <Card>
          <Choices
            label={t.importing.job}
            value={jobId}
            onChange={setJob}
            options={jobs.map(({ id, name }) => ({ value: id, label: name }))}
          />
        </Card>
      ) : null}
      {jobId ? (
        <Card title={t.importing.from}>
          <Button
            icon="camera"
            label={t.importing.take}
            onPress={() => void open(files.takePicture, true)}
          />
          <Button
            kind="secondary"
            icon="picture"
            label={t.importing.choose}
            onPress={() => void open(files.choosePicture, true)}
          />
          <Button
            kind="secondary"
            icon="list"
            label={t.importing.file}
            onPress={() => void open(files.chooseFile, false)}
          />
          {pasting ? (
            <>
              <Field
                multiline
                label={t.importing.paste}
                help={t.importing.pasteHelp}
                value={text}
                onChangeText={setText}
              />
              <Button
                label={t.importing.readPasted}
                disabled={text.trim() === ''}
                onPress={() => show(openPasted(text, today), jobId)}
              />
            </>
          ) : (
            <Button
              kind="secondary"
              icon="copy"
              label={t.importing.paste}
              onPress={() => setPasting(true)}
            />
          )}
          <Body soft>{t.importing.careful}</Body>
        </Card>
      ) : null}
      <Card title={t.importing.kitTitle}>
        <Body>{t.importing.kitHelp}</Body>
        <LinkRow
          outside
          icon="care"
          label={t.importing.kitLink}
          onPress={() => void Linking.openURL(links.myKit)}
        />
      </Card>
    </Screen>
  );
}
