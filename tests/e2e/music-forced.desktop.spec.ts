import { expect, test, type Locator, type Page } from '@playwright/test';
import { frame, openSampler } from './helpers.ts';
import {
  key,
  music,
  mute,
  number,
  digits,
  openMusic,
  slider,
  start,
  status,
} from './music-helpers.ts';

/** In high contrast the page has only system colours, and draws no bevels and no background pictures. */
test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ forcedColors: 'active', colorScheme: 'light' });
});

/**
 * How much of each row of a picture of the element is drawn: the share of its pixels that differ from the colour most
 * of them have. Read from a screenshot, because the parts of a slider have no style of their own to read.
 */
async function drawn(page: Page, target: Locator): Promise<number[]> {
  const picture = [...(await target.screenshot())];
  return page.evaluate(async (bytes) => {
    const image = await createImageBitmap(new Blob([new Uint8Array(bytes)], { type: 'image/png' }));
    const canvas = document.createElement('canvas');
    Object.assign(canvas, { width: image.width, height: image.height });
    const context = canvas.getContext('2d');
    context?.drawImage(image, 0, 0);
    const pixels = context?.getImageData(0, 0, image.width, image.height).data ?? [];
    const colour = (at: number) => [pixels[at * 4]!, pixels[at * 4 + 1]!, pixels[at * 4 + 2]!];
    const counts = new Map<string, number>();
    for (let at = 0; at < image.width * image.height; at++) {
      const name = colour(at).join();
      counts.set(name, (counts.get(name) ?? 0) + 1);
    }
    const back = [...counts]
      .sort((a, b) => b[1] - a[1])[0]![0]
      .split(',')
      .map(Number);
    const differs = (at: number) =>
      colour(at).reduce((sum, value, i) => sum + Math.abs(value - back[i]!), 0) > 120;
    return Array.from({ length: image.height }, (_, y) => {
      let count = 0;
      for (let x = 0; x < image.width; x++) if (differs(y * image.width + x)) count++;
      return count / image.width;
    });
  }, picture);
}

test('in high contrast the sliders keep their groove and their thumb', async ({ page }) => {
  const check = async (bar: Locator, name: string) => {
    const rows = await drawn(page, bar);
    // An edge of the groove runs along the whole slider.
    expect(Math.max(...rows), `${name}: groove`).toBeGreaterThan(0.8);
    // Above the groove only the thumb is drawn: something, but not much.
    const top = rows.slice(2, 6);
    expect(Math.max(...top), `${name}: thumb`).toBeGreaterThan(0);
    expect(Math.max(...top), `${name}: thumb`).toBeLessThan(0.2);
  };
  await openMusic(page);
  await start(page);
  await check(slider(page, 'Volume'), 'Volume');
  await openSampler(page);
  await check(frame(page, 'controls').getByRole('slider', { name: 'Sample level' }), 'Sample');
});

/** A picture of the element: the colour at each place, the colour most of it has, and the one after that. */
async function picture(page: Page, target: Locator) {
  const bytes = [...(await target.screenshot())];
  const { width, height, data } = await page.evaluate(async (png) => {
    const image = await createImageBitmap(new Blob([new Uint8Array(png)], { type: 'image/png' }));
    const canvas = document.createElement('canvas');
    Object.assign(canvas, { width: image.width, height: image.height });
    const context = canvas.getContext('2d');
    context?.drawImage(image, 0, 0);
    const pixels = context?.getImageData(0, 0, image.width, image.height).data ?? [];
    return { width: image.width, height: image.height, data: [...pixels] };
  }, bytes);
  const at = (x: number, y: number) =>
    data.slice((y * width + x) * 4, (y * width + x) * 4 + 3).join();
  const counts = new Map<string, number>();
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) counts.set(at(x, y), (counts.get(at(x, y)) ?? 0) + 1);
  const [back = '', ink] = [...counts].sort((a, b) => b[1] - a[1]).map(([colour]) => colour);
  /** How many places inside, two in from the edge, are not the colour most of it has. */
  const marked = () => {
    let count = 0;
    for (let y = 2; y < height - 2; y++)
      for (let x = 2; x < width - 2; x++) if (at(x, y) !== back) count++;
    return count;
  };
  /**
   * How much of the box round what is drawn inside is drawn: words leave most of it empty, while a plate of another
   * colour under them, with words of its own colour, fills it.
   */
  const fill = () => {
    let [left, top, right, bottom, count] = [width, height, -1, -1, 0];
    for (let y = 2; y < height - 2; y++)
      for (let x = 2; x < width - 2; x++)
        if (at(x, y) !== back) {
          [left, top] = [Math.min(left, x), Math.min(top, y)];
          [right, bottom] = [Math.max(right, x), Math.max(bottom, y)];
          count++;
        }
    return count ? count / ((right - left + 1) * (bottom - top + 1)) : 0;
  };
  /** The middle of each side, drawn or not: a line may fall on either of the two outer pixels. */
  const mid = [width >> 1, height >> 1] as const;
  const side = (...places: (readonly [number, number])[]) =>
    places.map(([x, y]) => at(x, y)).find((colour) => colour !== back) ?? back;
  const edges = [
    side([0, mid[1]], [1, mid[1]]),
    side([width - 1, mid[1]], [width - 2, mid[1]]),
    side([mid[0], 0], [mid[0], 1]),
    side([mid[0], height - 1], [mid[0], height - 2]),
  ];
  return { back, ink, edges, marked, fill };
}

