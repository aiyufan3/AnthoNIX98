import { expect, test, type Page } from '@playwright/test';
import { box, control } from './helpers.ts';
import {
  choose,
  digits,
  hook,
  key,
  music,
  mute,
  openMusic,
  panes,
  players,
  slider,
  start,
  status,
  title,
  tracks,
} from './music-helpers.ts';

const [first, second, third, fourth] = tracks;
const heading = (page: Page, name: string) =>
  music(page).getByRole('menubar').getByRole('menuitem', { name, exact: true });
const menu = (page: Page, name: string) => music(page).getByRole('menu', { name });
const radio = (page: Page, name: string) => music(page).getByRole('menuitemradio', { name });
const focused = (page: Page) => page.locator(':focus');

test('the menu bar is one stop for Tab, and the arrow keys open and move through its menus', async ({
  page,
}) => {
  await openMusic(page);
  const names = ['Disc', 'View', 'Options', 'Help'];
  await expect(music(page).getByRole('menubar', { name: 'Menu' })).toBeVisible();
  await expect(music(page).getByRole('menubar').getByRole('menuitem')).toHaveText(names);
  await heading(page, 'Disc').focus();
  for (const [press, name] of [
    ['ArrowRight', 'View'],
    ['ArrowRight', 'Options'],
    ['ArrowRight', 'Help'],
    ['ArrowRight', 'Disc'],
    ['ArrowLeft', 'Help'],
    ['Home', 'Disc'],
    ['End', 'Help'],
    ['ArrowLeft', 'Options'],
    ['ArrowLeft', 'View'],
  ] as const) {
    await page.keyboard.press(press);
    await expect(heading(page, name)).toBeFocused();
  }
  await expect(music(page).locator('.music__heading[tabindex="0"]')).toHaveCount(1);
  await expect(heading(page, 'View')).toHaveAttribute('tabindex', '0');
  await page.keyboard.press('ArrowDown');
  await expect(heading(page, 'View')).toHaveAttribute('aria-expanded', 'true');
  await expect(menu(page, 'View')).toBeVisible();
  await expect(menu(page, 'View').getByRole('separator')).toHaveCount(1);
  await expect(radio(page, 'Track Time Elapsed')).toBeFocused();
  await expect(radio(page, 'Track Time Elapsed')).toHaveAttribute('aria-checked', 'true');
  await page.keyboard.press('ArrowDown');
  await expect(radio(page, 'Track Time Remaining')).toBeFocused();
  // Sideways from an open menu opens the next one.
  await page.keyboard.press('ArrowRight');
  await expect(menu(page, 'View')).toBeHidden();
  await expect(heading(page, 'View')).toHaveAttribute('aria-expanded', 'false');
  await expect(menu(page, 'Options')).toBeVisible();
  await expect(focused(page)).toHaveAccessibleName('Continuous Play');
  await expect(focused(page)).toHaveAttribute('role', 'menuitemcheckbox');
  await page.keyboard.press('Escape');
  await expect(menu(page, 'Options')).toBeHidden();
  await expect(heading(page, 'Options')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(focused(page)).toHaveAccessibleName('Continuous Play');
  await page.keyboard.press('Tab');
  await expect(menu(page, 'Options')).toBeHidden();
  await expect(key(page, 'Track Time Elapsed')).toBeFocused();
  // A press on the deck closes a menu opened with the mouse.
  await heading(page, 'Help').click();
  await expect(menu(page, 'Help')).toBeVisible();
  await heading(page, 'Disc').hover();
  await expect(menu(page, 'Disc')).toBeVisible();
  await expect(menu(page, 'Help')).toBeHidden();
  await music(page)
    .locator('.music__deck')
    .click({ position: { x: 4, y: 120 } });
  await expect(menu(page, 'Disc')).toBeHidden();
});

test('View chooses what the readout counts, and the times of the round wait for every length', async ({
  page,
}) => {
  await openMusic(page, { durations: { [first!.youtube]: 291 } });
  await start(page);
  await key(page, 'Pause').click();
  await expect(status(page)).toHaveText('Paused');
  await hook(page, 'tick', 83, 291);
  await choose(page, 'View', 'Disc Time Remaining');
  await expect(key(page, 'Disc Time Remaining')).toBeVisible();
  await expect(digits(page)).toHaveText('--:--');
  await expect(digits(page)).toHaveAttribute('data-soft', '');
  await expect(panes(page)).toHaveText(['Total Play: --:-- m:s', 'Track: 04:51 m:s']);
  // Plain text, not read out at every change.
  for (const pane of await panes(page).all()) {
    expect(await pane.getAttribute('role')).toBeNull();
    expect(await pane.getAttribute('aria-live')).toBeNull();
  }
  for (const song of [second, third]) await hook(page, 'moveOn', song!.youtube);
  await expect(panes(page).first()).toHaveText('Total Play: --:-- m:s');
  await expect(digits(page)).toHaveText('--:--');
  // The last song of the round: every length is known now.
  await hook(page, 'moveOn', fourth!.youtube);
  await hook(page, 'report', { currentTime: 50, playerState: 2 });
  await expect(panes(page)).toHaveText(['Total Play: 14:51 m:s', 'Track: 03:20 m:s']);
  await expect(digits(page)).toHaveText('-02:30');
  await expect(digits(page)).not.toHaveAttribute('data-soft');
  // On the second song, the rest of the round is the rest of it and the two after it.
  await hook(page, 'moveOn', second!.youtube);
  await hook(page, 'report', { currentTime: 20, playerState: 2 });
  await expect(digits(page)).toHaveText('-09:40');
  await music(page).getByRole('menuitem', { name: 'View', exact: true }).click();
  await expect(radio(page, 'Disc Time Remaining')).toHaveAttribute('aria-checked', 'true');
  await expect(radio(page, 'Track Time Elapsed')).toHaveAttribute('aria-checked', 'false');
  await radio(page, 'Track Time Remaining').click();
  await expect(digits(page)).toHaveText('-03:00');
  // The readout itself steps on to the next mode.
  await key(page, 'Track Time Remaining').click();
  await expect(key(page, 'Disc Time Remaining')).toBeVisible();
  await key(page, 'Disc Time Remaining').click();
  await expect(digits(page)).toHaveText('00:20');
});

test('Volume Control gives the slider the keyboard, About opens Info, and Exit closes the window', async ({
  page,
}) => {
  await openMusic(page);
  await choose(page, 'View', 'Volume Control');
  await expect(slider(page, 'Volume')).toBeFocused();
  await choose(page, 'Help', `About ${title}`);
  const info = key(page, 'Info');
  await expect(info).toHaveAttribute('aria-expanded', 'true');
  await expect(music(page).locator('#music-info')).toBeVisible();
  await expect(info).toBeFocused();
  await start(page);
  await choose(page, 'Disc', 'Exit');
  await expect(music(page)).toHaveCount(0);
  await expect.poll(() => players(page).length).toBe(0);
});

test('where the device sets the loudness itself, Volume Control goes to Mute', async ({ page }) => {
  await page.addInitScript(() => {
    const { get } = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'volume') ?? {};
    Object.defineProperty(HTMLMediaElement.prototype, 'volume', {
      configurable: true,
      get,
      set() {},
    });
  });
  await openMusic(page);
  await choose(page, 'View', 'Volume Control');
  await expect(mute(page)).toBeFocused();
  await control(music(page), 'Close').click();
});

