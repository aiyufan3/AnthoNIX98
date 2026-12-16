import { expect, test, type Locator, type Page } from '@playwright/test';
import { frame, openSampler } from './helpers.ts';
import { hook, key, music, openMusic, slider, start, status } from './music-helpers.ts';

/** In high contrast the page has only system colours, and draws no bevels and no background pictures. */
test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ forcedColors: 'active', colorScheme: 'light' });
});

test('in high contrast the time shows only its lit segments, and the lamps and keys show what is on', async ({
  page,
}) => {
  await openMusic(page);
  await start(page);
  await key(page, 'Pause').click();
  await expect(status(page)).toHaveText('Paused');
  await hook(page, 'tick', 83, 291);
  const time = await music(page)
    .locator('.music__time')
    .evaluate((node) => {
      const fills = (name: string) => [
        ...new Set(
          [...node.querySelectorAll<SVGPathElement>('.music__digit path')]
            .filter((path) => path.style.fill.includes(name))
            .map((path) => getComputedStyle(path).fill),
        ),
      ];
      const back = node.closest('.music__display');
      return {
        text: getComputedStyle(node).color,
        back: back ? getComputedStyle(back).backgroundColor : '',
        lit: fills('--icon-ink'),
        unlit: fills('--icon-shade'),
      };
    });
  // 01:23 reads as 01:23, not as 88:88: the segments that are off take the colour of the background.
  expect(time.lit).toEqual([time.text]);
  expect(time.unlit).toEqual([time.back]);
  expect(time.text).not.toBe(time.back);

  const lamps = () =>
    music(page)
      .locator('.music__lamp')
      .evaluateAll((nodes) => nodes.map((node) => getComputedStyle(node).color));
  const look = () =>
    key(page, 'Repeat').evaluate((node) => {
      const style = getComputedStyle(node);
      return `${style.backgroundColor} ${style.color}`;
    });
  const [repeatOff, muteOff] = await lamps();
  expect(repeatOff).toBe(muteOff);
  const off = await look();
  await key(page, 'Repeat').focus();
  await page.keyboard.press('Space');
  await expect(key(page, 'Repeat')).toHaveAttribute('aria-pressed', 'true');
  const [repeatOn, muteStill] = await lamps();
  expect(repeatOn, 'a lit lamp').not.toBe(muteStill);
  expect(muteStill).toBe(muteOff);
  expect(await look(), 'Repeat on').not.toBe(off);
});

/**
 * How much of each row of a picture of the element is drawn: the share of its pixels that differ from the colour most
 * of them have. Read from a screenshot, because the parts of a slider have no style of their own to read.
 */
async function drawn(page: Page, target: Locator): Promise<number[]> {
  const picture = [...(await target.screenshot())];
  return page.evaluate(async (bytes) => {
    const image = await createImageBitmap(new Blob([new Uint8Array(bytes)], { type: 'image/png' }));
    const canvas = document.createElement('canvas');
    Object.assign(canvas, { width: image.width, height: image.height });
    const context = canvas.getContext('2d');
    context?.drawImage(image, 0, 0);
    const pixels = context?.getImageData(0, 0, image.width, image.height).data ?? [];
    const colour = (at: number) => [pixels[at * 4]!, pixels[at * 4 + 1]!, pixels[at * 4 + 2]!];
    const counts = new Map<string, number>();
    for (let at = 0; at < image.width * image.height; at++) {
      const name = colour(at).join();
      counts.set(name, (counts.get(name) ?? 0) + 1);
    }
    const back = [...counts]
      .sort((a, b) => b[1] - a[1])[0]![0]
      .split(',')
      .map(Number);
    const differs = (at: number) =>
      colour(at).reduce((sum, value, i) => sum + Math.abs(value - back[i]!), 0) > 120;
    return Array.from({ length: image.height }, (_, y) => {
      let count = 0;
      for (let x = 0; x < image.width; x++) if (differs(y * image.width + x)) count++;
      return count / image.width;
    });
  }, picture);
}

test('in high contrast the sliders keep their groove and their thumb', async ({ page }) => {
  const check = async (bar: Locator, name: string) => {
    const rows = await drawn(page, bar);
    // An edge of the groove runs along the whole slider.
    expect(Math.max(...rows), `${name}: groove`).toBeGreaterThan(0.8);
    // Above the groove only the thumb is drawn: something, but not much.
    const top = rows.slice(2, 6);
    expect(Math.max(...top), `${name}: thumb`).toBeGreaterThan(0);
    expect(Math.max(...top), `${name}: thumb`).toBeLessThan(0.2);
  };
  await openMusic(page);
  await start(page);
  await hook(page, 'tick', 83, 291);
  for (const name of ['Position', 'Volume']) await check(slider(page, name), name);
  await openSampler(page);
  await check(frame(page, 'controls').getByRole('slider', { name: 'Sample level' }), 'Sample');
});
