import { expect, test } from '@playwright/test';
import { box } from './helpers.ts';
import { digits, hook, key, openMusic, received, slider, start, status } from './music-helpers.ts';

test('a drag of Position sends one seek, when it is let go', async ({ page }) => {
  await openMusic(page);
  await start(page);
  await key(page, 'Pause').click();
  await expect(status(page)).toHaveText('Paused');
  await hook(page, 'tick', 83, 291);
  const position = slider(page, 'Position');
  await expect(position).toHaveValue('83');
  const { x, y, width, height } = await box(position);
  const from = x + 6 + ((width - 12) * 83) / 291;
  await page.mouse.move(from, y + height / 2);
  await page.mouse.down();
  for (const by of [20, 40, 60, 80]) await page.mouse.move(from + by, y + height / 2, { steps: 3 });
  const seeks = async () =>
    (await received(page)).filter(({ func }) => func === 'seekTo').map(({ args }) => args);
  expect(await seeks()).toEqual([]);
  await page.mouse.up();
  await expect.poll(seeks).toHaveLength(1);
  await page.waitForTimeout(400);
  const [[to, ahead] = []] = await seeks();
  expect(to).toBeGreaterThan(83);
  expect(ahead).toBe(true);
  expect(await seeks()).toHaveLength(1);
});

test('a paused time blinks for at most 5 seconds, and not at all with less motion', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openMusic(page);
  await start(page);
  await key(page, 'Pause').click();
  await expect(status(page)).toHaveText('Paused');
  const moving = () => digits(page).evaluate((node) => node.getAnimations().length);
  expect(await moving()).toBe(0);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await key(page, 'Play').click();
  await expect(status(page)).not.toHaveText('Paused');
  await key(page, 'Pause').click();
  await expect(status(page)).toHaveText('Paused');
  expect(await moving()).toBe(1);
  await expect.poll(moving, { timeout: 5500, intervals: [100] }).toBe(0);
});
