import { workedExamples, wrongExamples } from './worked-examples.fixtures';

test('all eleven worked examples are here', () => expect(workedExamples).toHaveLength(11));

test.each(workedExamples)('$name', ({ actual, expected }) => {
  expect(actual()).toEqual(expected);
});

test('the version that runs on a phone agrees, and would notice a wrong answer', () => {
  expect(wrongExamples()).toEqual([]);
  expect(wrongExamples([{ name: 'wrong', actual: () => 1, expected: 2 }])).toEqual(['wrong']);
});
