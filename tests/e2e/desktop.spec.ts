import { expect, test } from '@playwright/test';
import { box, control, frame, openSampler, shortcut, task } from './helpers.ts';

test.beforeEach(async ({ page }) => {
  await page.goto('./');
  await expect(frame(page, 'about')).toBeVisible();
});

test('minimise, restore and close move the keyboard and the taskbar along', async ({ page }) => {
  await openSampler(page);
  await expect(task(page, 'controls')).toHaveAttribute('aria-pressed', 'true');
  await control(frame(page, 'controls'), 'Minimise').click();
  await expect(frame(page, 'controls')).toBeHidden();
  await expect(task(page, 'controls')).toHaveAttribute('aria-pressed', 'false');
  await expect(frame(page, 'about')).toBeFocused();

  await control(frame(page, 'about'), 'Minimise').click();
  await expect(task(page, 'about')).toBeFocused();
  await task(page, 'controls').click();
  await expect(frame(page, 'controls')).toBeVisible();
  await control(frame(page, 'controls'), 'Close').click();
  await expect(frame(page, 'controls')).toHaveCount(0);
  await expect(task(page, 'controls')).toHaveCount(0);
});

test('closing a window opened from its shortcut returns the keyboard there', async ({ page }) => {
  await control(frame(page, 'about'), 'Close').click();
  await shortcut(page, 'controls').focus();
  await page.keyboard.press('Enter');
  await expect(frame(page, 'controls')).toBeFocused();
  await control(frame(page, 'controls'), 'Close').click();
  await expect(shortcut(page, 'controls')).toBeFocused();
});

test('the Start menu works from the keyboard', async ({ page }) => {
  const start = page.getByRole('button', { name: 'Start' });
  const menu = page.getByRole('menu', { name: 'Start' });
  await start.focus();
  await page.keyboard.press('Enter');
  await expect(start).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByRole('menuitem', { name: 'About' })).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await expect(page.getByRole('menuitem').last()).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('menuitem').first()).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
  await expect(start).toBeFocused();
  await start.click();
  await frame(page, 'about').getByText('Drag a title bar').click();
  await expect(menu).toBeHidden();
});

test('turning or shrinking the screen keeps windows reachable', async ({ page }) => {
  await openSampler(page);
  for (const size of [
    { width: 844, height: 390 },
    { width: 390, height: 844 },
    { width: 320, height: 568 },
    { width: 700, height: 420 },
  ]) {
    await page.setViewportSize(size);
    const area = page.locator('.area');
    await expect
      .poll(async () => {
        const [outer, inner] = [await box(area), await box(frame(page, 'controls'))];
        return (
          inner.x >= 0 &&
          inner.y >= 0 &&
          inner.x + inner.width <= outer.width &&
          inner.y + inner.height <= outer.height
        );
      })
      .toBe(true);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBe(0);
  }
});

test('screenshots of the desktop, the menu and the controls', async ({ page }, info) => {
  const shot = (name: string) =>
    page.screenshot({ path: `test-results/screens/${info.project.name}-${name}.png` });
  await shot('desktop');
  await openSampler(page);
  await shot('controls');
  await page.getByRole('button', { name: 'Start' }).click();
  await shot('menu');
  await page.keyboard.press('Escape');
  for (const id of ['controls', 'about']) await control(frame(page, id), 'Close').click();
  await shot('empty');
});
