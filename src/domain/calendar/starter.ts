import type { SegmentInput } from '../shifts/duty';

export type StarterId =
  | 'early'
  | 'late'
  | 'long_day'
  | 'waking_night'
  | 'sleep_in'
  | 'late_sleep_early'
  | 'on_call'
  | 'training'
  | 'supervision'
  | 'annual_leave'
  | 'sick';
export type Starter = {
  id: StarterId;
  colour: string;
  icon: string;
  status: 'planned' | 'sick' | 'leave';
  segments: SegmentInput[];
};

const one = (kind: SegmentInput['kind'], start: string, end: string): SegmentInput[] => [
  { kind, start, end },
];
const planned = 'planned' as const;

/** Where to begin. Every one can be changed or hidden. Names are in src/i18n. */
export const starters: Starter[] = [
  {
    ...{ id: 'early', colour: '#f4a259', icon: 'sunrise', status: planned },
    segments: one('work', '07:00', '14:30'),
  },
  {
    ...{ id: 'late', colour: '#c8553d', icon: 'sunset', status: planned },
    segments: one('work', '14:00', '22:00'),
  },
  {
    ...{ id: 'long_day', colour: '#8f2d56', icon: 'sun', status: planned },
    segments: one('work', '07:30', '20:00'),
  },
  {
    ...{ id: 'waking_night', colour: '#1f3a6e', icon: 'night', status: planned },
    segments: one('waking_night', '21:00', '07:00'),
  },
  {
    ...{ id: 'sleep_in', colour: '#5b4b9a', icon: 'bed', status: planned },
    segments: one('sleep_in', '22:30', '07:00'),
  },
  {
    ...{ id: 'late_sleep_early', colour: '#0f5257', icon: 'home', status: planned },
    segments: [
      { kind: 'work', start: '14:00', end: '22:30' },
      { kind: 'sleep_in', start: '22:30', end: '07:00' },
      { kind: 'work', start: '07:00', end: '14:30' },
    ],
  },
  {
    ...{ id: 'on_call', colour: '#4a6fa5', icon: 'phone', status: planned },
    segments: one('on_call_home', '17:00', '09:00'),
  },
  {
    ...{ id: 'training', colour: '#2e7d4f', icon: 'training', status: planned },
    segments: one('training', '09:00', '17:00'),
  },
  {
    ...{ id: 'supervision', colour: '#6b7b3a', icon: 'people', status: planned },
    segments: one('supervision', '10:00', '11:00'),
  },
  {
    ...{ id: 'annual_leave', colour: '#2a9d8f', icon: 'holiday', status: 'leave' },
    segments: one('work', '09:00', '17:00'),
  },
  {
    ...{ id: 'sick', colour: '#7d6b6b', icon: 'sick', status: 'sick' },
    segments: one('work', '09:00', '17:00'),
  },
];

/** The same on every phone, so merging two rotas never doubles a shift type. */
export const starterTypeId = (id: StarterId) => `starter-${id}`;
