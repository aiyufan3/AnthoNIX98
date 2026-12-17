import { expect, test } from '@playwright/test';
import { box, control } from './helpers.ts';
import { key, music, mute, openMusic, panes, start, status } from './music-helpers.ts';
import { lightness, pixels } from './pictures.ts';

type Box = Awaited<ReturnType<typeof box>>;

test('maximised, the doubled readout is whole, with room above and below it', async ({ page }) => {
  await openMusic(page);
  await start(page);
  await control(music(page), 'Maximise').click();
  const time = music(page).locator('.music__time');
  await expect(time).toHaveCSS('font-size', '48px');
  const { width, height, at } = await pixels(page, time);
  // Rows with the green of the readout in them.
  const lit = (y: number) =>
    Array.from({ length: width }, (_, x) => at(x, y).split(',').map(Number)).some(
      ([red = 0, green = 0, blue = 0]) => green > 128 && red < 96 && blue < 96,
    );
  const rows = Array.from({ length: height }, (_, y) => y).filter(lit);
  const [above = 0, below = 0] = [rows[0], height - 1 - (rows.at(-1) ?? height - 1)];
  expect(rows.length).toBeGreaterThan(30);
  expect(below, 'room below').toBeGreaterThanOrEqual(4);
  expect(below, 'room below').toBeGreaterThanOrEqual(above / 2);
});

test('the status bar keeps its divider where it is, and holds the size grip in its last pane', async ({
  page,
}) => {
  await openMusic(page);
  const widths = async () =>
    (await Promise.all((await panes(page).all()).map(box))).map(({ width }) => Math.round(width));
  const before = await widths();
  await start(page);
  await expect(panes(page).last()).toHaveText('Track: 03:20 m:s');
  expect(await widths()).toEqual(before);
  const [pane, grip, body] = (await Promise.all(
    [
      panes(page).last(),
      music(page).locator('.frame__grip'),
      music(page).locator('.frame__body'),
    ].map(box),
  )) as [Box, Box, Box];
  // The status bar is the foot of the window, and the grip is in the corner of its last pane, clear of its words.
  expect(Math.abs(pane.y + pane.height - (body.y + body.height))).toBeLessThan(1);
  expect(grip.x).toBeGreaterThanOrEqual(pane.x);
  expect(grip.x + grip.width).toBeLessThanOrEqual(pane.x + pane.width + 0.5);
  expect(grip.y).toBeGreaterThanOrEqual(pane.y - 0.5);
  expect(grip.y + grip.height).toBeLessThanOrEqual(pane.y + pane.height + 0.5);
  const words = await panes(page)
    .last()
    .evaluate((node) => {
      const range = document.createRange();
      range.selectNodeContents(node);
      return range.getBoundingClientRect().right;
    });
  expect(words).toBeLessThanOrEqual(grip.x);
});

test('a long status sentence is shown whole, and the window as it opens still does not scroll', async ({
  page,
}) => {
  await openMusic(page);
  await start(page, 3);
  const cut = await status(page).evaluate((node) => node.scrollWidth - node.clientWidth);
  expect(cut).toBe(0);
  // Info stays one key high beside the two lines.
  const [line, info] = [await box(status(page)), await box(key(page, 'Info'))];
  expect(line.height).toBeGreaterThan(info.height + 8);
  expect(info.height).toBe((await box(key(page, 'Pause'))).height);
  for (const part of ['.frame__body', '.music', '.music__deck']) {
    const spare = await music(page)
      .locator(part)
      .evaluate((node) => node.clientHeight - node.scrollHeight);
    expect(spare, part).toBeGreaterThanOrEqual(0);
  }
});

test('a Mute that cannot be used has a box of the face colour and words set into the face, as in 1998', async ({
  page,
}) => {
  await openMusic(page);
  const centre = async () => {
    const { width, height, at } = await pixels(page, mute(page));
    return at(width >> 1, height >> 1);
  };
  /** How many places of the words are as light as the lightest edge: the light under grey words set into the face. */
  const lit = async () => {
    const { width, height, at } = await pixels(page, music(page).locator('.music__mute span'));
    let count = 0;
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++) if (lightness(at(x, y)) === 765) count++;
    return count;
  };
  await expect(mute(page)).toHaveAttribute('aria-disabled', 'true');
  const [off, setIn] = [await centre(), await lit()];
  await start(page);
  await expect(mute(page)).toHaveAttribute('aria-disabled', 'false');
  expect(await centre(), 'the box').not.toBe(off);
  expect(setIn, 'the words').toBeGreaterThan((await lit()) + 4);
});
