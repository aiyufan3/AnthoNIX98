import { expect, test } from '@playwright/test';
import { box, control, frame } from './helpers.ts';
import { music, openMusic } from './music-helpers.ts';

test.beforeEach(async ({ page }) => {
  await page.goto('./?wake');
  await expect(frame(page, 'about')).toBeVisible();
});

test('a window can be dragged, sized and maximised, and stays on the screen', async ({ page }) => {
  const about = frame(page, 'about');
  const before = await box(about);
  await page.mouse.move(before.x + 120, before.y + 12);
  await page.mouse.down();
  await page.mouse.move(before.x + 160, before.y + 62, { steps: 4 });
  expect(await box(about)).toMatchObject({ x: before.x + 40, y: before.y + 50 });
  await page.mouse.move(-400, -400, { steps: 4 });
  expect(await box(about)).toMatchObject({ x: 0, y: 0 });
  await page.mouse.up();
  await page.mouse.move(600, 400);
  expect(await box(about)).toMatchObject({ x: 0, y: 0 });

  const { width, height } = await box(about);
  await page.mouse.move(width - 6, height - 6);
  await page.mouse.down();
  await page.mouse.move(width + 54, height + 34, { steps: 4 });
  await page.mouse.up();
  expect(await box(about)).toMatchObject({ width: width + 60, height: height + 40 });

  await control(about, 'Maximise').click();
  expect(await box(about)).toEqual(await box(page.locator('.area')));
  await control(about, 'Restore').click();
  expect(await box(about)).toMatchObject({ x: 0, y: 0, width: width + 60, height: height + 40 });
});

test('a cancelled touch lets go of the window', async ({ page }) => {
  const about = frame(page, 'about');
  const before = await box(about);
  await about.locator('.frame__bar').evaluate((bar) => {
    bar.setPointerCapture = () => {};
    const send = (type: string, clientX: number) =>
      bar.dispatchEvent(
        new PointerEvent(type, { pointerId: 7, button: 0, clientX, clientY: 200, bubbles: true }),
      );
    send('pointerdown', 300);
    send('pointermove', 320);
    send('pointercancel', 320);
    send('pointermove', 500);
  });
  expect((await box(about)).x).toBe(before.x + 20);
});

test('a double-click on the title bar maximises and restores', async ({ page }) => {
  const about = frame(page, 'about');
  const before = await box(about);
  await about.locator('.frame__title').dblclick();
  expect(await box(about)).toEqual(await box(page.locator('.area')));
  await about.locator('.frame__title').dblclick();
  expect(await box(about)).toEqual(before);
});

test('with a mouse, a short wide screen leaves the music window at its own size', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 420 });
  await openMusic(page);
  expect((await box(music(page))).width).toBeLessThan(400);
  await expect(control(music(page), 'Maximise')).toBeVisible();
});
