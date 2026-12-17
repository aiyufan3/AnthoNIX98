import { expect, test, type Page } from '@playwright/test';
import { box, control, frame, openSampler, shortcut, task } from './helpers.ts';
import { music, openMusic, players } from './music-helpers.ts';

type Point = { x: number; y: number };

/**
 * Real fingers along a path, one point for each: the browser decides, as on a phone, whether it scrolls the page or
 * moves what they are on. `hold` keeps them down at the start first.
 */
async function fingers(page: Page, path: Point[][], hold = 0) {
  const cdp = await page.context().newCDPSession(page);
  const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', points: Point[]) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points });
  const [first = [], ...rest] = path;
  await send('touchStart', first);
  if (hold) await page.waitForTimeout(hold);
  for (const points of rest) await send('touchMove', points);
  await send('touchEnd', []);
  await cdp.detach();
}

const steps = (from: Point, to: Point) =>
  Array.from({ length: 7 }, (_, step) => [
    { x: from.x + ((to.x - from.x) * step) / 6, y: from.y + ((to.y - from.y) * step) / 6 },
  ]);
const swipe = (page: Page, from: Point, to: Point) => fingers(page, steps(from, to));

async function doubleTap(page: Page, at: Point) {
  await page.touchscreen.tap(at.x, at.y);
  await page.touchscreen.tap(at.x, at.y);
  await page.waitForTimeout(600);
}

const middle = async (page: Page, id: string) => {
  const bar = await box(frame(page, id).locator('.frame__bar'));
  return { x: bar.x + 50, y: bar.y + bar.height / 2 };
};

