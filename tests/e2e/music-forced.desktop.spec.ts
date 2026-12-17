import { expect, test, type Locator, type Page } from '@playwright/test';
import { box, frame, openSampler } from './helpers.ts';
import { contrast, pixels } from './pictures.ts';
import {
  digits,
  field,
  key,
  music,
  mute,
  number,
  openMusic,
  slider,
  start,
  status,
  track,
} from './music-helpers.ts';

/** In high contrast the page has only system colours, and draws no bevels and no background pictures. */
test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ forcedColors: 'active', colorScheme: 'light' });
});

/**
 * How much of each row of a picture of the element is drawn: the share of its pixels that differ from the colour most
 * of them have.
 */
async function drawn(page: Page, target: Locator): Promise<number[]> {
  const { width, height, at } = await pixels(page, target);
  const counts = new Map<string, number>();
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) counts.set(at(x, y), (counts.get(at(x, y)) ?? 0) + 1);
  const back = ([...counts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? '').split(',').map(Number);
  const differs = (x: number, y: number) =>
    at(x, y)
      .split(',')
      .reduce((sum, value, i) => sum + Math.abs(Number(value) - back[i]!), 0) > 120;
  return Array.from({ length: height }, (_, y) => {
    let count = 0;
    for (let x = 0; x < width; x++) if (differs(x, y)) count++;
    return count / width;
  });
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
  const { width, height, at } = await pixels(page, target);
  const counts = new Map<string, number>();
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) counts.set(at(x, y), (counts.get(at(x, y)) ?? 0) + 1);
  const [back = '', ink] = [...counts].sort((a, b) => b[1] - a[1]).map(([colour]) => colour);
  /** How many places inside, two in from the edge, are not the colour most of it has: all, or those in some columns. */
  const marked = (from = 2, to = width - 2) => {
    let count = 0;
    for (let y = 2; y < height - 2; y++)
      for (let x = Math.max(from, 2); x < Math.min(to, width - 2); x++)
        if (at(x, y) !== back) count++;
    return count;
  };
  /**
   * The contrast with the colour most of it has of what stands out most inside, two in from the edge, where words are
   * and edges are not. A colour drawn only once may be a blend at the side of a letter, so it does not count.
   */
  const strongest = () => {
    const inside = new Map<string, number>();
    for (let y = 2; y < height - 2; y++)
      for (let x = 2; x < width - 2; x++) inside.set(at(x, y), (inside.get(at(x, y)) ?? 0) + 1);
    return [...inside]
      .filter(([colour, count]) => colour !== back && count > 1)
      .reduce((most, [colour]) => Math.max(most, contrast(colour, back)), 1);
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
  return { width, back, ink, edges, marked, fill, strongest };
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
  /**
   * Grey words stand out less than words in the colour of text. Measured by the colour that stands out most, the
   * letters themselves, since the colours at their sides can be the same for both however the font is smoothed.
   */
  const strength = async (target: Locator) => (await picture(page, target)).strongest();
  const sign = (name: string) => key(page, name).locator('.music__sign');
  const words = music(page).locator('.music__mute span');
  const muteOff = await strength(words);
  expect(await ink(sign('Pause')), 'Pause before anything plays').not.toBe(await ink(sign('Play')));
  await key(page, 'Play').click();
  await expect(status(page)).toHaveText(/^Loading/);
  await expect(mute(page)).toHaveAttribute('aria-disabled', 'false');
  expect(await strength(words), 'Mute').toBeGreaterThan(muteOff + 2);
  await expect(number(page)).toHaveAttribute('data-soft', '');
  await expect(digits(page)).not.toHaveAttribute('data-soft');
  expect(await strength(digits(page)), 'a song not reported').toBeGreaterThan(
    (await strength(number(page))) + 2,
  );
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
  // A plate under the words fills the box round them; words alone leave some of it empty, in any font.
  expect(open.fill(), 'the words of the open heading').toBeLessThan(0.9);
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
  expect(under.fill(), 'its words').toBeLessThan(0.9);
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

test('in high contrast the Track list keeps the key of its arrow, unlike a field that is only read', async ({
  page,
}) => {
  await openMusic(page);
  const size = (await box(key(page, 'Pause'))).height;
  const end = async (target: Locator) => {
    const shown = await picture(page, target);
    return shown.marked(shown.width - size, shown.width - 2);
  };
  const [list, artist] = [await end(track(page)), await end(field(page, 'Artist'))];
  // The arrow alone is some 20 places; with the edge of its key, several times that.
  expect(list, 'the right end of Track').toBeGreaterThan(artist + 48);
});

test('in high contrast, light or dark, the words of the open heading and of the item under the keyboard can be read', async ({
  page,
}) => {
  await openMusic(page);
  const heading = music(page).getByRole('menubar').getByRole('menuitem', { name: 'View' });
  const item = music(page).getByRole('menuitemradio', { name: 'Track Time Elapsed' });
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ forcedColors: 'active', colorScheme });
    await heading.focus();
    await page.keyboard.press('ArrowDown');
    await expect(item).toBeFocused();
    expect(
      (await picture(page, heading)).strongest(),
      `${colorScheme}: the heading`,
    ).toBeGreaterThan(4.5);
    expect((await picture(page, item)).strongest(), `${colorScheme}: the item`).toBeGreaterThan(
      4.5,
    );
    await page.keyboard.press('Escape');
  }
});

test('in high contrast a radio button that is on shows its dot', async ({ page }) => {
  await page.goto('./?wake');
  await openSampler(page);
  const radio = (name: string) =>
    picture(page, frame(page, 'controls').getByRole('radio', { name }));
  const [on, off] = [await radio('Tile'), await radio('Centre')];
  expect(on.marked(), 'the dot').toBeGreaterThan(off.marked() + 4);
});
