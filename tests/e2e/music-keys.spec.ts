import { expect, test, type Page } from '@playwright/test';
import { box, control } from './helpers.ts';
import {
  funcs,
  hook,
  key,
  music,
  openMusic,
  players,
  playing,
  resize,
  song,
  start,
  status,
  tracks,
} from './music-helpers.ts';

const [first, second, third, fourth] = tracks;
const focused = (page: Page) => page.locator(':focus');
const rows = (page: Page) => music(page).locator('.music__track');

test('Tab goes through the deck in the order it is read, and shows where it is', async ({
  page,
}) => {
  await openMusic(page);
  await key(page, 'Time left').focus();
  const order = [
    'Time left',
    'Position',
    'Previous song',
    'Play',
    'Pause',
    'Stop',
    'Next song',
    'Repeat',
    'Mute',
    'Volume',
    `${first!.title}, ${first!.artist}`,
    'Info',
  ];
  for (const [at, name] of order.entries()) {
    if (at) await page.keyboard.press('Tab');
    await expect(focused(page)).toHaveAccessibleName(name);
    expect(await focused(page).evaluate((node) => getComputedStyle(node).outlineStyle), name).toBe(
      'dotted',
    );
  }
});

test('the list is one stop for Tab, and its keys move without playing', async ({ page }) => {
  await openMusic(page);
  await expect(music(page).locator('.music__track[tabindex="0"]')).toHaveCount(1);
  await song(page, first!.title).focus();
  for (const [press, title] of [
    ['ArrowDown', second],
    ['ArrowUp', first],
    ['End', fourth],
    ['Home', first],
    ['ArrowDown', second],
  ] as const) {
    await page.keyboard.press(press);
    await expect(song(page, title!.title)).toBeFocused();
  }
  await expect(music(page).locator('iframe')).toHaveCount(0);
  await page.keyboard.press('Enter');
  await expect(status(page)).toHaveText(playing(1));
  await expect(song(page, second!.title)).toBeFocused();
  // Pressing the song that plays asks nothing.
  await page.keyboard.press('Enter');
  await page.waitForTimeout(400);
  expect(await funcs(page)).toEqual([]);
  expect(players(page)).toEqual([`/embed/${second!.youtube}`]);
  // Pressing it while it is paused plays it on.
  await key(page, 'Pause').click();
  await expect(status(page)).toHaveText('Paused');
  await song(page, second!.title).focus();
  await page.keyboard.press('Space');
  await expect.poll(() => funcs(page)).toEqual(['pauseVideo', 'playVideo']);
  await expect(status(page)).toHaveText(playing(1));
});

test('when the player moves on by itself, the keyboard stays where it is', async ({ page }) => {
  await openMusic(page);
  await start(page);
  await song(page, third!.title).focus();
  await hook(page, 'moveOn', second!.youtube);
  await expect(song(page, second!.title)).toHaveAttribute('aria-current', 'true');
  await expect(song(page, third!.title)).toBeFocused();
  await expect(rows(page).nth(2)).toHaveAttribute('tabindex', '0');
  // With the keyboard outside the list, the list's stop follows the song.
  await key(page, 'Info').focus();
  await hook(page, 'moveOn', fourth!.youtube);
  await expect(song(page, fourth!.title)).toHaveAttribute('aria-current', 'true');
  await expect(rows(page).nth(3)).toHaveAttribute('tabindex', '0');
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

test('the deck takes one column, two side by side, or stacks, by the room it has', async ({
  page,
}, info) => {
  await openMusic(page);
  const parts = async () => {
    const [deck, shown, keys, songs] = await Promise.all(
      ['.music__deck', '.music__display', '.music__keys', '.music__songs'].map((part) =>
        box(music(page).locator(part)),
      ),
    );
    return { deck: deck!, shown: shown!, keys: keys!, songs: songs! };
  };
  const oneColumn = async (size: string) => {
    const { deck, shown, keys, songs } = await parts();
    expect(Math.round(shown.width), size).toBe(Math.round(deck.width));
    expect(songs.y, size).toBeGreaterThan(keys.y + keys.height - 1);
    expect(Math.round(songs.x), size).toBe(Math.round(shown.x));
  };
  const twoColumns = async (size: string) => {
    const { shown, songs } = await parts();
    expect(songs.x, size).toBeGreaterThanOrEqual(shown.x + shown.width);
    expect(Math.round(songs.y), size).toBe(Math.round(shown.y));
  };
  if (info.project.name === 'mobile') {
    await oneColumn('390x844');
    await page.setViewportSize({ width: 844, height: 390 });
    await expect.poll(async () => (await parts()).songs.x > (await parts()).shown.x).toBe(true);
    await twoColumns('844x390');
    await page.setViewportSize({ width: 320, height: 568 });
    await expect.poll(async () => (await parts()).shown.width).toBeLessThan(300);
    await oneColumn('320x568');
  } else {
    await oneColumn('1280x800');
    // Maximised, the window is tall: one column still, and the list takes the height.
    await control(music(page), 'Maximise').click();
    await expect.poll(async () => (await parts()).deck.width).toBeGreaterThan(1200);
    await oneColumn('maximised');
    await control(music(page), 'Restore').click();
    await resize(page, 900, 330);
    await expect.poll(async () => (await parts()).songs.x > (await parts()).shown.x).toBe(true);
    await twoColumns('900x330');
  }
});
