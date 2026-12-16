import { expect, test, type Page } from '@playwright/test';
import {
  current,
  digits,
  display,
  funcs,
  hook,
  key,
  last,
  music,
  openMusic,
  players,
  playing,
  received,
  slider,
  song,
  start,
  status,
  tracks,
} from './music-helpers.ts';

const [first, second] = tracks;
const path = (index: number) => `/embed/${tracks[index]!.youtube}`;
/** The play sign in the display, lit only for what the player reported. */
const sign = (page: Page) => music(page).locator('.music__glyph');
const seeks = async (page: Page) =>
  (await received(page)).filter(({ func }) => func === 'seekTo').map(({ args }) => args);

/** Plays the first song, pauses it, and has the player report 1:23 of 4:51. */
async function stillAt83(page: Page) {
  await start(page);
  await key(page, 'Pause').click();
  await expect(status(page)).toHaveText('Paused');
  await hook(page, 'tick', 83, 291);
}

test('Enter on the shortcut gives Play the keyboard, and Enter on Play loads the first song', async ({
  page,
}) => {
  const asked = await openMusic(page);
  await expect(key(page, 'Play')).toBeFocused();
  await page.waitForTimeout(300);
  expect(asked).toEqual([]);
  await page.keyboard.press('Enter');
  await expect.poll(() => players(page)).toEqual([path(0)]);
  await expect(status(page)).toHaveText(playing(0));
});

test('the time, the position and the length are what the player reports', async ({ page }) => {
  await openMusic(page);
  await stillAt83(page);
  const words = '1 minute 23 seconds of 4 minutes 51 seconds';
  await expect(music(page).getByRole('timer')).toHaveText(`Song 1 of 4, ${words}`);
  const position = slider(page, 'Position');
  await expect(position).toHaveValue('83');
  await expect(position).toHaveAttribute('max', '291');
  await expect(position).toHaveAttribute('aria-valuetext', words);
  await expect(digits(page)).toHaveAttribute('data-text', '01:23');
  await expect(song(page, first!.title).locator('.music__length')).toHaveText('4:51');
  for (const other of tracks.slice(1))
    await expect(
      song(page, other.title).locator('.music__length > [aria-hidden="true"]'),
    ).toHaveText('-:--');
});

test('Time left shows what remains, and nothing before the length is known', async ({ page }) => {
  // A player that has not said how long its song is.
  await openMusic(page, { durations: { [first!.youtube]: 0 } });
  await start(page);
  await key(page, 'Pause').click();
  await expect(status(page)).toHaveText('Paused');
  await hook(page, 'tick', 83);
  const position = slider(page, 'Position');
  await expect(position).toHaveAttribute('aria-disabled', 'true');
  await expect(position).toHaveAttribute('aria-valuetext', 'Length not known yet');
  await key(page, 'Time left').click();
  await expect(key(page, 'Time left')).toHaveAttribute('aria-pressed', 'true');
  await expect(digits(page)).toHaveAttribute('data-text', '--:--');
  await hook(page, 'tick', 83, 291);
  await expect(digits(page)).toHaveAttribute('data-text', '-03:28');
  await key(page, 'Time left').click();
  await expect(digits(page)).toHaveAttribute('data-text', '01:23');
});

test('the time stops when the player stops reporting', async ({ page }) => {
  await openMusic(page);
  await start(page);
  await hook(page, 'quiet');
  await hook(page, 'tick', 10);
  await page.waitForTimeout(1600);
  await expect(digits(page)).toHaveAttribute('data-text', '00:11');
  await page.waitForTimeout(3000);
  await expect(digits(page)).toHaveAttribute('data-text', '00:11');
});

test('Position keys seek from where the song is, and say where they go', async ({ page }) => {
  await openMusic(page);
  await stillAt83(page);
  await hook(page, 'quiet');
  const position = slider(page, 'Position');
  await position.focus();
  await page.keyboard.press('PageUp');
  await expect
    .poll(() => last(page))
    .toEqual({
      func: 'seekTo',
      args: [113, true],
      types: ['number', 'boolean'],
    });
  await expect(position).toHaveAttribute('aria-valuetext', 'Going to 1 minute 53 seconds');
  await hook(page, 'report', { currentTime: 113 });
  await expect(position).toHaveAttribute(
    'aria-valuetext',
    '1 minute 53 seconds of 4 minutes 51 seconds',
  );
  await page.keyboard.press('Home');
  await expect
    .poll(() => seeks(page))
    .toEqual([
      [113, true],
      [0, true],
    ]);
  await expect(position).toBeFocused();
});

test('Pause and Play ask the player, and Play while playing asks nothing', async ({ page }) => {
  await openMusic(page);
  await start(page);
  await key(page, 'Pause').click();
  await expect.poll(() => funcs(page)).toEqual(['pauseVideo']);
  await expect(status(page)).toHaveText('Paused');
  await key(page, 'Play').click();
  await expect.poll(() => funcs(page)).toEqual(['pauseVideo', 'playVideo']);
  await expect(status(page)).toHaveText(playing(0));
  await key(page, 'Play').click();
  await page.waitForTimeout(400);
  expect(await funcs(page)).toEqual(['pauseVideo', 'playVideo']);
});

