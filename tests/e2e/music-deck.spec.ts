import { expect, test, type Page } from '@playwright/test';
import {
  choose,
  digits,
  field,
  funcs,
  hook,
  key,
  last,
  music,
  number,
  openMusic,
  panes,
  players,
  playing,
  received,
  shows,
  start,
  status,
  tracks,
} from './music-helpers.ts';

const [first] = tracks;
const path = (index: number) => `/embed/${tracks[index]!.youtube}`;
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

test('the time and the length are what the player reports', async ({ page }) => {
  await openMusic(page);
  await stillAt83(page);
  const words = '1 minute 23 seconds of 4 minutes 51 seconds';
  await expect(music(page).getByRole('timer')).toHaveText(`Song 1 of 4, ${words}`);
  await expect(number(page)).toHaveText('[01]');
  await expect(digits(page)).toHaveText('01:23');
  await expect(digits(page)).not.toHaveAttribute('data-soft');
  await expect(panes(page)).toHaveText(['Total Play: --:-- m:s', 'Track: 04:51 m:s']);
  // The second song's length is not known: its pane says so.
  await key(page, 'Next Track').click();
  await expect(panes(page).last()).toHaveText('Track: --:-- m:s');
});

test('Track Time Remaining shows what remains, and nothing before the length is known', async ({
  page,
}) => {
  // A player that has not said how long its song is.
  await openMusic(page, { durations: { [first!.youtube]: 0 } });
  await start(page);
  await key(page, 'Pause').click();
  await expect(status(page)).toHaveText('Paused');
  await hook(page, 'tick', 83);
  for (const name of ['Skip Backwards (10 seconds)', 'Skip Forwards (10 seconds)'])
    await expect(key(page, name)).toHaveAttribute('aria-disabled', 'true');
  await choose(page, 'View', 'Track Time Remaining');
  await expect(key(page, 'Track Time Remaining')).toBeVisible();
  await expect(digits(page)).toHaveText('--:--');
  await expect(digits(page)).toHaveAttribute('data-soft', '');
  await hook(page, 'tick', 83, 291);
  await expect(digits(page)).toHaveText('-03:28');
  await expect(digits(page)).not.toHaveAttribute('data-soft');
  await choose(page, 'View', 'Track Time Elapsed');
  await expect(digits(page)).toHaveText('01:23');
});

test('the time stops when the player stops reporting', async ({ page }) => {
  await openMusic(page);
  await start(page);
  await hook(page, 'quiet');
  await hook(page, 'tick', 10);
  await page.waitForTimeout(1600);
  await expect(digits(page)).toHaveText('00:11');
  await page.waitForTimeout(3000);
  await expect(digits(page)).toHaveText('00:11');
});

test('Skip keys seek 10 seconds from where the song is, and show where they go', async ({
  page,
}) => {
  await openMusic(page);
  await stillAt83(page);
  await hook(page, 'quiet');
  const forwards = key(page, 'Skip Forwards (10 seconds)');
  await forwards.focus();
  await page.keyboard.press('Enter');
  await expect
    .poll(() => last(page))
    .toEqual({
      func: 'seekTo',
      args: [93, true],
      types: ['number', 'boolean'],
    });
  // Asked for, not reported: the time it goes to is shown, not lit.
  await expect(digits(page)).toHaveText('01:33');
  await expect(digits(page)).toHaveAttribute('data-soft', '');
  await expect(music(page).getByRole('timer')).toHaveText(
    'Song 1 of 4, going to 1 minute 33 seconds',
  );
  await hook(page, 'report', { currentTime: 93 });
  await expect(digits(page)).not.toHaveAttribute('data-soft');
  await expect(music(page).getByRole('timer')).toHaveText(
    'Song 1 of 4, 1 minute 33 seconds of 4 minutes 51 seconds',
  );
  await key(page, 'Skip Backwards (10 seconds)').click();
  await expect
    .poll(() => seeks(page))
    .toEqual([
      [93, true],
      [83, true],
    ]);
  await expect(forwards).toHaveAttribute('title', 'Skip Forwards (10 seconds)');
});

