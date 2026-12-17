import { expect, test } from '@playwright/test';
import { lies } from '../support/player.ts';
import { control, task } from './helpers.ts';
import {
  choose,
  digits,
  field,
  funcs,
  hook,
  key,
  mute,
  music,
  number,
  openMusic,
  PLAYER,
  players,
  playing,
  shows,
  standInFrame,
  start,
  status,
  title,
  track,
  tracks,
} from './music-helpers.ts';

const [first, second] = tracks;

test('nothing comes from YouTube until Play is pressed, and the songs are text', async ({
  page,
}) => {
  const asked = await openMusic(page);
  const window = music(page);
  for (const { title } of tracks) await expect(window).toContainText(title);
  await expect(track(page).locator('option')).toHaveText(tracks.map(({ title }) => title));
  await expect(window.locator('b')).toHaveCount(0);
  await expect(window.locator('iframe')).toHaveCount(0);
  await expect(window.locator('a')).toHaveCount(0);
  // Not a word about where the songs come from: not in the text, a label or a tooltip.
  const words = await window.evaluate((node) =>
    [
      node.textContent ?? '',
      ...[...node.querySelectorAll('*')].flatMap((child) => [
        child.getAttribute('aria-label') ?? '',
        child.getAttribute('title') ?? '',
      ]),
    ].join('\n'),
  );
  expect(words).not.toMatch(/youtube/i);
  await page.waitForTimeout(500);
  expect(asked).toEqual([]);
});

test('before anything plays, the track keys, the Track list, Continuous Play and the time modes change only the display', async ({
  page,
}) => {
  const asked = await openMusic(page);
  await shows(page, 0, false);
  await expect(field(page, 'Title')).toHaveValue(title);
  await key(page, 'Next Track').click();
  await shows(page, 1, false);
  await key(page, 'Previous Track').click();
  await key(page, 'Previous Track').click();
  await shows(page, 3, false);
  await track(page).selectOption('2');
  await shows(page, 2, false);
  await choose(page, 'Options', 'Continuous Play');
  await music(page).getByRole('menuitem', { name: 'Options', exact: true }).click();
  await expect(
    music(page).getByRole('menuitemcheckbox', { name: 'Continuous Play' }),
  ).toHaveAttribute('aria-checked', 'true');
  await page.keyboard.press('Escape');
  await key(page, 'Track Time Elapsed').click();
  await expect(key(page, 'Track Time Remaining')).toBeVisible();
  // Nothing has said how long the song is, so nothing is known to be left of it.
  await expect(digits(page)).toHaveText('--:--');
  await expect(digits(page)).toHaveAttribute('data-soft', '');
  await expect(number(page)).toHaveText('[03]');
  await expect(status(page)).toHaveText('Ready');
  await expect(music(page).locator('iframe')).toHaveCount(0);
  await page.waitForTimeout(500);
  expect(asked).toEqual([]);
});

test('pressing Play plays the song in YouTube’s player, and the rest of the tape follows', async ({
  page,
}, info) => {
  const asked = await openMusic(page);
  await key(page, 'Play').click();
  const player = music(page).locator('iframe');
  await expect(player).toHaveCount(1);
  const src = new URL((await player.getAttribute('src')) ?? '');
  expect(src.origin).toBe(PLAYER);
  expect(src.pathname).toBe(`/embed/${first!.youtube}`);
  expect(src.searchParams.get('origin')).toBe(new URL(page.url()).origin);
  expect(src.searchParams.get('playlist')?.split(',')).toEqual(
    tracks.slice(1).map(({ youtube }) => youtube),
  );
  for (const [name, value] of Object.entries({
    controls: '0',
    fs: '0',
    autoplay: '1',
    playsinline: '1',
    rel: '0',
    enablejsapi: '1',
  }))
    expect(src.searchParams.get(name), name).toBe(value);
  expect(await player.getAttribute('referrerpolicy')).toBe('strict-origin-when-cross-origin');
  expect(await player.getAttribute('allow')).toBe('autoplay; encrypted-media');
  expect(await player.getAttribute('allowfullscreen')).toBeNull();
  expect(await player.getAttribute('title')).toBe('Sound');
  expect(asked.every((url) => url.startsWith(`${PLAYER}/embed/`))).toBe(true);

  await shows(page, 0, true);
  await expect(status(page)).toHaveText(playing(0));
  await expect(music(page).getByRole('link')).toHaveCount(0);
  await page.screenshot({ path: `test-results/screens/${info.project.name}-music.png` });

  // YouTube moves on to the next song by itself, and says so.
  await hook(page, 'moveOn', second!.youtube);
  await shows(page, 1, true);
});

test('only the player itself is listened to', async ({ page }) => {
  await openMusic(page);
  await start(page);
  const unchanged = async () => {
    await page.waitForTimeout(400);
    await shows(page, 0, true);
    await expect(music(page).getByRole('timer')).not.toContainText('50 seconds');
    await expect(music(page).getByRole('slider', { name: 'Volume' })).toHaveAttribute(
      'aria-valuetext',
      '80 percent',
    );
    await expect(mute(page)).not.toBeChecked();
  };
  const about = (id: string) => JSON.stringify({ event: 'infoDelivery', info: lies(id) });
  // The page itself.
  await page.evaluate((message) => window.postMessage(message, '*'), about(second!.youtube));
  await unchanged();
  // Another player from the same address, which is not the window's own.
  await page.evaluate((url) => {
    const other = document.createElement('iframe');
    other.src = url;
    document.body.append(other);
  }, `${PLAYER}/embed/ZZZZZZZZZZZ`);
  await expect
    .poll(() => page.frames().filter((f) => f.url().includes('ZZZZZZZZZZZ')).length)
    .toBe(1);
  const other = page.frames().find((f) => f.url().includes('ZZZZZZZZZZZ'));
  await other?.evaluate(
    (id) => (window as unknown as { moveOn(id: string): void }).moveOn(id),
    second!.youtube,
  );
  await other?.evaluate(
    (info) => (window as unknown as { report(info: unknown): void }).report(info),
    lies(second!.youtube),
  );
  await unchanged();
  // The window's own player, once it has gone to another address.
  await hook(page, 'leave');
  await expect
    .poll(() => page.frames().some((f) => f.url().startsWith('https://elsewhere.example/')))
    .toBe(true);
  await unchanged();
});

