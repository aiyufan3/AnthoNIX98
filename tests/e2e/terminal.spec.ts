import { expect, test } from '@playwright/test';
import { frame, shortcut as icon } from './helpers.ts';

test.beforeEach(async ({ page }) => {
  await page.goto('./?wake');
  await frame(page, 'about').getByRole('button', { name: 'Close' }).click();
});

test('arrow keys move between icons', async ({ page }) => {
  await icon(page, 'about').focus();
  await page.keyboard.press('ArrowDown');
  await expect(icon(page, 'terminal')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(frame(page, 'terminal')).toBeVisible();
});

test('the terminal runs commands, remembers them and opens windows', async ({ page }, info) => {
  await icon(page, 'terminal').focus();
  await page.keyboard.press('Enter');
  const input = page.getByRole('textbox', { name: 'Command' });
  const output = page.getByRole('log', { name: 'Output' });
  await expect(input).toBeFocused();
  await page.keyboard.type('echo <img src=x onerror=alert(1)>');
  await page.keyboard.press('Enter');
  await expect(output).toContainText('<img src=x onerror=alert(1)>');
  await expect(output.locator('img')).toHaveCount(0);
  await page.keyboard.press('ArrowUp');
  await expect(input).toHaveValue(/^echo/);
  await page.keyboard.press('ArrowDown');
  await expect(input).toHaveValue('');
  await page.keyboard.type('dir prog');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await expect(output).toContainText('ABOUT.EXE');
  await page.screenshot({ path: `test-results/screens/${info.project.name}-terminal.png` });
  await page.keyboard.type('start about');
  await page.keyboard.press('Enter');
  await expect(frame(page, 'about')).toBeFocused();
  await page.locator('[data-task="terminal"]').click();
  await frame(page, 'about').waitFor();
  await input.focus();
  await page.keyboard.type('exit');
  await page.keyboard.press('Enter');
  await expect(frame(page, 'terminal')).toHaveCount(0);
});