test('Pause and Play ask the player, and Play while playing asks nothing', async ({ page }) => {
  await openMusic(page);
  await start(page);
  await key(page, 'Pause').click();
  await expect.poll(() => funcs(page)).toEqual(['pauseVideo']);
  await expect(status(page)).toHaveText('Paused');
  await expect(key(page, 'Play')).toHaveAttribute('aria-disabled', 'false');
  await key(page, 'Play').click();
  await expect.poll(() => funcs(page)).toEqual(['pauseVideo', 'playVideo']);
  await expect(status(page)).toHaveText(playing(0));
  // Greyed only now that the player says it plays, and a press asks nothing.
  await expect(key(page, 'Play')).toHaveAttribute('aria-disabled', 'true');
  await key(page, 'Play').click({ force: true });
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
  await expect(digits(page)).toHaveText('00:00');
  await expect(key(page, 'Stop')).toBeFocused();
  await expect(key(page, 'Stop')).toHaveAttribute('aria-disabled', 'true');
  await expect(key(page, 'Pause')).toHaveAttribute('aria-disabled', 'true');
  await shows(page, 1, false);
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
  await key(page, 'Next Track').click();
  await expect.poll(() => players(page)).toEqual([path(1)]);
  await expect.poll(() => funcs(page)).toEqual([]);
  await shows(page, 1, false);
  await expect(number(page)).toHaveAttribute('data-soft', '');
  await key(page, 'Play').click();
  await shows(page, 1, true);
});

test('quick presses of Next add up to one load', async ({ page }) => {
  const built: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes('/embed/')) built.push(new URL(request.url()).pathname);
  });
  await openMusic(page);
  await start(page);
  await expect(number(page)).not.toHaveAttribute('data-soft');
  for (let i = 0; i < 3; i++) await key(page, 'Next Track').click();
  await expect(number(page)).toHaveText('[04]');
  // Only asked for, not reported: the number is not lit.
  await expect(number(page)).toHaveAttribute('data-soft', '');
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
  await key(page, 'Previous Track').click();
  await expect.poll(() => seeks(page)).toEqual([[0, true]]);
  await key(page, 'Previous Track').click();
  await expect.poll(() => players(page)).toEqual([path(3)]);
});

test('at the end of the round the tape starts again with Continuous Play, and stops without', async ({
  page,
}) => {
  await openMusic(page);
  // The round starts at the second song, so it ends with the first.
  await start(page, 1);
  await choose(page, 'Options', 'Continuous Play');
  await hook(page, 'moveOn', first!.youtube);
  await expect(status(page)).toHaveText(playing(0));
  await hook(page, 'end');
  await expect.poll(() => players(page)).toEqual([path(1)]);
  await expect(status(page)).toHaveText(playing(1));
  await choose(page, 'Options', 'Continuous Play');
  await music(page).getByRole('menuitem', { name: 'Options', exact: true }).click();
  await expect(
    music(page).getByRole('menuitemcheckbox', { name: 'Continuous Play' }),
  ).toHaveAttribute('aria-checked', 'false');
  await page.keyboard.press('Escape');
  await hook(page, 'moveOn', first!.youtube);
  await expect(status(page)).toHaveText(playing(0));
  await hook(page, 'end');
  await expect(status(page)).toHaveText('The tape has ended.');
  await expect.poll(() => players(page)).toEqual([]);
  await shows(page, 1, false);
});

test('a player that does not start is said so, and Play asks it again', async ({ page }) => {
  await openMusic(page, { hold: true });
  await key(page, 'Play').click();
  await expect(status(page)).toHaveText(`Loading ${first!.title}…`);
  await expect(number(page)).toHaveAttribute('data-soft', '');
  await expect(status(page)).toHaveText('Not started yet. Press Play again.', { timeout: 6000 });
  await shows(page, 0, false);
  await expect(number(page)).toHaveAttribute('data-soft', '');
  await key(page, 'Play').click();
  await expect.poll(() => funcs(page)).toEqual(['playVideo']);
  await expect(status(page)).toHaveText(playing(0));
  await shows(page, 0, true);
});

test('a player that never answers is said so', async ({ page }) => {
  await openMusic(page, { silent: true });
  await key(page, 'Play').click();
  await expect(status(page)).toHaveText(`Loading ${first!.title}…`);
  await expect(status(page)).toHaveText('No answer from the player.', { timeout: 10_000 });
  await shows(page, 0, false);
});

test('a song that is not on the tape shows no number and no time', async ({ page }) => {
  await openMusic(page);
  await start(page);
  await hook(page, 'report', {
    videoData: { video_id: 'ZZZZZZZZZZZ' },
    playerState: 1,
    currentTime: 30,
  });
  await expect(status(page)).toHaveText('Playing something that is not on this tape.');
  await expect(digits(page)).toHaveText('--:--');
  // Nor does the window say that a song of the tape plays.
  await expect(number(page)).toHaveText('[--]');
  await expect(number(page)).toHaveAttribute('data-soft', '');
  await expect(field(page, 'Artist')).toHaveValue('');
  await expect(music(page).getByRole('combobox', { name: 'Track' })).toHaveValue('');
  await expect(panes(page).last()).toHaveText('Track: --:-- m:s');
  await expect(music(page).getByRole('timer')).toHaveText('Not on this tape');
});