test('a song that fails while playing marks no other song as playing', async ({ page }) => {
  await openMusic(page);
  await start(page);
  await hook(page, 'fail');
  // The player names the next song, without saying that it plays.
  await hook(page, 'report', { videoData: { video_id: second!.youtube } });
  await page.waitForTimeout(300);
  // Named, not playing: the song the player is on is shown, but not lit, and Play stays.
  await shows(page, 1, false);
  await expect(number(page)).toHaveAttribute('data-soft', '');
});

test('a song that cannot play here says why, and nothing is shown as playing until one does', async ({
  page,
}) => {
  await openMusic(page);
  await start(page);
  await hook(page, 'fail', 150);
  await expect(status(page)).toHaveText(
    `“${first!.title}” cannot be played here: its owner does not allow it on other sites.`,
  );
  await expect(music(page).getByRole('link')).toHaveCount(0);
  expect(await music(page).textContent()).not.toMatch(/youtube/i);
  await expect(track(page).locator('option').first()).toHaveText(
    `${first!.title} (cannot play here)`,
  );
  // The player moves on to the next song by itself; nothing is lit until something really plays.
  await hook(page, 'skip', second!.youtube);
  await page.waitForTimeout(300);
  await shows(page, 1, false);
  await expect(number(page)).toHaveAttribute('data-soft', '');
  await hook(page, 'moveOn', second!.youtube);
  await shows(page, 1, true);
});

test('closing the window stops the player for good', async ({ page }) => {
  await openMusic(page);
  await start(page);
  await control(music(page), 'Close').click();
  await expect(music(page)).toHaveCount(0);
  await expect.poll(() => players(page).length).toBe(0);
});

test('the window fits as it opens, whichever song is shown', async ({ page }) => {
  await openMusic(page);
  const fits = async (when: string) => {
    for (const part of ['.frame__body', '.music', '.music__deck']) {
      const [down, across] = await music(page)
        .locator(part)
        .evaluate((node) => [
          node.scrollHeight - node.clientHeight,
          node.scrollWidth - node.clientWidth,
        ]);
      expect(down, `${when}: ${part} scrolls down`).toBeLessThanOrEqual(0);
      expect(across, `${when}: ${part} scrolls across`).toBeLessThanOrEqual(0);
    }
  };
  for (const [index, { title }] of tracks.entries()) {
    await shows(page, index, false);
    await fits(title);
    await key(page, 'Next Track').click();
  }
});

test('minimising or covering the window keeps the music playing', async ({ page }, info) => {
  await openMusic(page);
  await start(page);
  await control(music(page), 'Minimise').click();
  await page.waitForTimeout(1000);
  // Out of sight, so found by its class: a minimised window is hidden from screen readers too.
  await expect(music(page).locator('.music__status')).toHaveText(playing(0));
  await task(page, 'music').click();
  await expect(status(page)).toHaveText(playing(0));
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  await page.getByRole('menuitem', { name: 'About' }).click();
  if (info.project.name !== 'mobile')
    await control(page.locator('[data-window="about"]'), 'Maximise').click();
  await page.waitForTimeout(1000);
  await expect(music(page).locator('.music__status')).toHaveText(playing(0));
  expect(await funcs(page)).not.toContain('pauseVideo');
});

test('the player is never seen and never reached with the keyboard', async ({ page }, info) => {
  await openMusic(page);
  await start(page);
  const player = music(page).locator('iframe');
  await expect(music(page).locator('.music__engine')).toHaveAttribute('aria-hidden', 'true');
  await expect(player).toHaveAttribute('tabindex', '-1');
  const sizes =
    info.project.name === 'mobile'
      ? [
          { width: 390, height: 844 },
          { width: 844, height: 390 },
        ]
      : [{ width: 1280, height: 800 }];
  for (const size of sizes) {
    await page.setViewportSize(size);
    await page.waitForTimeout(300);
    const seen = await player.evaluate((frame) => {
      const { left, top, width, height } = frame.getBoundingClientRect();
      const style = getComputedStyle(frame);
      return {
        hit: document.elementFromPoint(left + width / 2, top + height / 2) === frame,
        // Rendered, at full size and inside the screen, so that the browser keeps it running.
        size: [width, height],
        inside: left >= 0 && top >= 0 && left + width <= innerWidth && top + height <= innerHeight,
        shown: [style.display, style.visibility, style.opacity],
      };
    });
    expect(seen, `${size.width}x${size.height}`).toEqual({
      hit: false,
      size: [200, 200],
      inside: true,
      shown: ['block', 'visible', '1'],
    });
  }
  const inside = await standInFrame(page);
  await key(page, 'Track Time Elapsed').focus();
  for (let i = 0; i < 16; i++) {
    await page.keyboard.press('Tab');
    expect(await page.evaluate(() => document.activeElement?.tagName)).not.toBe('IFRAME');
    expect(await inside.evaluate(() => document.hasFocus())).toBe(false);
  }
});
