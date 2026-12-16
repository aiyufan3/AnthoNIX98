import { expect, test, type Page } from '@playwright/test';
import { standIn } from '../support/player.ts';
import {
  digits,
  hook,
  key,
  music,
  openMusic,
  players,
  playing,
  received,
  slider,
  song,
  standInFrame,
  start,
  status,
  tracks,
} from './music-helpers.ts';

const [first, second, , fourth] = tracks;
const path = (index: number) => `/embed/${tracks[index]!.youtube}`;
const lamp = (page: Page) => music(page).locator('.music__lamp', { hasText: 'MUTE' });
const sent = async (page: Page, name: string) =>
  (await received(page)).filter(({ func }) => func === name).map(({ args }) => args);

/** Plays the first song, pauses it, and has the player report 1:23 of 4:51. */
async function stillAt83(page: Page) {
  await start(page);
  await key(page, 'Pause').click();
  await expect(status(page)).toHaveText('Paused');
  await hook(page, 'tick', 83, 291);
}

test('a new player, Stop and the end of the tape keep nothing of the volume and sound before', async ({
  page,
}) => {
  await openMusic(page);
  // The second song's player never says a word.
  await page.route(
    (url) => url.pathname === path(1),
    (route) => route.fulfill({ contentType: 'text/html', body: standIn({ silent: true }) }),
  );
  await start(page);
  await key(page, 'Mute').click();
  await expect(key(page, 'Mute')).toHaveAttribute('aria-pressed', 'true');
  const unknown = async (when: string) => {
    await expect(key(page, 'Mute'), when).toHaveAttribute('aria-disabled', 'true');
    await expect(key(page, 'Mute'), when).toHaveAttribute('aria-pressed', 'false');
    await expect(lamp(page), when).not.toHaveAttribute('data-lit');
    await expect(slider(page, 'Volume'), when).toHaveAttribute('aria-disabled', 'true');
    await expect(slider(page, 'Volume'), when).toHaveAttribute('aria-valuetext', 'Not known yet');
  };
  await key(page, 'Next song').click();
  await expect.poll(() => players(page)).toEqual([path(1)]);
  await expect(status(page)).toHaveText(`Loading ${second!.title}…`);
  await unknown('a new player');
  await key(page, 'Mute').focus();
  await page.keyboard.press('Enter');
  await page.waitForTimeout(300);
  expect(await received(page)).toEqual([]);
  await key(page, 'Stop').click();
  await expect(status(page)).toHaveText('Stopped');
  await unknown('stopped');
  // The first song again, with the sound the visitor chose, to the end of the tape.
  await start(page);
  await expect(key(page, 'Mute')).toHaveAttribute('aria-pressed', 'true');
  await hook(page, 'moveOn', fourth!.youtube);
  await expect(status(page)).toHaveText(playing(3));
  await hook(page, 'end');
  await expect(status(page)).toHaveText('The tape has ended.');
  await unknown('ended');
});

test('after a pause the time goes on from where the player stopped', async ({ page }) => {
  await openMusic(page);
  await start(page);
  await hook(page, 'tick', 30, 200);
  await key(page, 'Pause').click();
  await expect(status(page)).toHaveText('Paused');
  await expect(digits(page)).toHaveAttribute('data-text', '00:30');
  await page.waitForTimeout(2500);
  await key(page, 'Play').click();
  await expect(status(page)).toHaveText(playing(0));
  // Nothing past 30 seconds was reported, and less than a second has gone by.
  expect(await digits(page).getAttribute('data-text')).toBe('00:30');
});

test('a player slow to listen is called until it answers, and asked again for its reports', async ({
  page,
}) => {
  // It sends something that is not JSON, misses the first calls, and forgets what it was asked before it answered.
  await openMusic(page, { junk: true, deaf: 2, forgets: true });
  await key(page, 'Play').click();
  await expect(status(page)).toHaveText(playing(0));
  const player = await standInFrame(page);
  const calls = await player.evaluate(() => (window as unknown as { calls: number }).calls);
  expect(calls).toBeGreaterThanOrEqual(3);
  // Errors reach the window only when it asked for them again.
  await hook(page, 'fail', 150);
  await expect(status(page)).toHaveText(
    `“${first!.title}” cannot be played here: its owner does not allow it on other sites.`,
  );
});

