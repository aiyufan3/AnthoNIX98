import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { compare, readReports } from '../../scripts/test-count.ts';

const saved = { unit: 10, e2e: 4 };

test('passes when what ran is what is written down, and that has not gone down', () => {
  expect(compare({ ...saved, notRun: 0 }, saved, { unit: 8, e2e: 4 })).toEqual([]);
  expect(compare({ ...saved, notRun: 0 }, saved, undefined)).toEqual([]);
});

test('fails when a test is gone, switched off, or the number is lowered to match', () => {
  expect(compare({ unit: 9, e2e: 4, notRun: 0 }, saved, saved).join()).toContain(
    '9 unit tests ran',
  );
  expect(compare({ ...saved, notRun: 1 }, saved, saved).join()).toContain('skipped');
  const lowered = { unit: 10, e2e: 3 };
  expect(compare({ ...lowered, notRun: 0 }, lowered, saved).join()).toContain(
    'lowers e2e from 4 to 3',
  );
});

test('a number may go down only by the tests that are named with the feature that went', () => {
  const before = { unit: 10, e2e: 4 };
  const after = { unit: 8, e2e: 3, removed: { Clock: { unit: ['a', 'b'], e2e: ['mobile: a'] } } };
  const ran = { unit: 8, e2e: 3, notRun: 0 };
  expect(compare(ran, after, before)).toEqual([]);
  // One more than was named, the same one named twice, or the same feature again in a later change.
  expect(compare({ ...ran, unit: 7 }, { ...after, unit: 7 }, before).join()).toContain(
    'lowers unit',
  );
  const twice = { ...after, removed: { Clock: { unit: ['a', 'a'], e2e: ['mobile: a'] } } };
  expect(compare(ran, twice, before).join()).toContain('lowers unit');
  const later = { ...after, unit: 7 };
  expect(compare({ ...ran, unit: 7 }, later, after).join()).toContain('lowers unit from 8 to 7');
});

test('reads skipped and failed tests from both reports', () => {
  const dir = mkdtempSync(join(tmpdir(), 'reports-'));
  const [unit, e2e] = [join(dir, 'unit.json'), join(dir, 'e2e.json')];
  writeFileSync(unit, JSON.stringify({ numTotalTests: 12, numPassedTests: 10 }));
  writeFileSync(
    e2e,
    JSON.stringify({ stats: { expected: 4, skipped: 1, unexpected: 1, flaky: 1 } }),
  );
  expect(readReports(unit, e2e)).toEqual({ unit: 10, e2e: 4, notRun: 5 });
  rmSync(dir, { recursive: true });
});
