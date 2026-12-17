import { expect, test, type Page } from '@playwright/test';
import { box, control } from './helpers.ts';
import { hook, key, music, mute, openMusic, panes, start, status } from './music-helpers.ts';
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

/** Whether the computer has Tahoma: a word measures otherwise in it than in the font that stands in for it. */
const hasTahoma = (page: Page) =>
  page.evaluate(() => {
    const pen = document.createElement('canvas').getContext('2d')!;
    const width = (font: string) => {
      pen.font = font;
      return pen.measureText('Running Up That Hill').width;
    };
    return width('12px Tahoma, monospace') !== width('12px monospace');
  });

/** Uses a far wider font for the whole page, as a computer without Tahoma may draw it. */
const widen = (page: Page) =>
  page.addInitScript(() => {
    addEventListener('DOMContentLoaded', () =>
      document.documentElement.style.setProperty('--font-ui', 'Verdana, "DejaVu Sans", sans-serif'),
    );
  });

// The site's own font, and a far wider one in its place, as a computer without Tahoma may draw it.
for (const font of [false, true]) {
  test(`a long status sentence takes two lines at most, is whole under the pointer, and the window as it opens does not scroll${font ? ', in a wider font' : ''}`, async ({
    page,
  }) => {
    if (font) await widen(page);
    await openMusic(page);
    await start(page, 3);
    const said = status(page).locator('.music__said');
    const sentence = await said.textContent();
    await expect(said).toHaveAttribute('title', sentence!);
    const { cut, lines, hidden } = await said.evaluate((node) => ({
      cut: node.scrollWidth - node.clientWidth,
      lines: node.clientHeight / parseFloat(getComputedStyle(node).lineHeight),
      hidden: node.scrollHeight - node.clientHeight,
    }));
    expect(cut).toBe(0);
    expect(lines).toBeLessThanOrEqual(2);
    // In the wider font the sentence needs a third line, which the ellipsis stands for; in the site's own font, where
    // the computer has it, the whole sentence is seen.
    if (font) expect(hidden).toBeGreaterThan(0);
    else if (await hasTahoma(page)) expect(hidden).toBe(0);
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
}

test('a Mute that cannot be used has a box of the face colour and words set into the face, as in 1998', async ({
  page,
}) => {
  await openMusic(page);
  const centre = async () => {
    const { width, height, at } = await pixels(page, mute(page));
    return at(width >> 1, height >> 1);
  };
  /**
   * How many places of the words are lighter than the face: the light under grey words set into the face. Measured
   * against the face, not as pure white, since a light line one pixel wide is blended at its sides.
   */
  const lit = async () => {
    const { width, height, at } = await pixels(page, music(page).locator('.music__mute span'));
    const face = lightness(at(0, 0));
    let count = 0;
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++) if (lightness(at(x, y)) > face + 60) count++;
    return count;
  };
  await expect(mute(page)).toHaveAttribute('aria-disabled', 'true');
  const [off, setIn] = [await centre(), await lit()];
  await start(page);
  await expect(mute(page)).toHaveAttribute('aria-disabled', 'false');
  expect(await centre(), 'the box').not.toBe(off);
  expect(setIn, 'the words').toBeGreaterThan((await lit()) + 4);
});

test('a song that cannot play says why within the two lines, though its title is long and the font wide', async ({
  page,
}) => {
  await widen(page);
  await openMusic(page);
  await start(page, 3);
  await hook(page, 'fail', 150);
  const said = status(page).locator('.music__said');
  await expect(said).toHaveText(/^Cannot play here \(not allowed on other sites\): /);
  // The end of the reason lies inside the two lines that are shown; what is cut is of the title only.
  const { reasonBottom, shownBottom, hidden } = await said.evaluate((node) => {
    const text = node.firstChild!;
    const range = document.createRange();
    const end = text.textContent!.indexOf(':') + 1;
    range.setStart(text, end - 1);
    range.setEnd(text, end);
    return {
      reasonBottom: range.getBoundingClientRect().bottom,
      shownBottom: node.getBoundingClientRect().bottom,
      hidden: node.scrollHeight - node.clientHeight,
    };
  });
  expect(hidden).toBeGreaterThan(0);
  expect(reasonBottom).toBeLessThanOrEqual(shownBottom);
});
