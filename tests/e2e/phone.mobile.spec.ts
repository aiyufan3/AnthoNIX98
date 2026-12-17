import { expect, test, type Page } from '@playwright/test';
import { box, control, frame, openSampler, shortcut, task } from './helpers.ts';

type Point = { x: number; y: number };

/** A real finger: the browser decides, as on a phone, whether it scrolls the page or moves what it is on. */
async function swipe(page: Page, from: Point, to: Point) {
  const cdp = await page.context().newCDPSession(page);
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', points: Point[]) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points });
  await touch('touchStart', [from]);
  for (let step = 1; step <= 6; step++)
    await touch('touchMove', [
      { x: from.x + ((to.x - from.x) * step) / 6, y: from.y + ((to.y - from.y) * step) / 6 },
    ]);
  await touch('touchEnd', []);
  await cdp.detach();
}

test.beforeEach(async ({ page }) => {
  await page.goto('./?wake');
  await expect(frame(page, 'about')).toBeVisible();
});

test('a finger drags a window by its title bar, and the window stays on the screen', async ({
  page,
}) => {
  const about = frame(page, 'about');
  const area = await box(page.locator('.area'));
  const before = await box(about);
  // A window of its own size, as on a desktop, not one that fills the screen.
  expect(before.height).toBeLessThan(area.height - 100);
  const grab = { x: before.x + 60, y: before.y + 20 };
  await swipe(page, grab, { x: grab.x + 30, y: grab.y + 120 });
  const moved = await box(about);
  expect(moved.y).toBe(before.y + 120);
  expect(moved.x).toBe(Math.min(before.x + 30, area.width - before.width));
  await swipe(page, { x: moved.x + 60, y: moved.y + 20 }, { x: moved.x - 400, y: -400 });
  expect(await box(about)).toMatchObject({ x: 0, y: 0, width: before.width });
  // The page under it did not move with the finger.
  expect(await page.evaluate(() => [scrollX, scrollY])).toEqual([0, 0]);
});

test('a finger sizes a window from its corner, even a little outside it', async ({ page }) => {
  const about = frame(page, 'about');
  await swipe(page, { x: 60, y: (await box(about)).y + 20 }, { x: 60, y: 120 });
  const before = await box(about);
  // Inside the right edge, which is the edge of the screen, and below the window.
  const corner = { x: before.x + before.width - 6, y: before.y + before.height + 10 };
  await swipe(page, corner, { x: corner.x - 80, y: corner.y + 60 });
  expect(await box(about)).toMatchObject({
    x: before.x,
    y: before.y,
    width: before.width - 80,
    height: before.height + 60,
  });
});

test('Maximise, Restore, Minimise and a double tap on the title bar work by touch', async ({
  page,
}) => {
  const about = frame(page, 'about');
  const area = await box(page.locator('.area'));
  const before = await box(about);
  await control(about, 'Maximise').tap();
  expect(await box(about)).toEqual(area);
  await expect(about.locator('.frame__grip')).toBeHidden();
  await control(about, 'Restore').tap();
  expect(await box(about)).toEqual(before);
  // Two taps are one double-click: the window fills the screen once, and the next two bring it back. Some phones make
  // a double-click of the same two taps as well, which changes nothing more.
  const title = about.locator('.frame__title');
  await title.tap();
  await title.tap();
  await title.dispatchEvent('dblclick');
  await page.waitForTimeout(500);
  expect(await box(about)).toEqual(area);
  await title.tap();
  await title.tap();
  await page.waitForTimeout(500);
  expect(await box(about)).toEqual(before);
  // Taps far apart in time are not a double-click.
  await title.tap();
  await page.waitForTimeout(600);
  await title.tap();
  expect(await box(about)).toEqual(before);
  await control(about, 'Minimise').tap();
  await expect(about).toBeHidden();
  await task(page, 'about').tap();
  expect(await box(about)).toEqual(before);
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

test('on a phone held sideways a window stays on the screen, and Maximise fills it', async ({
  page,
}) => {
  await page.setViewportSize({ width: 844, height: 390 });
  await page.reload();
  const about = frame(page, 'about');
  const area = await box(page.locator('.area'));
  expect(area.width).toBe(844);
  const window = await box(about);
  expect(window.width).toBeLessThan(area.width);
  expect(window.y).toBeGreaterThanOrEqual(area.y);
  expect(window.y + window.height).toBeLessThanOrEqual(area.y + area.height);
  await control(about, 'Maximise').tap();
  expect(await box(about)).toEqual(area);
});

test('no start-up line wraps on the narrowest phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('./');
  await page.keyboard.press('Space');
  const text = page.getByLabel('Starting').locator('pre');
  await expect(text).toContainText('see LAMP.TXT');
  const { shown, written } = await text.evaluate((node) => ({
    shown: Math.round(node.clientHeight / parseFloat(getComputedStyle(node).lineHeight)),
    written: (node.textContent ?? '').trimEnd().split('\n').length,
  }));
  expect(shown - written).toBeLessThanOrEqual(1);
});
