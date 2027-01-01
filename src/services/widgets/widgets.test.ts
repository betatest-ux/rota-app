import { type NewRow, type Store, createStore } from '@/db/store';

import { openTestCalendar } from '../../../tests/support/node-sqlite';
import { readWidgets } from './widgets';

const at = (when: string) => Date.parse(`${when}:00Z`);
const NOW = at('2027-01-06T10:00');
let store: Store;
const shift = (date: string, start: string, end: string, part: Partial<NewRow<'shift'>> = {}) =>
  store.change('shift', () =>
    store.save('shift', {
      ...{ id: `${date} ${start}`, jobId: 'oak', date, status: 'planned', shiftTypeId: 'early' },
      ...{ segments: [{ kind: 'work', start, end }], origin: 'manual', userEdited: false, ...part },
    }),
  );
const next = (now = NOW) =>
  readWidgets(store, now).next.map(
    ({ at, props }) =>
      `${new Date(at).toISOString().slice(5, 16)} ${props.label}: ${props.name}. ${props.when}`,
  );

beforeEach(() => {
  store = createStore({ sql: openTestCalendar(), now: () => 1 });
  store.change('job', () => {
    store.save('job', {
      ...{ id: 'oak', name: 'Oak House', colour: '#123456', nation: 'england', hours: 'fixed' },
      ...{ position: 0, payOptions: {} },
    });
    store.save('shift_type', {
      ...{ id: 'early', name: 'Early', shortCode: 'E', colour: '#f4a259', position: 0 },
      ...{ segments: [{ kind: 'work', start: '07:00', end: '15:00' }], hidden: false },
    });
  });
});

it('changes as each shift starts and ends, and at midnight', () => {
  shift('2027-01-08', '07:00', '15:00');
  shift('2027-01-09', '21:00', '07:00');
  shift('2027-01-12', '07:00', '15:00', { status: 'leave' });
  expect(next()).toEqual([
    '01-06T10:00 Next shift: Early. Fri 8 Jan, 07:00 to 15:00',
    '01-07T00:00 Next shift: Early. Tomorrow, 07:00 to 15:00',
    '01-08T00:00 Next shift: Early. Today, 07:00 to 15:00',
    '01-08T07:00 On shift now: Early. 07:00 to 15:00',
    '01-08T15:00 Next shift: Early. Tomorrow, 21:00 to 07:00',
    '01-09T00:00 Next shift: Early. Today, 21:00 to 07:00',
    '01-09T21:00 On shift now: Early. 21:00 to 07:00',
    '01-10T07:00 Next shift: No shifts coming up. Open the app to add them',
    '01-20T00:00 Next shift: Open the app to update this. ',
  ]);
});

it('says so when there are no shifts, and never goes out of date', () => {
  expect(next()).toEqual(['01-06T10:00 Next shift: No shifts coming up. Open the app to add them']);
});

it('shows this week, and moves on to the next', () => {
  shift('2027-01-04', '07:00', '15:00');
  shift('2027-01-11', '07:00', '15:00');
  shift('2027-01-11', '18:00', '20:00');
  const { week } = readWidgets(store, NOW);
  const codes = (i: number) => week[i]!.props.days.map(({ code }) => code || '-').join(' ');
  expect(codes(0)).toBe('E - - - - - -');
  expect(week[0]!.props.days[2]).toMatchObject({ day: 'W', number: '6', today: true });
  // Wednesday to Sunday, then Monday.
  expect(codes(5)).toBe('E+ - - - - - -');
  expect(new Date(week[5]!.at).toISOString()).toBe('2027-01-11T00:00:00.000Z');
  expect(week.at(-1)!.props.label).toBe('Open the app to update this');
  store.change('settings', () => store.saveSetting('weekStart', 6));
  expect(readWidgets(store, NOW).week[0]!.props.days[0]).toMatchObject({ day: 'S', number: '3' });
});

it('turns over at midnight in London in summer too', () => {
  shift('2027-07-08', '07:00', '15:00');
  expect(next(at('2027-07-06T10:00')).slice(0, 4)).toEqual([
    '07-06T10:00 Next shift: Early. Thu 8 Jul, 07:00 to 15:00',
    '07-06T23:00 Next shift: Early. Tomorrow, 07:00 to 15:00',
    '07-07T23:00 Next shift: Early. Today, 07:00 to 15:00',
    '07-08T06:00 On shift now: Early. 07:00 to 15:00',
  ]);
});