test('while Next waits, the display shows no time of the song before', async ({ page }) => {
  await openMusic(page);
  await stillAt83(page);
  await expect(digits(page)).toHaveAttribute('data-text', '01:23');
  // Read at once, before the choice settles and the next song loads.
  const waiting = await music(page).evaluate((node) => {
    node.querySelector<HTMLElement>('[aria-label="Next song"]')?.click();
    const find = (selector: string) => node.querySelector(selector);
    return {
      facts: find('.music__facts')?.textContent,
      digits: find('.music__digits')?.getAttribute('data-text'),
      timer: find('[role="timer"]')?.textContent,
      position: find('[aria-label="Position"]')?.getAttribute('aria-disabled'),
      dim: find('.music__glyph')?.hasAttribute('data-dim'),
    };
  });
  expect(waiting).toEqual({
    facts: 'TRACK 02/04LENGTH --:--',
    digits: '--:--',
    timer: 'Song 2 of 4, time not known yet',
    position: 'true',
    dim: true,
  });
});

test('Position keys never seek from a time the player did not report', async ({ page }) => {
  await openMusic(page);
  await start(page);
  await hook(page, 'moveOn', second!.youtube);
  await hook(page, 'tick', 150);
  await hook(page, 'quiet');
  // Each new name forgets the time; the length of the song stays known.
  await hook(page, 'report', { videoData: { video_id: first!.youtube } });
  await hook(page, 'report', { videoData: { video_id: second!.youtube } });
  const position = slider(page, 'Position');
  await expect(position).toHaveAttribute('aria-valuetext', 'Time not known yet');
  await position.focus();
  await page.keyboard.press('PageUp');
  await page.keyboard.press('ArrowLeft');
  await page.waitForTimeout(300);
  expect(await sent(page, 'seekTo')).toEqual([]);
  await page.keyboard.press('End');
  await expect.poll(() => sent(page, 'seekTo')).toEqual([[200, true]]);
});

test('quick Position keys add up while a seek is on its way', async ({ page }) => {
  await openMusic(page, { slow: 600 });
  await stillAt83(page);
  const position = slider(page, 'Position');
  await position.focus();
  await page.keyboard.press('PageUp');
  await page.waitForTimeout(150);
  await page.keyboard.press('PageUp');
  await expect(position).toHaveAttribute('aria-valuetext', 'Going to 2 minutes 23 seconds');
  await expect
    .poll(() => sent(page, 'seekTo'))
    .toEqual([
      [113, true],
      [143, true],
    ]);
});

test('quick Volume keys add up while the player is slow to report', async ({ page }) => {
  await openMusic(page, { slow: 600 });
  await start(page);
  const volume = slider(page, 'Volume');
  await volume.focus();
  await page.keyboard.press('ArrowDown');
  // Where the visitor put it, said as asked until the player reports.
  await expect(volume).toHaveValue('75');
  await expect(volume).toHaveAttribute('aria-valuetext', 'Going to 75 percent');
  await page.waitForTimeout(150);
  await page.keyboard.press('ArrowDown');
  await expect.poll(() => sent(page, 'setVolume')).toEqual([[75], [70]]);
  await expect(volume).toHaveAttribute('aria-valuetext', '70 percent');
  await expect(volume).toHaveValue('70');
});

test('every Volume key counts while the player is slow, and the thumb never goes back', async ({
  page,
}) => {
  await openMusic(page, { slow: 400 });
  await start(page);
  const volume = slider(page, 'Volume');
  await expect(volume).toHaveValue('80');
  await volume.focus();
  // Every value the thumb shows, frame by frame.
  await volume.evaluate((node: HTMLInputElement) => {
    const seen: number[] = [];
    Object.assign(window, { seen });
    const look = () => {
      seen.push(node.valueAsNumber);
      requestAnimationFrame(look);
    };
    look();
  });
  for (const pause of [60, 250, 120, 200, 60, 90]) {
    await page.keyboard.press('ArrowDown');
    await page.waitForTimeout(pause);
  }
  // Six steps of 5 down from 80, each one sent on from the last.
  await expect.poll(async () => (await sent(page, 'setVolume')).at(-1)).toEqual([50]);
  await expect(volume).toHaveAttribute('aria-valuetext', '50 percent');
  await page.waitForTimeout(600);
  await expect(volume).toHaveValue('50');
  const seen = await page.evaluate(() => (window as unknown as { seen: number[] }).seen);
  expect(seen.filter((value, i) => i && value > seen[i - 1]!)).toEqual([]);
  expect(seen.at(-1)).toBe(50);
});

test('a song that could not play, and then plays, is shown as playing', async ({ page }) => {
  await openMusic(page);
  await start(page);
  await hook(page, 'fail', 5);
  const row = song(page, first!.title);
  await expect(row).toHaveAccessibleName(`${first!.title}, ${first!.artist}, cannot play here`);
  await row.click();
  await expect(status(page)).toHaveText(playing(0));
  await expect(row).toHaveAccessibleName(`${first!.title}, ${first!.artist} 3:20`);
  await expect(row.locator('.music__length')).toHaveText('3:20');
});
