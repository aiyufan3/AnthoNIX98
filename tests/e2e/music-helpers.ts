import { expect, type Frame, type Page } from '@playwright/test';
import { site } from '../support/config/site.config.ts';
import { elsewhere, standIn, type Received, type StandInOptions } from '../support/player.ts';
import { frame, shortcut } from './helpers.ts';

export const PLAYER = 'https://www.youtube-nocookie.com';
export const { tracks } = site.music;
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
export const digits = (page: Page) => music(page).locator('.music__digits');
export const display = (page: Page) => music(page).getByRole('group', { name: 'Display' });
export const current = (page: Page) => music(page).locator('[aria-current="true"]');
/** A song in the list, by the start of its name. */
export const song = (page: Page, title: string) =>
  music(page).getByRole('button', { name: new RegExp(`^${title.replace(/[^\w ]/g, '.')}`) });
export const playing = (index: number) =>
  `Playing: ${tracks[index]!.title}, ${tracks[index]!.artist}`;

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

/** Presses a song, and waits until the player says it plays. */
export async function start(page: Page, index = 0) {
  await song(page, tracks[index]!.title).click();
  await expect(status(page)).toHaveText(playing(index));
}
