import { expect, test } from '@playwright/test';
import { control, frame, shortcut, task } from './helpers.ts';

test('a window written with the public interface is like any other', async ({ page }, info) => {
  await page.clock.install({ time: new Date(2026, 11, 31, 20, 30) });
  await page.goto('./?wake');
  await expect(frame(page, 'about')).toBeVisible();
  await shortcut(page, 'countdown').focus();
  await page.keyboard.press('Enter');
  const window = frame(page, 'countdown');
  await expect(window.getByRole('timer')).toHaveText('4 hours until the new year.');
  await expect(task(page, 'countdown')).toBeVisible();
  await page.clock.runFor('01:00:00');
  await expect(window.getByRole('timer')).toHaveText('3 hours until the new year.');
  await page.screenshot({ path: `test-results/screens/${info.project.name}-countdown.png` });
  await window.locator('.prose').getByRole('button', { name: 'Close' }).click();
  await expect(window).toHaveCount(0);

  await page.getByRole('button', { name: 'Start', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Countdown' }).click();
  await control(window, 'Minimise').click();
  await expect(window).toBeHidden();
  await control(frame(page, 'about'), 'Close').click();
  await shortcut(page, 'terminal').focus();
  await page.keyboard.press('Enter');
  await page.getByRole('textbox', { name: 'Command' }).fill('start countdown');
  await page.keyboard.press('Enter');
  await expect(window).toBeVisible();
});

test('the theme, the wallpaper and the icon come from the configuration', async ({ page }) => {
  await page.goto('./?wake');
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(32, 64, 96)');
  const picture = await page
    .locator('.wallpaper')
    .evaluate((node) => /url\("(.*)"\)/.exec(getComputedStyle(node).backgroundImage)?.[1] ?? '');
  expect((await page.request.get(picture)).headers()['content-type']).toBe('image/png');
  await expect(page.locator('.bar__start path')).toHaveCount(3);
});