test('in high contrast the keys, the readout, the fields and both bars keep their edges', async ({
  page,
}) => {
  await openMusic(page);
  const window = music(page);
  for (const [name, target] of [
    ['a key', key(page, 'Play')],
    ['Info', key(page, 'Info')],
    ['the readout', window.locator('.music__readout')],
    ['Artist', window.locator('#music-artist')],
    ['Track', window.locator('#music-track')],
    ['the status line', status(page)],
    ['a pane', window.locator('.music__pane').first()],
  ] as const) {
    const { back, edges } = await picture(page, target);
    for (const edge of edges) expect(edge, name).not.toBe(back);
  }
});

test('in high contrast an unavailable key, an unavailable Mute and a time not reported are grey', async ({
  page,
}) => {
  // A player that has said where it is, but not that it plays.
  await openMusic(page, { hold: true });
  const ink = async (target: Locator) => (await picture(page, target)).ink;
  const sign = (name: string) => key(page, name).locator('.music__sign');
  const words = music(page).locator('.music__mute span');
  const muteOff = await ink(words);
  expect(await ink(sign('Pause')), 'Pause before anything plays').not.toBe(await ink(sign('Play')));
  await key(page, 'Play').click();
  await expect(status(page)).toHaveText(/^Loading/);
  await expect(mute(page)).toHaveAttribute('aria-disabled', 'false');
  expect(await ink(words), 'Mute').not.toBe(muteOff);
  await expect(number(page)).toHaveAttribute('data-soft', '');
  await expect(digits(page)).not.toHaveAttribute('data-soft');
  expect(await ink(number(page)), 'a song not reported').not.toBe(await ink(digits(page)));
});

test('in high contrast the open menu, its edge and the item under the keyboard are shown', async ({
  page,
}) => {
  await openMusic(page);
  const heading = (name: string) =>
    music(page).getByRole('menubar').getByRole('menuitem', { name, exact: true });
  const closed = (await picture(page, heading('View'))).back;
  await heading('View').focus();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  const menu = music(page).getByRole('menu', { name: 'View' });
  await expect(menu.getByRole('menuitemradio', { name: 'Track Time Remaining' })).toBeFocused();
  // Drawn as a selection, with its words still to be seen on it.
  const open = await picture(page, heading('View'));
  expect(open.back, 'the open heading').not.toBe(closed);
  expect(open.marked(), 'the words of the open heading').toBeGreaterThan(20);
  expect(open.fill(), 'the words of the open heading').toBeLessThan(0.7);
  const { back, edges } = await picture(page, menu);
  for (const edge of edges) expect(edge, 'the edge of the menu').not.toBe(back);
  const item = (name: string) => picture(page, menu.getByRole('menuitemradio', { name }));
  const under = await item('Track Time Remaining');
  expect(under.back, 'the item under the keyboard').not.toBe(
    (await item('Disc Time Remaining')).back,
  );
  // In the system's colours of a selection, as the open heading is.
  expect(under.back, 'the item under the keyboard').toBe(open.back);
  expect(under.marked(), 'its words').toBeGreaterThan(40);
  expect(under.fill(), 'its words').toBeLessThan(0.7);
});

test('in high contrast the Mute box keeps its edge and shows its tick', async ({ page }) => {
  await openMusic(page);
  await start(page);
  const box = mute(page);
  await expect(box).not.toBeChecked();
  const off = await picture(page, box);
  for (const edge of off.edges) expect(edge, 'the edge of the box').not.toBe(off.back);
  await box.click();
  await expect(box).toBeChecked();
  const on = await picture(page, box);
  expect(on.marked(), 'the tick').toBeGreaterThan(off.marked() + 4);
});
