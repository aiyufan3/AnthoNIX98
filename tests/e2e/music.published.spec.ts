import { expect, test } from '@playwright/test';
import { site } from '../../site.config.ts';
import { frame } from './helpers.ts';

test('every song of this site’s tape fits the music window as it opens', async ({ page }) => {
  // Nothing is played here, and nothing may reach YouTube.
  await page.route(
    (url) => /youtube|ytimg|googlevideo|google/.test(url.hostname),
    (route) => route.abort(),
  );
  await page.goto('./?wake');
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  await page.getByRole('menuitem', { name: site.music.title, exact: true }).click();
  const window = frame(page, 'music');
  await expect(window.locator('.music__track')).toHaveCount(site.music.tracks.length);
  for (const part of ['.frame__body', '.music__deck', '.music__songs']) {
    const spare = await window
      .locator(part)
      .evaluate((node) => node.clientHeight - node.scrollHeight);
    expect(spare, part).toBeGreaterThanOrEqual(0);
  }
});
