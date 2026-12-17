import { expect, type Frame, type Page } from '@playwright/test';
import { site } from '../support/config/site.config.ts';
import { elsewhere, standIn, type Received, type StandInOptions } from '../support/player.ts';
import { frame, shortcut } from './helpers.ts';

export const PLAYER = 'https://www.youtube-nocookie.com';
export const { tracks, title } = site.music;
const YOUTUBE = /youtube|ytimg|googlevideo/;

/**
 * Opens the music window from its shortcut, with the stand-in in place of the player. Nothing reaches YouTube or
 * Google: the player's address is answered by the stand-in, anything else there is refused. Gives every address
 * asked for on YouTube's hosts.
 */
export async function openMusic(page: Page, options: StandInOptions = {}) {
  const asked: string[] = [];
  page.on('request', (request) => {
    if (YOUTUBE.test(request.url())) asked.push(request.url());
  });
  await page.route(
    (url) => /youtube|ytimg|googlevideo|google/.test(url.hostname),
    (route) =>
      route.request().url().startsWith(`${PLAYER}/embed/`)
        ? route.fulfill({ contentType: 'text/html', body: standIn(options) })
        : route.abort(),
  );
  await page.route('https://elsewhere.example/**', (route) =>
    route.fulfill({ contentType: 'text/html', body: elsewhere(tracks[1]!.youtube) }),
  );
  await page.goto('./?wake');
  await expect(frame(page, 'about')).toBeVisible();
  await shortcut(page, 'music').focus();
  await page.keyboard.press('Enter');
  await expect(frame(page, 'music').locator('.music')).toBeVisible();
  return asked;
}

export const music = (page: Page) => frame(page, 'music');

/** Gives the music window another size, as dragging its corner would. */
export const resize = (page: Page, width: number, height: number) =>
  page.evaluate(
    ([width, height]) => {
      const window = document.querySelector<HTMLElement>('[data-window="music"]');
      if (window) Object.assign(window.style, { width: `${width}px`, height: `${height}px` });
    },
    [width, height] as const,
  );

export const status = (page: Page) => music(page).getByRole('status');
export const key = (page: Page, name: string) =>
  music(page).getByRole('button', { name, exact: true });
export const slider = (page: Page, name: string) =>
  music(page).getByRole('slider', { name, exact: true });
/** The time in the readout. */
export const digits = (page: Page) => music(page).locator('.music__digits');
/** The song number in the readout, "[02]". */
export const number = (page: Page) => music(page).locator('.music__number');
export const display = (page: Page) => music(page).getByRole('group', { name: 'Display' });
/** The Track list, a select of the songs. */
export const track = (page: Page) => music(page).getByRole('combobox', { name: 'Track' });
export const field = (page: Page, name: 'Artist' | 'Title') =>
  music(page).getByRole('textbox', { name });
export const mute = (page: Page) => music(page).getByRole('checkbox', { name: 'Mute' });
/** The two panes of the status bar. */
export const panes = (page: Page) => music(page).locator('.music__pane');
export const playing = (index: number) =>
  `Playing: ${tracks[index]!.title}, ${tracks[index]!.artist}`;
const two = (index: number) => String(index + 1).padStart(2, '0');

/**
 * The readout and the fields show this song. With `reported`, the player says it plays it: its number is lit and Play
 * is greyed. Without, nothing is shown as playing.
 */
export async function shows(page: Page, index: number, reported: boolean) {
  await expect(number(page)).toHaveText(`[${two(index)}]`);
  await expect(track(page)).toHaveValue(String(index));
  await expect(field(page, 'Artist')).toHaveValue(tracks[index]!.artist);
  if (reported) {
    await expect(number(page)).not.toHaveAttribute('data-soft');
    await expect(key(page, 'Play')).toHaveAttribute('aria-disabled', 'true');
  } else await expect(key(page, 'Play')).toHaveAttribute('aria-disabled', 'false');
}

/** Opens a menu of the menu bar with the mouse and presses one of its items. */
export async function choose(page: Page, menu: string, item: string) {
  await music(page).getByRole('menubar').getByRole('menuitem', { name: menu, exact: true }).click();
  await music(page).getByRole('menu', { name: menu }).getByText(item, { exact: true }).click();
}

/** Every player frame on the page, as the paths they were built with. */
export const players = (page: Page) =>
  page
    .frames()
    .filter((f) => f.url().startsWith(PLAYER))
    .map((f) => new URL(f.url()).pathname);
export const playerFrame = (page: Page) => page.frames().find((f) => f.url().startsWith(PLAYER));

/** The stand-in in the window now, once it has loaded. */
export async function standInFrame(page: Page): Promise<Frame> {
  await expect.poll(() => playerFrame(page)?.url() ?? '').not.toBe('');
  return playerFrame(page)!;
}

/** Calls one of the stand-in's hooks: tick, end, moveOn, fail, skip, leave, quiet or report. */
export async function hook(page: Page, name: string, ...args: unknown[]) {
  const player = await standInFrame(page);
  await player.evaluate(
    ([name, args]) =>
      (window as unknown as Record<string, (...rest: unknown[]) => unknown>)[name]!(...args),
    [name, args] as const,
  );
}

/** The commands the stand-in in the window now has received, apart from the requests for reports. */
export async function received(page: Page): Promise<Received[]> {
  const player = await standInFrame(page);
  const all = await player.evaluate(() => (window as unknown as { received: Received[] }).received);
  return all.filter(({ func }) => func !== 'addEventListener');
}
export const funcs = async (page: Page) => (await received(page)).map(({ func }) => func);
export const last = async (page: Page) => (await received(page)).at(-1);

/** Chooses a song in the Track list while stopped, presses Play, and waits until the player says it plays. */
export async function start(page: Page, index = 0) {
  await track(page).selectOption(String(index));
  await key(page, 'Play').click();
  await expect(status(page)).toHaveText(playing(index));
}