/** Records the mouse presses and clicks that reach the page, by the window and the part they land on. */
async function listen(page: Page) {
  await page.evaluate(() => {
    const seen: string[] = [];
    Object.assign(window, { seen });
    for (const type of ['mousedown', 'mouseup', 'click', 'dblclick'])
      document.addEventListener(
        type,
        (event) => {
          const target = event.target as Element;
          const part = target.closest('.frame__bar') ? 'bar' : 'inside';
          seen.push(
            `${type} ${part} ${target.closest('[data-window]')?.getAttribute('data-window')}`,
          );
        },
        true,
      );
  });
  return () => page.evaluate(() => (window as unknown as { seen: string[] }).seen.splice(0));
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
  const opened = await box(about);
  // A window of its own size, as on a desktop, not one that fills the screen.
  expect(opened.height).toBeLessThan(area.height - 100);
  // Narrower than the screen, so that it can move sideways too.
  const corner = { x: opened.x + opened.width - 6, y: opened.y + opened.height + 10 };
  await swipe(page, corner, { x: corner.x - 100, y: corner.y });
  const before = await box(about);
  expect(before.width).toBe(opened.width - 100);
  const grab = { x: before.x + 60, y: before.y + 20 };
  await swipe(page, grab, { x: grab.x + 30, y: grab.y + 120 });
  expect(await box(about)).toMatchObject({ x: before.x + 30, y: before.y + 120 });
  await swipe(page, { x: grab.x + 30, y: grab.y + 120 }, { x: -400, y: -400 });
  expect(await box(about)).toMatchObject({ x: 0, y: 0, width: before.width });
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

test('two taps that fill the screen with a window press nothing that comes under the finger', async ({
  page,
}) => {
  await openMusic(page);
  const heard = await listen(page);
  const area = await box(page.locator('.area'));
  const opened = await box(music(page));
  // Wherever the window is, what comes under the finger once it fills the screen is a different part of it.
  for (const lower of [0, 40, 90, 140]) {
    const from = await middle(page, 'music');
    await swipe(page, from, {
      x: from.x,
      y: from.y + opened.y + lower - (await box(music(page))).y,
    });
    const before = await box(music(page));
    await heard();
    await doubleTap(page, await middle(page, 'music'));
    expect(await box(music(page)), `${lower}`).toEqual(area);
    await doubleTap(page, await middle(page, 'music'));
    expect(await box(music(page)), `${lower}`).toEqual(before);
    // The first tap of each pair may be a click on the bar. Nothing else reached the page.
    const events = await heard();
    expect(
      events.filter((event) => !event.endsWith('bar music')),
      `${lower}`,
    ).toEqual([]);
  }
  expect(players(page)).toEqual([]);
  await expect(page.getByRole('menu')).toHaveCount(0);
});

test('two taps that bring a window back leave the window behind it alone', async ({ page }) => {
  await page.setViewportSize({ width: 844, height: 390 });
  await page.reload();
  await expect(frame(page, 'about')).toBeVisible();
  await shortcut(page, 'music').tap();
  await expect(music(page).locator('.music')).toBeVisible();
  // On a phone on its side it opened filling the screen.
  await control(music(page), 'Restore').tap();
  // Clear of the bar of the window behind.
  const from = await middle(page, 'music');
  await swipe(page, from, { x: from.x + 200, y: from.y });
  const heard = await listen(page);
  const [area, about, opened] = [
    await box(page.locator('.area')),
    await box(frame(page, 'about')),
    await box(music(page)),
  ];
  // Over the bar of the window behind, which the bar of a window that fills the screen covers.
  const over = { x: about.x + 40, y: about.y + 25 };
  expect(over.x).toBeLessThan(opened.x);
  await doubleTap(page, await middle(page, 'music'));
  expect(await box(music(page))).toEqual(area);
  await doubleTap(page, over);
  expect(await box(music(page))).toEqual(opened);
  expect(await box(frame(page, 'about'))).toEqual(about);
  await expect(page.locator('.frame:not([hidden])')).toHaveCount(2);
  expect((await heard()).filter((event) => !event.endsWith('bar music'))).toEqual([]);
});

test('a drag, a long press or two fingers before a tap are not a double tap', async ({ page }) => {
  const about = frame(page, 'about');
  const area = await box(page.locator('.area'));
  const filled = async () => (await box(about)).height === area.height;
  const at = await middle(page, 'about');
  const tapAgain = async (point: Point) => {
    await page.touchscreen.tap(point.x, point.y);
    await page.waitForTimeout(600);
  };
  await swipe(page, at, { x: at.x, y: at.y + 40 });
  await tapAgain({ x: at.x, y: at.y + 40 });
  expect(await filled(), 'a drag').toBe(false);
  const back = await middle(page, 'about');
  await fingers(page, [
    ...steps(back, { x: back.x, y: back.y + 100 }),
    ...steps({ x: back.x, y: back.y + 100 }, back),
  ]);
  await tapAgain(back);
  expect(await filled(), 'a drag that came back').toBe(false);
  await fingers(page, [[back]], 700);
  await tapAgain(back);
  expect(await filled(), 'a long press').toBe(false);
  // A tap where the second of two fingers was.
  const second = { x: back.x + 60, y: back.y };
  await fingers(page, [[back, second]]);
  await tapAgain(second);
  expect(await filled(), 'two fingers').toBe(false);
  await doubleTap(page, back);
  expect(await filled(), 'two taps').toBe(true);
});

test('right after two taps, a tap anywhere else counts, and the side button of a pen is no tap', async ({
  page,
}) => {
  const about = frame(page, 'about');
  const area = await box(page.locator('.area'));
  const before = await box(about);
  const at = await middle(page, 'about');
  await page.touchscreen.tap(at.x, at.y);
  await page.touchscreen.tap(at.x, at.y);
  expect(await box(about)).toEqual(area);
  await control(about, 'Restore').tap();
  expect(await box(about)).toEqual(before);
  await page.waitForTimeout(600);
  await about.locator('.frame__title').evaluate((title) => {
    for (let press = 0; press < 2; press++)
      for (const type of ['pointerdown', 'pointerup'])
        title.dispatchEvent(
          new PointerEvent(type, {
            pointerType: 'pen',
            pointerId: 9,
            button: 2,
            isPrimary: true,
            bubbles: true,
          }),
        );
  });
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

test('on a phone held sideways the music window opens filling the screen, its parts side by side', async ({
  page,
}) => {
  const opens = async (width: number, height: number) => {
    await page.setViewportSize({ width, height });
    await page.reload();
    await expect(frame(page, 'about')).toBeVisible();
    // About may cover the icon on so short a screen.
    await shortcut(page, 'music').focus();
    await page.keyboard.press('Enter');
    await expect(music(page).locator('.music')).toBeVisible();
    return box(page.locator('.area'));
  };
  // With the browser's own bars, a phone on its side has less height than its screen.
  for (const [width, height] of [
    [844, 390],
    [844, 330],
    [740, 360],
  ] as const) {
    const size = `${width}x${height}`;
    const area = await opens(width, height);
    expect(await box(music(page)), size).toEqual(area);
    const [keys, artist] = await Promise.all(
      ['.music__keys', '#music-artist'].map((part) => box(music(page).locator(part))),
    );
    expect(artist!.x, size).toBeGreaterThan(keys!.x + keys!.width);
    // Every other window keeps its own size, even one a little too tall for the screen.
    expect((await box(frame(page, 'about'))).width, size).toBeLessThan(area.width);
    await control(music(page), 'Restore').tap();
    expect((await box(music(page))).width, size).toBeLessThan(area.width);
  }
  // Too narrow for the parts side by side, or upright, it opens at its own size.
  for (const [width, height] of [
    [568, 320],
    [390, 844],
  ] as const) {
    const area = await opens(width, height);
    expect((await box(music(page))).height, `${width}x${height}`).toBeLessThanOrEqual(area.height);
    await expect(control(music(page), 'Maximise'), `${width}x${height}`).toBeVisible();
  }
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
