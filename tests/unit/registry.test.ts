import { expect, test } from 'vitest';
import { apps } from '../../src/apps/index.ts';
import { ICONS, iconPaths, type IconName } from '../../src/icons/pixel.ts';

test('every window has its own id, and its module exports mount', async () => {
  expect(new Set(apps.map(({ id }) => id)).size).toBe(apps.length);
  for (const app of apps) expect(typeof (await app.load()).mount).toBe('function');
});

test('every icon is a 16 by 16 grid in known colours', () => {
  for (const name of Object.keys(ICONS) as IconName[]) {
    const rows = ICONS[name].trim().split('\n');
    expect(rows, name).toHaveLength(16);
    for (const row of rows) expect(row, name).toHaveLength(16);
    expect(iconPaths(name).size).toBeGreaterThan(0);
  }
});
