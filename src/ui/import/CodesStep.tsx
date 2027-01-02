import { useState } from 'react';

import type { KnownType, Meaning, Meanings, NewType, Question } from '@/domain/import/meanings';
import type { FoundPerson, FoundRota } from '@/domain/import/table';
import type { SegmentKind } from '@/domain/shifts/duty';
import { t } from '@/i18n/en-GB';
import { Button } from '@/ui/Button';
import { Body, Card, LinkRow, Notice } from '@/ui/Card';
import { Choices, Field } from '@/ui/Field';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { DateField, TimeField } from '@/ui/TimeField';

const words = t.importing.meaning;
const KINDS = ['work', 'waking_night', 'sleep_in'] as const;
const typed = (id: string) => `type:${id}`;
const isReady = (meaning: Meaning | null) =>
  meaning !== null &&
  (meaning.kind !== 'new' ||
    (meaning.type.name.trim() !== '' &&
      meaning.type.segments.every(({ start, end }) => start !== end)));

/** Asks what each code means. Anything the app does not know has to be answered. */
export function CodesStep(props: {
  rota: FoundRota;
  person: FoundPerson;
  types: KnownType[];
  questions: Question[];
  onFirst: (first: string) => void;
  onAgain: () => void;
  onNext: (meanings: Meanings) => void;
}) {
  const { rota, types, questions, onFirst, onAgain, onNext } = props;
  const [answers, setAnswers] = useState<Record<string, Meaning>>({});
  const [open, setOpen] = useState<ReadonlySet<string>>(
    new Set(questions.filter(({ meaning }) => !isReady(meaning)).map(({ key }) => key)),
  );
  const answerOf = ({ key, meaning }: Question) => answers[key] ?? meaning;
  const left = questions.filter((question) => !isReady(answerOf(question))).length;
  const nameOf = (meaning: Meaning | null): string => {
    if (meaning === null) return '';
    if (meaning.kind === 'type') return types.find(({ id }) => id === meaning.id)?.name ?? '';
    if (meaning.kind === 'new') return meaning.type.name;
    if (meaning.kind === 'times') return t.kinds[meaning.as];
    return words[meaning.kind];
  };
  const asked = questions.filter(({ key }) => open.has(key));
  const known = questions.filter(({ key }) => !open.has(key));

  return (
    <Screen
      footer={
        <Button
          grow
          disabled={left > 0}
          label={left > 0 ? t.importing.answerFirst(left) : t.importing.next}
          onPress={() =>
            onNext(Object.fromEntries(questions.map((each) => [each.key, answerOf(each)!])))
          }
        />
      }
    >
      <Card title={t.importing.datesTitle}>
        {rota.sure ? null : <Notice>{t.importing.datesUnsure}</Notice>}
        <Body>{t.importing.dates(rota.first, rota.last)}</Body>
        <DateField label={t.importing.firstDay} value={rota.first} onChange={onFirst} />
      </Card>
      {asked.length > 0 ? (
        <>
          <Text kind="heading">{t.importing.codesTitle}</Text>
          <Body soft>{t.importing.codesHelp}</Body>
        </>
      ) : null}
      {asked.map((question) => (
        <Answer
          key={question.key}
          question={question}
          types={types}
          meaning={answerOf(question)}
          onChange={(meaning) => setAnswers({ ...answers, [question.key]: meaning })}
        />
      ))}
      {known.length > 0 ? (
        <Card title={t.importing.knownTitle}>
          {known.map((question) => (
            <LinkRow
              key={question.key}
              label={`${question.key}: ${nameOf(answerOf(question))}`}
              detail={t.importing.on(question.dates)}
              onPress={() => setOpen(new Set([...open, question.key]))}
            />
          ))}
        </Card>
      ) : null}
      <Button kind="quiet" label={t.importing.again} onPress={onAgain} />
    </Screen>
  );
}

function Answer(props: {
  question: Question;
  types: KnownType[];
  meaning: Meaning | null;
  onChange: (meaning: Meaning) => void;
}) {
  const { question, types, meaning, onChange } = props;
  const { cell, key, dates } = question;
  const times = cell.kind === 'times' ? cell.ranges : null;
  const chosen =
    meaning === null
      ? null
      : meaning.kind === 'type'
        ? typed(meaning.id)
        : meaning.kind === 'times'
          ? meaning.as
          : meaning.kind;
  // Your own shift type for the same work does as well, and also uses the times on the rota.
  const named = new Set(types.filter((type) => !type.hidden).map(({ name }) => name));
  const sorts = KINDS.filter((kind) => !named.has(words[kind]) || chosen === kind);
  const choose = (value: string) => {
    const type = types.find(({ id }) => typed(id) === value);
    if (type) return onChange({ kind: 'type', id: type.id });
    if (value === 'off' || value === 'skip') return onChange({ kind: value });
    if (value !== 'new') return onChange({ kind: 'times', as: value as SegmentKind });
    onChange({
      kind: 'new',
      type: {
        ...{ name: '', shortCode: (cell.code ?? '').slice(0, 3), colour: '#1c6dd0' },
        segments: (times ?? [{ start: '09:00', end: '17:00' }]).map((range) => ({
          ...{ kind: 'work', ...range },
        })),
      },
    });
  };
  return (
    <Card title={key}>
      <Body soft>{t.importing.on(dates)}</Body>
      {cell.kind === 'times' && cell.check ? <Notice>{t.importing.checkTimes}</Notice> : null}
      <Choices
        hideLabel
        label={key}
        value={chosen}
        onChange={choose}
        options={[
          ...(times ? sorts.map((value) => ({ value: value as string, label: words[value] })) : []),
          ...types
            .filter((type) => !type.hidden || chosen === typed(type.id))
            .map((type) => ({
              value: typed(type.id),
              label: type.name,
              // With times on the rota, those are used instead.
              detail: times ? undefined : t.dates.shiftTimes(type.segments),
            })),
          { value: 'new', label: words.new },
          { value: 'off', label: words.off },
          { value: 'skip', label: words.skip },
        ]}
      />
      {meaning?.kind === 'new' ? (
        <NewTypeFields type={meaning.type} onChange={(type) => onChange({ kind: 'new', type })} />
      ) : null}
    </Card>
  );
}

function NewTypeFields({ type, onChange }: { type: NewType; onChange: (type: NewType) => void }) {
  const [part] = type.segments;
  const set = (change: Partial<NewType['segments'][number]>) =>
    onChange({
      ...type,
      segments: type.segments.map((each, i) =>
        // Every part is the same sort of work. Only a single part can have its times changed here.
        'kind' in change || i === 0 ? { ...each, ...change } : each,
      ),
    });
  return (
    <>
      <Field
        label={t.importing.newName}
        value={type.name}
        maxLength={40}
        autoCapitalize="sentences"
        onChangeText={(name) => onChange({ ...type, name })}
      />
      <Choices
        label={t.edit.partKind}
        value={part!.kind}
        onChange={(kind) => set({ kind })}
        options={(Object.keys(t.kinds) as SegmentKind[]).map((value) => ({
          ...{ value, label: t.kinds[value] },
        }))}
      />
      {type.segments.length === 1 ? (
        <>
          <TimeField
            label={t.edit.start}
            value={part!.start}
            onChange={(start) => set({ start })}
          />
          <TimeField label={t.edit.end} value={part!.end} onChange={(end) => set({ end })} />
        </>
      ) : null}
    </>
  );
}
