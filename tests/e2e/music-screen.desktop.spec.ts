import { expect, test } from '@playwright/test';
import { box, control } from './helpers.ts';
import {
  digits,
  hook,
  key,
  music,
  openMusic,
  received,
  resize,
  slider,
  song,
  start,
  status,
  tracks,
} from './music-helpers.ts';

test('a drag of Position sends one seek, when it is let go', async ({ page }) => {
  await openMusic(page);
  await start(page);
  await key(page, 'Pause').click();
  await expect(status(page)).toHaveText('Paused');
  await hook(page, 'tick', 83, 291);
  const position = slider(page, 'Position');
  await expect(position).toHaveValue('83');
  const { x, y, width, height } = await box(position);
  const from = x + 6 + ((width - 12) * 83) / 291;
  await page.mouse.move(from, y + height / 2);
  await page.mouse.down();
  for (const by of [20, 40, 60, 80]) await page.mouse.move(from + by, y + height / 2, { steps: 3 });
  const seeks = async () =>
    (await received(page)).filter(({ func }) => func === 'seekTo').map(({ args }) => args);
  expect(await seeks()).toEqual([]);
  await page.mouse.up();
  await expect.poll(seeks).toHaveLength(1);
  await page.waitForTimeout(400);
  const [[to, ahead] = []] = await seeks();
  expect(to).toBeGreaterThan(83);
  expect(ahead).toBe(true);
  expect(await seeks()).toHaveLength(1);
});

test('a paused time blinks for at most 5 seconds, and not at all with less motion', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openMusic(page);
  await start(page);
  await key(page, 'Pause').click();
  await expect(status(page)).toHaveText('Paused');
  const moving = () => digits(page).evaluate((node) => node.getAnimations().length);
  expect(await moving()).toBe(0);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await key(page, 'Play').click();
  await expect(status(page)).not.toHaveText('Paused');
  await key(page, 'Pause').click();
  await expect(status(page)).toHaveText('Paused');
  expect(await moving()).toBe(1);
  await expect.poll(moving, { timeout: 5500, intervals: [100] }).toBe(0);
});

test('a quick drag of Volume sends at most one volume every 150 ms, and always the last', async ({
  page,
}) => {
  await openMusic(page);
  await start(page);
  const volume = slider(page, 'Volume');
  await expect(volume).toHaveValue('80');
  await volume.evaluate((node) => {
    const moves = { count: 0 };
    Object.assign(window, { moves });
    node.addEventListener('input', () => (moves.count += 1));
  });
  const { x, y, width, height } = await box(volume);
  const at = (value: number) => x + 6 + ((width - 12) * value) / 100;
  const began = Date.now();
  await page.mouse.move(at(80), y + height / 2);
  await page.mouse.down();
  await page.mouse.move(at(20), y + height / 2, { steps: 12 });
  await page.mouse.up();
  const took = Date.now() - began;
  const volumes = async () =>
    (await received(page)).filter(({ func }) => func === 'setVolume').map(({ args }) => args[0]);
  const final = Number(await volume.inputValue());
  expect(final).toBeLessThan(40);
  await expect.poll(async () => (await volumes()).at(-1)).toBe(final);
  const moves = await page.evaluate(
    () => (window as unknown as { moves: { count: number } }).moves,
  );
  const sent = (await volumes()).length;
  expect(moves.count).toBeGreaterThan(4);
  expect(sent).toBeLessThan(moves.count);
  expect(sent).toBeLessThanOrEqual(2 + Math.floor(took / 150));
});

test('a large window gives its height to the list, which keeps its columns, and never to the display', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  await openMusic(page);
  await start(page);
  const parts = async () => {
    const [deck, shown, seek, songs] = await Promise.all(
      ['.music__deck', '.music__display', '.music__seek', '.music__songs'].map((part) =>
        box(music(page).locator(part)),
      ),
    );
    return { deck: deck!, shown: shown!, seek: seek!, songs: songs! };
  };
  // The display is as tall as what it shows, with Position right under it.
  const fitted = async (size: string) => {
    const { shown, seek } = await parts();
    expect(shown.height, size).toBeLessThan(130);
    expect(seek.y - (shown.y + shown.height), size).toBeLessThanOrEqual(9);
  };
  const tall = async (size: string) => {
    await fitted(size);
    // The list takes what the display, the keys and the status bar leave, and shows its columns with their header.
    const { deck, songs } = await parts();
    expect(songs.height, size).toBeGreaterThan(deck.height - 220);
    await expect(music(page).locator('.music__head'), size).toBeVisible();
  };
  // Maximised on the screen of 1998, then two windows a visitor might make.
  await control(music(page), 'Maximise').click();
  await expect.poll(async () => (await parts()).deck.width).toBeGreaterThan(990);
  await tall('maximised at 1024x768');
  await control(music(page), 'Restore').click();
  for (const [width, height] of [
    [800, 450],
    [1000, 470],
  ] as const) {
    await resize(page, width, height);
    await expect.poll(async () => Math.round((await parts()).deck.width)).toBe(width - 30);
    await tall(`${width}x${height}`);
  }
  // Too short for one column: the list goes beside the display, which still does not stretch.
  await resize(page, 1000, 330);
  await expect.poll(async () => (await parts()).songs.x > (await parts()).shown.x).toBe(true);
  await fitted('1000x330');
  await expect(music(page).locator('.music__head')).toBeVisible();
});

test('the lengths and the name of their column are set to the right', async ({ page }) => {
  await openMusic(page);
  const align = (selector: string) =>
    music(page)
      .locator(selector)
      .first()
      .evaluate((node) => getComputedStyle(node).textAlign);
  expect(await align('.music__length')).toBe('right');
  expect(await align('.music__head span:last-child')).toBe('right');
});

test('in a narrow window no gap opens between the time and the title', async ({ page }) => {
  await openMusic(page);
  await resize(page, 300, 420);
  await expect
    .poll(async () => (await box(music(page).locator('.music__deck'))).width)
    .toBeLessThan(340);
  const facts = await box(music(page).locator('.music__facts'));
  const title = await box(music(page).locator('.music__now-title'));
  expect(title.y - (facts.y + facts.height)).toBeLessThanOrEqual(8);
});

test('with the keyboard in the list, its row stays in sight when the song changes', async ({
  page,
}) => {
  await openMusic(page);
  await start(page);
  await resize(page, 460, 330);
  const list = music(page).locator('.music__songs');
  await expect
    .poll(() => list.evaluate((node) => node.scrollHeight > node.clientHeight))
    .toBe(true);
  const row = song(page, tracks[0]!.title);
  await row.focus();
  await hook(page, 'moveOn', tracks[3]!.youtube);
  await expect(song(page, tracks[3]!.title)).toHaveAttribute('aria-current', 'true');
  await page.waitForTimeout(200);
  const head = await box(music(page).locator('.music__head'));
  const [inside, focused] = [await box(list), await box(row)];
  expect(focused.y).toBeGreaterThanOrEqual(head.y + head.height - 1);
  expect(focused.y + focused.height).toBeLessThanOrEqual(inside.y + inside.height + 1);
  await expect(row).toBeFocused();
});
