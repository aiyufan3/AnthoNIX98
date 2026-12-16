import { expect, test } from '@playwright/test';
import { box } from './helpers.ts';
import { key, music, openMusic, playing, start, status } from './music-helpers.ts';

test('every key, slider and song of the music window is at least 44 pixels high', async ({
  page,
}) => {
  await openMusic(page);
  const check = async (when: string) => {
    const targets = music(page).locator('button:visible, input:visible');
    expect(await targets.count(), when).toBeGreaterThan(12);
    for (const target of await targets.all()) {
      const { height } = await box(target);
      const name = (await target.getAttribute('aria-label')) ?? (await target.textContent()) ?? '';
      expect(height, `${when}: ${name}`).toBeGreaterThanOrEqual(44);
    }
    // Nothing scrolls sideways: not the page, not the deck, not the list.
    const sideways = await music(page).evaluate((node) =>
      [
        document.scrollingElement,
        node.querySelector('.music__deck'),
        node.querySelector('.music__songs'),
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
  await key(page, 'Repeat').focus();
  await page.setViewportSize({ width: 844, height: 390 });
  await page.waitForTimeout(300);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(key(page, 'Repeat')).toBeFocused();
  await page.waitForTimeout(1200);
  await expect(status(page)).toHaveText(playing(0));
});
