import { expect, test } from '@playwright/test';
import {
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
  start,
  status,
  tracks,
} from './music-helpers.ts';

const lamp = (page: Parameters<typeof music>[0]) =>
  music(page).locator('.music__lamp', { hasText: 'MUTE' });

test('Volume shows what the player reports, and turns the sound on when raised', async ({
  page,
}) => {
  // A player that ends up 5 below what it was asked.
  await openMusic(page, { answer: (n) => n - 5 });
  const volume = slider(page, 'Volume');
  await expect(volume).toHaveAttribute('aria-disabled', 'true');
  await start(page);
  await expect(volume).toHaveAttribute('aria-disabled', 'false');
  await expect(volume).toHaveValue('80');
  await expect(volume).toHaveAttribute('aria-valuetext', '80 percent');
  await volume.focus();
  await page.keyboard.press('ArrowDown');
  await expect.poll(() => last(page)).toEqual({ func: 'setVolume', args: [75], types: ['number'] });
  await expect(volume).toHaveValue('70');
  await expect(volume).toHaveAttribute('aria-valuetext', '70 percent');
  await key(page, 'Mute').click();
  await expect(key(page, 'Mute')).toHaveAttribute('aria-pressed', 'true');
  await expect(volume).toHaveAttribute('aria-valuetext', 'Muted, 70 percent');
  await volume.focus();
  await page.keyboard.press('ArrowUp');
  await expect.poll(async () => (await funcs(page)).slice(-2)).toEqual(['setVolume', 'unMute']);
  await expect(key(page, 'Mute')).toHaveAttribute('aria-pressed', 'false');
});

test('Mute asks the player, and shows the sound off only once the player says so', async ({
  page,
}) => {
  await openMusic(page);
  await expect(key(page, 'Mute')).toHaveAttribute('aria-disabled', 'true');
  await start(page);
  await hook(page, 'quiet');
  await key(page, 'Mute').click();
  await expect.poll(() => funcs(page)).toEqual(['mute']);
  await page.waitForTimeout(300);
  await expect(key(page, 'Mute')).toHaveAttribute('aria-pressed', 'false');
  await expect(lamp(page)).not.toHaveAttribute('data-lit');
  await hook(page, 'report', { muted: true });
  await expect(key(page, 'Mute')).toHaveAttribute('aria-pressed', 'true');
  await expect(lamp(page)).toHaveAttribute('data-lit', '');
  await expect(key(page, 'Mute')).toHaveAccessibleName('Mute');
});

test('a new player gets the volume and the sound the visitor chose', async ({ page }) => {
  await openMusic(page);
  await start(page);
  await slider(page, 'Volume').focus();
  await page.keyboard.press('ArrowDown');
  await key(page, 'Mute').click();
  await expect(key(page, 'Mute')).toHaveAttribute('aria-pressed', 'true');
  await key(page, 'Next song').click();
  await expect.poll(() => players(page)).toEqual([`/embed/${tracks[1]!.youtube}`]);
  await expect(status(page)).toHaveText(playing(1));
  await expect
    .poll(() => received(page))
    .toEqual([
      { func: 'setVolume', args: [75], types: ['number'] },
      { func: 'mute', args: [], types: [] },
    ]);
});

test('a player that starts without sound says how to turn it on', async ({ page }) => {
  await openMusic(page, { muted: true });
  await key(page, 'Play').click();
  await expect(status(page)).toHaveText('The sound is off. Press Mute to turn it on.');
  await expect(key(page, 'Mute')).toHaveAttribute('aria-pressed', 'true');
  await expect(lamp(page)).toHaveAttribute('data-lit', '');
  await key(page, 'Mute').click();
  await expect.poll(() => funcs(page)).toEqual(['unMute']);
  await expect(status(page)).toHaveText(playing(0));
});

test('where the device sets the loudness itself there is no Volume, and Mute stays', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const { get } = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'volume') ?? {};
    Object.defineProperty(HTMLMediaElement.prototype, 'volume', {
      configurable: true,
      get,
      set() {},
    });
  });
  await openMusic(page);
  await expect(music(page).getByRole('slider', { name: 'Volume' })).toHaveCount(0);
  await expect(key(page, 'Mute')).toBeVisible();
  await start(page);
  await key(page, 'Mute').click();
  await expect(key(page, 'Mute')).toHaveAttribute('aria-pressed', 'true');
});
