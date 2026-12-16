import { expect, test } from 'vitest';
import { countTests, switchedOff } from '../../scripts/test-count.ts';

// Written in two parts, so these samples are not counted or refused themselves.
const call = (name: string, rest = "('x', () => {});") => `${name}${rest}`;

test('counts tests, tables of tests and nested tests, but not commented ones', () => {
  const source = [
    call('test'),
    `  ${call('it')}`,
    call('test.each', "([1])('x', f);"),
    `// ${call('test')}`,
  ];
  expect(countTests(source.join('\n'))).toBe(3);
});

test('finds tests that are switched off', () => {
  for (const name of ['skip', 'only', 'todo', 'fixme']) {
    expect(switchedOff(call(['test', name].join('.')))).toBe(true);
  }
  expect(switchedOff(call('test'))).toBe(false);
});
