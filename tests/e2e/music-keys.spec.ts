import { expect, test, type Page } from '@playwright/test';
import { box, control } from './helpers.ts';
import { lightness, pixels } from './pictures.ts';
import {
  funcs,
  hook,
  key,
  music,
  openMusic,
  players,
  playing,
  resize,
  shows,
  start,
  status,
  track,
  tracks,
} from './music-helpers.ts';

const [, second, , fourth] = tracks;
const path = (index: number) => `/embed/${tracks[index]!.youtube}`;
const focused = (page: Page) => page.locator(':focus');

test('Tab goes through the deck in the order it is read, and shows where it is', async ({
  page,
}) => {
  await openMusic(page);
  await music(page).getByRole('menuitem', { name: 'Disc', exact: true }).focus();
  const order = [
    'Disc',
    'Track Time Elapsed',
    'Play',
    'Pause',
    'Stop',
    'Previous Track',
    'Skip Backwards (10 seconds)',
    'Skip Forwards (10 seconds)',
    'Next Track',
    'Artist:',
    'Title:',
    'Track:',
    'Volume',
    'Mute',
    'Info',
  ];
  for (const [at, name] of order.entries()) {
    if (at) await page.keyboard.press('Tab');
    await expect(focused(page)).toHaveAccessibleName(name);
    // A check box shows the keyboard around its words, as in 1998.
    const outline = await focused(page).evaluate((node) => {
      const drawn = node.matches('[type="checkbox"]') ? node.nextElementSibling : node;
      return drawn ? getComputedStyle(drawn).outlineStyle : '';
    });
    expect(outline, name).toBe('dotted');
  }
});

test('a Track choice cues the song while stopped, and quick choices while playing add up to one load', async ({
  page,
}) => {
  const built: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes('/embed/')) built.push(new URL(request.url()).pathname);
  });
  await openMusic(page);
  await track(page).selectOption('2');
  await shows(page, 2, false);
  await page.waitForTimeout(500);
  expect(players(page)).toEqual([]);
  await expect(status(page)).toHaveText('Ready');
  await key(page, 'Play').click();
  await expect(status(page)).toHaveText(playing(2));
  // As arrow keys on a closed list do on some systems: a change at every step.
  for (const index of ['3', '0', '1']) await track(page).selectOption(index);
  await shows(page, 1, false);
  await expect.poll(() => players(page)).toEqual([path(1)]);
  await expect(status(page)).toHaveText(playing(1));
  await page.waitForTimeout(500);
  expect(built).toEqual([path(2), path(1)]);
  // Away and back to the song that plays before the choice settles: nothing loads, nothing is asked.
  for (const index of ['3', '1']) await track(page).selectOption(index);
  await page.waitForTimeout(600);
  expect(built).toEqual([path(2), path(1)]);
  expect(await funcs(page)).toEqual([]);
  await shows(page, 1, true);
});

test('when the player moves on by itself, the keyboard stays where it is', async ({ page }) => {
  await openMusic(page);
  await start(page);
  await track(page).focus();
  await hook(page, 'moveOn', second!.youtube);
  await shows(page, 1, true);
  await expect(track(page)).toBeFocused();
  await key(page, 'Info').focus();
  await hook(page, 'moveOn', fourth!.youtube);
  await shows(page, 3, true);
  await expect(key(page, 'Info')).toBeFocused();
});

test('Info is the only place that says where the songs play', async ({ page }) => {
  await openMusic(page);
  const info = key(page, 'Info');
  const panel = music(page).locator('#music-info');
  await expect(info).toHaveAttribute('aria-expanded', 'false');
  await expect(panel).toBeHidden();
  expect(await panel.evaluate((node) => node.childNodes.length)).toBe(0);
  await start(page);
  await info.click();
  await expect(info).toHaveAttribute('aria-expanded', 'true');
  await expect(panel).toBeVisible();
  await expect(panel).toContainText('YouTube’s player, hidden in this window');
  await expect(panel).toContainText('loads only when you press Play.');
  await expect(info).toBeFocused();
  const outside = await music(page).evaluate((node) => {
    const copy = node.cloneNode(true) as HTMLElement;
    copy.querySelector('#music-info')?.remove();
    return copy.textContent ?? '';
  });
  expect(outside).not.toMatch(/youtube/i);
  await page.waitForTimeout(500);
  await expect(status(page)).toHaveText(playing(0));
  await info.click();
  await expect(panel).toBeHidden();
});

