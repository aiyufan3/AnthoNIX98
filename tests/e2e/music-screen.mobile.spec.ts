import { expect, test } from '@playwright/test';
import { box, control } from './helpers.ts';

type Box = Awaited<ReturnType<typeof box>>;
import { hook, key, music, openMusic, playing, start, status } from './music-helpers.ts';

test('every key, slider and song of the music window is at least 44 pixels high', async ({
  page,
}) => {
  await openMusic(page);
  const check = async (when: string) => {
    // A check box counts with its words, which take the press too.
    const targets = music(page).locator(
      'button:visible, input:not([type="checkbox"]):visible, select:visible, label.choice:visible',
    );
    expect(await targets.count(), when).toBeGreaterThan(14);
    for (const target of await targets.all()) {
      const { height } = await box(target);
      const name = (await target.getAttribute('aria-label')) ?? (await target.textContent()) ?? '';
      expect(height, `${when}: ${name}`).toBeGreaterThanOrEqual(44);
    }
    // The keys are wide enough for a finger too.
    for (const target of await music(page).locator('.music__key').all())
      expect((await box(target)).width, when).toBeGreaterThanOrEqual(44);
    // Nothing scrolls sideways: not the page, not the window, not the deck.
    const sideways = await music(page).evaluate((node) =>
      [
        document.scrollingElement,
        node.querySelector('.music'),
        node.querySelector('.music__deck'),
      ].map((part) => (part ? part.scrollWidth - part.clientWidth : 0)),
    );
    expect(sideways, when).toEqual([0, 0, 0]);
  };
  const sizes = [
    [390, 844],
    [844, 390],
    [320, 568],
    [568, 320],
  ] as const;
  for (const playingNow of [false, true]) {
    if (playingNow) await start(page);
    for (const [width, height] of sizes) {
      await page.setViewportSize({ width, height });
      await page.waitForTimeout(200);
      await check(`${width}x${height}${playingNow ? ', playing' : ''}`);
    }
  }
});

test('turning the phone keeps the keyboard where it was and the music playing', async ({
  page,
}) => {
  await openMusic(page);
  await start(page);
  await key(page, 'Next Track').focus();
  await page.setViewportSize({ width: 844, height: 390 });
  await page.waitForTimeout(300);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(key(page, 'Next Track')).toBeFocused();
  await page.waitForTimeout(1200);
  await expect(status(page)).toHaveText(playing(0));
});

test('on a touch screen as large as a tablet the window opens with room for keys of 44 pixels', async ({
  page,
}) => {
  for (const [width, height] of [
    [768, 1024],
    [1024, 600],
  ] as const) {
    await page.setViewportSize({ width, height });
    await openMusic(page);
    const size = `${width}x${height}`;
    // A window of its own, not one that fills the screen, and nothing in it scrolls.
    const window = await box(page.locator('[data-window="music"]'));
    expect(window.width, size).toBeLessThan(width);
    expect(window.y + window.height, size).toBeLessThanOrEqual(height);
    for (const part of ['.frame__body', '.music__deck']) {
      const spare = await music(page)
        .locator(part)
        .evaluate((node) => node.clientHeight - node.scrollHeight);
      expect(spare, `${size}: ${part}`).toBeGreaterThanOrEqual(0);
    }
    expect((await box(key(page, 'Play'))).height, size).toBeGreaterThanOrEqual(44);
    await page.unrouteAll({ behavior: 'ignoreErrors' });
  }
});

test('beside the keys, the readout is as tall as their two rows', async ({ page }) => {
  await openMusic(page);
  await start(page);
  // A phone on its side has the room only when the window fills it.
  await control(music(page), 'Maximise').tap();
  for (const [width, height] of [
    [844, 390],
    [568, 320],
  ] as const) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(200);
    const [readout, play, previous] = (await Promise.all(
      [music(page).locator('.music__readout'), key(page, 'Play'), key(page, 'Previous Track')].map(
        box,
      ),
    )) as [Box, Box, Box];
    const size = `${width}x${height}`;
    expect(play.x, size).toBeGreaterThan(readout.x + readout.width - 1);
    expect(Math.abs(readout.y - play.y), size).toBeLessThan(2);
    expect(Math.abs(readout.height - (previous.y + previous.height - play.y)), size).toBeLessThan(
      2,
    );
  }
});

test('on touch the status line is never cut: a long sentence takes the lines it needs', async ({
  page,
}) => {
  await openMusic(page);
  await start(page, 3);
  await hook(page, 'fail', 150);
  const said = status(page).locator('.music__said');
  await expect(said).toHaveText(/^Cannot play here/);
  const hidden = await said.evaluate((node) => node.scrollHeight - node.clientHeight);
  expect(hidden).toBe(0);
  await expect(said).toHaveCSS('-webkit-line-clamp', 'none');
});
