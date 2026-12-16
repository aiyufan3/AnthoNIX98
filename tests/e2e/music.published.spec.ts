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
  // Each song in turn in the display, the longest titles too. Next loads nothing before Play.
  for (const [index, { title }] of site.music.tracks.entries()) {
    await expect(window.locator('.music__now-title')).toHaveText(title);
    for (const part of ['.frame__body', '.music__deck', '.music__songs']) {
      const spare = await window
        .locator(part)
        .evaluate((node) => node.clientHeight - node.scrollHeight);
      expect(spare, `${title}: ${part}`).toBeGreaterThanOrEqual(0);
    }
    if (index < site.music.tracks.length - 1)
      await window.getByRole('button', { name: 'Next song', exact: true }).click();
  }
  await expect(window.locator('iframe')).toHaveCount(0);
});
