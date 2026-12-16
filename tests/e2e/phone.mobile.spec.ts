import { expect, test } from '@playwright/test';
import { box, control, frame, openSampler, shortcut } from './helpers.ts';

test.beforeEach(async ({ page }) => {
  await page.goto('./?wake');
  await expect(frame(page, 'about')).toBeVisible();
});

test('a window fills the space above the taskbar and cannot be dragged', async ({ page }) => {
  const about = frame(page, 'about');
  const area = await box(page.locator('.area'));
  expect(await box(about)).toEqual(area);
  await expect(control(about, 'Maximise')).toBeHidden();
  await page.mouse.move(150, 20);
  await page.mouse.down();
  await page.mouse.move(150, 300, { steps: 3 });
  await page.mouse.up();
  expect(await box(about)).toEqual(area);
});

test('one tap opens an icon', async ({ page }) => {
  await control(frame(page, 'about'), 'Close').tap();
  await shortcut(page, 'about').tap();
  await expect(frame(page, 'about')).toBeVisible();
});

test('touch targets are at least 44 pixels high on a phone', async ({ page }) => {
  await openSampler(page);
  for (const button of await page.locator('button:visible, input[type=text]:visible').all()) {
    const { height } = await box(button);
    expect(height, (await button.textContent()) ?? '').toBeGreaterThanOrEqual(44);
  }
});

test('a window also fills a phone held sideways', async ({ page }) => {
  await page.setViewportSize({ width: 844, height: 390 });
  await page.reload();
  await expect
    .poll(async () => {
      const [window, area] = [await box(frame(page, 'about')), await box(page.locator('.area'))];
      return [window.width - area.width, window.height - area.height, area.width];
    })
    .toEqual([0, 0, 844]);
});

test('no start-up line wraps on the narrowest phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('./');
  await page.keyboard.press('Space');
  const text = page.getByLabel('Starting').locator('pre');
  await expect(text).toContainText('INCIDENT.118');
  const { shown, written } = await text.evaluate((node) => ({
    shown: Math.round(node.clientHeight / parseFloat(getComputedStyle(node).lineHeight)),
    written: (node.textContent ?? '').trimEnd().split('\n').length,
  }));
  expect(shown - written).toBeLessThanOrEqual(1);
});
