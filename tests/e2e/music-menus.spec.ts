import { expect, test, type Page } from '@playwright/test';
import { control } from './helpers.ts';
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
  await choose(page, 'Help', 'About Harbour Radio');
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
