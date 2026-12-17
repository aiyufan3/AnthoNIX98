import { expect, test, type Page } from '@playwright/test';
import { openMusic, received, slider, start } from './music-helpers.ts';

const sent = async (page: Page) =>
  (await received(page)).filter(({ func }) => func === 'setVolume').map(({ args }) => args[0]);

type Step = readonly ['ArrowDown' | 'ArrowUp', number];

/**
 * Key presses that change direction while the player reports each volume 400 ms late. A late report of an earlier step
 * can equal the volume asked for last; it must not end the wait, or the next report moves the thumb back.
 */
const CASES: readonly (readonly [string, readonly Step[]])[] = [
  [
    'down, up, down, up, up',
    [
      ['ArrowDown', 100],
      ['ArrowUp', 100],
      ['ArrowDown', 250],
      ['ArrowUp', 250],
      ['ArrowUp', 0],
    ],
  ],
  [
    'down, up, down, up, up, quicker',
    [
      ['ArrowDown', 150],
      ['ArrowUp', 60],
      ['ArrowDown', 240],
      ['ArrowUp', 240],
      ['ArrowUp', 0],
    ],
  ],
  [
    'down, up, down, up, up, up',
    [
      ['ArrowDown', 100],
      ['ArrowUp', 100],
      ['ArrowDown', 230],
      ['ArrowUp', 250],
      ['ArrowUp', 250],
      ['ArrowUp', 0],
    ],
  ],
  [
    'down, up, down',
    [
      ['ArrowDown', 100],
      ['ArrowUp', 100],
      ['ArrowDown', 0],
    ],
  ],
];

for (const [name, steps] of CASES) {
  test(`Volume keys that change direction while the player is slow all count: ${name}`, async ({
    page,
  }) => {
    await openMusic(page, { slow: 400 });
    await start(page);
    const volume = slider(page, 'Volume');
    await expect(volume).toHaveValue('80');
    await volume.focus();
    // Every value the thumb takes, once each time it changes.
    await volume.evaluate((node: HTMLInputElement) => {
      const seen: number[] = [];
      Object.assign(window, { seen });
      const look = () => {
        if (seen.at(-1) !== node.valueAsNumber) seen.push(node.valueAsNumber);
        requestAnimationFrame(look);
      };
      look();
    });
    const want: number[] = [];
    let value = 80;
    for (const [press, pause] of steps) {
      await page.keyboard.press(press);
      value += press === 'ArrowUp' ? 5 : -5;
      want.push(value);
      await page.waitForTimeout(pause);
    }
    // Every report is in by now, and the wait has ended.
    await page.waitForTimeout(1400);
    expect(await sent(page)).toEqual(want);
    await expect(volume).toHaveAttribute('aria-valuetext', `${value} percent`);
    await expect(volume).toHaveValue(String(value));
    const seen = await page.evaluate(() => (window as unknown as { seen: number[] }).seen);
    // The thumb went only where a key put it.
    expect(seen).toEqual([80, ...want]);
  });
}