test('only the item that is on draws its mark', async ({ page }) => {
  await openMusic(page);
  const marked = (name: string) => menu(page, name).locator('.menu__item:has(.menu__sign)');
  await heading(page, 'View').click();
  await expect(marked('View')).toHaveCount(1);
  await expect(marked('View')).toHaveAccessibleName('Track Time Elapsed');
  await radio(page, 'Disc Time Remaining').click();
  await heading(page, 'View').click();
  await expect(marked('View')).toHaveCount(1);
  await expect(marked('View')).toHaveAccessibleName('Disc Time Remaining');
  await page.keyboard.press('Escape');
  const continuous = music(page).getByRole('menuitemcheckbox', { name: 'Continuous Play' });
  await heading(page, 'Options').click();
  await expect(continuous).toHaveAttribute('aria-checked', 'false');
  await expect(marked('Options')).toHaveCount(0);
  await continuous.click();
  await heading(page, 'Options').click();
  await expect(continuous).toHaveAttribute('aria-checked', 'true');
  await expect(marked('Options')).toHaveCount(1);
});

test('every menu starts its words at one place, in rows no taller than a key, with no shadow', async ({
  page,
}) => {
  await openMusic(page);
  const tall = (await box(key(page, 'Pause'))).height;
  const starts = new Set<number>();
  for (const name of ['Disc', 'View', 'Options', 'Help']) {
    const corner = async () => {
      const { x, y, width, height } = await box(menu(page, name));
      return { x: x + width, y: y + height - 4, width: 2, height: 2 };
    };
    await heading(page, name).click();
    const beside = await corner();
    const open = await page.screenshot({ clip: beside });
    for (const item of await menu(page, name).locator('.menu__item').all()) {
      expect((await box(item)).height, name).toBeLessThanOrEqual(tall);
      starts.add(
        await item.evaluate((node) => {
          const words = [...node.childNodes].find((child) => child.nodeType === Node.TEXT_NODE);
          const range = document.createRange();
          if (words) range.selectNodeContents(words);
          return Math.round(range.getBoundingClientRect().left - node.getBoundingClientRect().left);
        }),
      );
    }
    await page.keyboard.press('Escape');
    await expect(menu(page, name)).toBeHidden();
    expect(open.equals(await page.screenshot({ clip: beside })), `${name}: a shadow`).toBe(true);
  }
  expect([...starts]).toHaveLength(1);
});

test('on a narrow screen every menu stays inside the window', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await openMusic(page);
  const window = await box(music(page).locator('.music'));
  for (const name of ['Disc', 'View', 'Options', 'Help']) {
    await heading(page, name).click();
    const { x, width } = await box(menu(page, name));
    expect(x, name).toBeGreaterThanOrEqual(window.x - 0.5);
    expect(x + width, name).toBeLessThanOrEqual(window.x + window.width + 0.5);
    const sideways = await music(page).evaluate((node) =>
      ['.frame__body', '.music', '.music__deck'].map((part) => {
        const scroller = node.querySelector(part) ?? node;
        return scroller.scrollWidth - scroller.clientWidth;
      }),
    );
    expect(sideways, name).toEqual([0, 0, 0]);
    await page.keyboard.press('Escape');
  }
});

test('stopped, the times left are lengths the player reported, or dashes', async ({ page }) => {
  await openMusic(page);
  const shows = async (text: string, lit: boolean) => {
    await expect(digits(page)).toHaveText(text);
    if (lit) await expect(digits(page)).not.toHaveAttribute('data-soft');
    else await expect(digits(page)).toHaveAttribute('data-soft', '');
  };
  await choose(page, 'View', 'Track Time Remaining');
  await shows('--:--', false);
  await start(page);
  await hook(page, 'tick', 120, 200);
  await key(page, 'Stop').click();
  await expect(status(page)).toHaveText('Stopped');
  await shows('-03:20', true);
  // Only one song of the round has said how long it is.
  await choose(page, 'View', 'Disc Time Remaining');
  await shows('--:--', false);
  await choose(page, 'View', 'Track Time Elapsed');
  await shows('00:00', true);
});
