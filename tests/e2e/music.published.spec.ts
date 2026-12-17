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
  await expect(window.getByRole('combobox', { name: 'Track' }).locator('option')).toHaveText(
    site.music.tracks.map(({ title }) => title),
  );
  // Each song in turn in the fields, the longest titles too. Next Track loads nothing before Play.
  for (const [index, { artist }] of site.music.tracks.entries()) {
    await expect(window.locator('.music__number')).toHaveText(
      `[${String(index + 1).padStart(2, '0')}]`,
    );
    await expect(window.getByRole('textbox', { name: 'Artist' })).toHaveValue(artist);
    for (const part of ['.frame__body', '.music', '.music__deck']) {
      const spare = await window
        .locator(part)
        .evaluate((node) => node.clientHeight - node.scrollHeight);
      expect(spare, `${artist}: ${part}`).toBeGreaterThanOrEqual(0);
    }
    if (index < site.music.tracks.length - 1)
      await window.getByRole('button', { name: 'Next Track', exact: true }).click();
  }
  await expect(window.locator('iframe')).toHaveCount(0);
});