test('the keys sit beside the readout, or under it on a phone, and the fields take the width', async ({
  page,
}, info) => {
  await openMusic(page);
  const parts = async () => {
    const [deck, shown, keys, artist] = await Promise.all(
      ['.music__deck', '.music__readout', '.music__keys', '#music-artist'].map((part) =>
        box(music(page).locator(part)),
      ),
    );
    return { deck: deck!, shown: shown!, keys: keys!, artist: artist! };
  };
  /** The fields reach across the deck to its right edge, less its padding. */
  const wide = async (size: string) => {
    const { deck, artist } = await parts();
    expect(deck.x + deck.width - (artist.x + artist.width), size).toBeLessThanOrEqual(12);
  };
  const beside = async (size: string) => {
    const { shown, keys } = await parts();
    expect(keys.x, size).toBeGreaterThanOrEqual(shown.x + shown.width);
    expect(Math.round(keys.y), size).toBe(Math.round(shown.y));
    await wide(size);
  };
  const under = async (size: string) => {
    const { deck, shown, keys } = await parts();
    expect(keys.y, size).toBeGreaterThanOrEqual(shown.y + shown.height);
    expect(shown.width, size).toBeGreaterThan(deck.width - 30);
    expect(keys.width, size).toBeGreaterThan(deck.width - 30);
    await wide(size);
  };
  if (info.project.name === 'mobile') {
    // Upright, the keys are under the readout.
    await under('390x844');
    // On its side, maximised, the phone has room for the keys beside the readout, and the fields beside both.
    await page.setViewportSize({ width: 844, height: 390 });
    await control(music(page), 'Maximise').tap();
    await expect.poll(async () => (await parts()).deck.width).toBeGreaterThan(800);
    const { shown, keys, artist } = await parts();
    expect(keys.x).toBeGreaterThanOrEqual(shown.x + shown.width);
    expect(artist.x).toBeGreaterThan(keys.x + keys.width);
    expect(artist.y).toBeLessThan(shown.y + shown.height);
    await control(music(page), 'Restore').tap();
    await page.setViewportSize({ width: 320, height: 568 });
    await expect.poll(async () => (await parts()).deck.width).toBeLessThan(330);
    await under('320x568');
  } else {
    await beside('as it opens');
    await control(music(page), 'Maximise').click();
    await expect.poll(async () => (await parts()).deck.width).toBeGreaterThan(1200);
    await beside('maximised');
    await control(music(page), 'Restore').click();
    // Narrower than the readout and the keys side by side.
    await resize(page, 260, 400);
    await expect.poll(async () => (await parts()).deck.width).toBeLessThan(260);
    await under('260 wide');
  }
});

test('a Track choice loads 300 ms after the last choice, not the first', async ({ page }) => {
  const built: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes('/embed/')) built.push(new URL(request.url()).pathname);
  });
  await openMusic(page);
  await start(page);
  // Spread over more than 300 ms, each one before the last has settled.
  for (const index of ['1', '2', '3']) {
    await track(page).selectOption(index);
    await page.waitForTimeout(150);
  }
  await expect.poll(() => players(page)).toEqual([path(3)]);
  await page.waitForTimeout(500);
  expect(built).toEqual([path(0), path(3)]);
});

test('a long song title in the Track list stops short of the song’s number', async ({ page }) => {
  await openMusic(page);
  const longest = tracks.reduce(
    (most, { title }, index) => (title.length > tracks[most]!.title.length ? index : most),
    0,
  );
  await track(page).selectOption(String(longest));
  const { room, words, gap } = await music(page)
    .locator('.music__pick')
    .evaluate((pick) => {
      const list = pick.querySelector('select')!;
      const style = getComputedStyle(list);
      const end = list.getBoundingClientRect().right - parseFloat(style.paddingRight);
      const range = document.createRange();
      range.selectNodeContents(pick.querySelector('.music__badge')!);
      const context = document.createElement('canvas').getContext('2d')!;
      context.font = style.font;
      return {
        room: end - list.getBoundingClientRect().left - parseFloat(style.paddingLeft),
        words: context.measureText(list.selectedOptions[0]?.textContent ?? '').width,
        gap: range.getBoundingClientRect().left - end,
      };
    });
  // The title is longer than the room for it, so it is cut where that room ends: well before the number.
  expect(words).toBeGreaterThan(room);
  expect(gap).toBeGreaterThanOrEqual(4);
});

test('the arrow of the Track list sits on a raised key, as in 1998, and grows with the keys', async ({
  page,
}) => {
  await openMusic(page);
  const { width, height, at } = await pixels(page, track(page));
  // The key fills the right end of the list, inside its sunken edge: as wide as a key is high, less that edge.
  const size = (await box(key(page, 'Pause'))).height;
  const [middle, face] = [width - size / 2, at(width - size + 6, height >> 1)];
  expect(lightness(at(middle, 2)), 'its top edge').toBeGreaterThan(lightness(face));
  expect(lightness(at(middle, height - 3)), 'its bottom edge').toBeLessThan(lightness(face));
  // The widest row of the arrow, inside the edge of its key: a third as wide as the key is high.
  let arrow = 0;
  for (let y = 4; y < height - 4; y++) {
    let row = 0;
    for (let x = width - size + 4; x < width - 4; x++) if (lightness(at(x, y)) < 150) row++;
    arrow = Math.max(arrow, row);
  }
  expect(arrow).toBeGreaterThanOrEqual(size / 3);
});
