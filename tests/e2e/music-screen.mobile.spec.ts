import { expect, test } from '@playwright/test';
import { box } from './helpers.ts';
import { key, music, openMusic, playing, start, status } from './music-helpers.ts';

test('every key, slider and song of the music window is at least 44 pixels high', async ({
  page,
}) => {
  await openMusic(page);
  const targets = music(page).locator('button:visible, input:visible');
  expect(await targets.count()).toBeGreaterThan(12);
  for (const target of await targets.all()) {
    const { height } = await box(target);
    const name = (await target.getAttribute('aria-label')) ?? (await target.textContent()) ?? '';
    expect(height, name).toBeGreaterThanOrEqual(44);
  }
  const sideways = await page.evaluate(
    () => (document.scrollingElement?.scrollWidth ?? 0) - innerWidth,
  );
  expect(sideways).toBeLessThanOrEqual(0);
});

test('turning the phone keeps the keyboard where it was and the music playing', async ({
  page,
}) => {
  await openMusic(page);
  await start(page);
  await key(page, 'Repeat').focus();
  await page.setViewportSize({ width: 844, height: 390 });
  await page.waitForTimeout(300);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(key(page, 'Repeat')).toBeFocused();
  await page.waitForTimeout(1200);
  await expect(status(page)).toHaveText(playing(0));
});
