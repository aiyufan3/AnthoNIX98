import { expect, test } from 'vitest';
import { daysAsleep, story } from '../../story.config.ts';

test('counts the days since the last second of 1999', () => {
  expect(daysAsleep(new Date('2000-01-01T12:00:00Z'))).toBe(1);
  expect(daysAsleep(new Date('2026-12-09T12:00:00Z'))).toBe(9840);
  expect(story.boot(new Date('2026-12-09T12:00:00Z')).join('\n')).toContain('9,840 days');
});

test('start-up lines fit a phone, and file names fit the drive', () => {
  for (const line of story.boot(new Date())) expect(line.length, line).toBeLessThanOrEqual(37);
  for (const name of Object.keys(story.files))
    expect(name).toMatch(/^[A-Z0-9]{1,8}\.[A-Z0-9]{1,3}$/);
});