test('Stop takes the player away, and Play starts the same song again', async ({ page }) => {
  await openMusic(page);
  await start(page, 1);
  await key(page, 'Stop').click();
  await expect(music(page).locator('iframe')).toHaveCount(0);
  await expect.poll(() => players(page)).toEqual([]);
  await expect(status(page)).toHaveText('Stopped');
  await expect(digits(page)).toHaveAttribute('data-text', '00:00');
  await expect(current(page)).toHaveCount(0);
  await expect(key(page, 'Stop')).toBeFocused();
  await expect(key(page, 'Stop')).toHaveAttribute('aria-disabled', 'true');
  await expect(display(page)).toContainText(second!.title);
  await key(page, 'Play').click();
  await expect.poll(() => players(page)).toEqual([path(1)]);
  await expect(status(page)).toHaveText(playing(1));
});

test('Next loads the next song, which is marked only once it plays', async ({ page }) => {
  // A player that waits to be told to play.
  await openMusic(page, { hold: true });
  await key(page, 'Play').click();
  // Pause is there once the player has answered.
  await expect(key(page, 'Pause')).toHaveAttribute('aria-disabled', 'false');
  await key(page, 'Play').click();
  await expect(status(page)).toHaveText(playing(0));
  await key(page, 'Next song').click();
  await expect.poll(() => players(page)).toEqual([path(1)]);
  await expect.poll(() => funcs(page)).toEqual([]);
  await expect(current(page)).toHaveCount(0);
  await key(page, 'Play').click();
  await expect(song(page, second!.title)).toHaveAttribute('aria-current', 'true');
});

test('quick presses of Next add up to one load', async ({ page }) => {
  const built: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes('/embed/')) built.push(new URL(request.url()).pathname);
  });
  await openMusic(page);
  await start(page);
  await expect(sign(page)).not.toHaveAttribute('data-dim');
  for (let i = 0; i < 3; i++) await key(page, 'Next song').click();
  await expect(display(page)).toContainText('TRACK 04/04');
  // Only asked for, not reported: the sign is dim.
  await expect(sign(page)).toHaveAttribute('data-dim', '');
  await expect.poll(() => players(page)).toEqual([path(3)]);
  await page.waitForTimeout(500);
  expect(built).toEqual([path(0), path(3)]);
});

test('Previous goes back to the start after 3 seconds, and to the song before within them', async ({
  page,
}) => {
  await openMusic(page);
  await start(page);
  await hook(page, 'tick', 10);
  await key(page, 'Previous song').click();
  await expect.poll(() => seeks(page)).toEqual([[0, true]]);
  await key(page, 'Previous song').click();
  await expect.poll(() => players(page)).toEqual([path(3)]);
});

test('at the end of the round the tape starts again with Repeat, and stops without', async ({
  page,
}) => {
  await openMusic(page);
  // The round starts at the second song, so it ends with the first.
  await start(page, 1);
  await key(page, 'Repeat').click();
  await hook(page, 'moveOn', first!.youtube);
  await expect(status(page)).toHaveText(playing(0));
  await hook(page, 'end');
  await expect.poll(() => players(page)).toEqual([path(1)]);
  await expect(status(page)).toHaveText(playing(1));
  await key(page, 'Repeat').click();
  await expect(key(page, 'Repeat')).toHaveAttribute('aria-pressed', 'false');
  await hook(page, 'moveOn', first!.youtube);
  await expect(status(page)).toHaveText(playing(0));
  await hook(page, 'end');
  await expect(status(page)).toHaveText('The tape has ended.');
  await expect.poll(() => players(page)).toEqual([]);
  await expect(current(page)).toHaveCount(0);
  await expect(display(page)).toContainText(second!.title);
});

test('a player that does not start is said so, and Play asks it again', async ({ page }) => {
  await openMusic(page, { hold: true });
  await key(page, 'Play').click();
  await expect(status(page)).toHaveText(`Loading ${first!.title}…`);
  await expect(sign(page)).toHaveAttribute('data-dim', '');
  await expect(status(page)).toHaveText('Not started yet. Press Play again.', { timeout: 6000 });
  await expect(current(page)).toHaveCount(0);
  await expect(sign(page)).toHaveAttribute('data-dim', '');
  await key(page, 'Play').click();
  await expect.poll(() => funcs(page)).toEqual(['playVideo']);
  await expect(status(page)).toHaveText(playing(0));
  await expect(song(page, first!.title)).toHaveAttribute('aria-current', 'true');
  await expect(sign(page)).not.toHaveAttribute('data-dim');
});

test('a player that never answers is said so', async ({ page }) => {
  await openMusic(page, { silent: true });
  await key(page, 'Play').click();
  await expect(status(page)).toHaveText(`Loading ${first!.title}…`);
  await expect(status(page)).toHaveText('No answer from the player.', { timeout: 10_000 });
  await expect(current(page)).toHaveCount(0);
});

test('a song that is not on the tape marks no row and shows no time', async ({ page }) => {
  await openMusic(page);
  await start(page);
  await hook(page, 'report', {
    videoData: { video_id: 'ZZZZZZZZZZZ' },
    playerState: 1,
    currentTime: 30,
  });
  await expect(status(page)).toHaveText('Playing something that is not on this tape.');
  await expect(current(page)).toHaveCount(0);
  await expect(digits(page)).toHaveAttribute('data-text', '--:--');
  // Nor does the display say that a song of the tape plays.
  await expect(sign(page)).toHaveAttribute('data-dim', '');
  await expect(display(page)).not.toContainText(first!.title);
  await expect(display(page)).toContainText('TRACK --/04');
  await expect(display(page)).toContainText('LENGTH --:--');
  await expect(music(page).getByRole('timer')).toHaveText('Not on this tape');
});
