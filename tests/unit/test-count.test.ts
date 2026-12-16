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
