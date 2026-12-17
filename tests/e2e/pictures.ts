import type { Locator, Page } from '@playwright/test';

/**
 * A picture of the element as it is drawn on the screen, with whatever lies over it: the colour at each place as
 * "r,g,b". Read from a screenshot, because much of what is drawn has no style of its own to read.
 */
export async function pixels(page: Page, target: Locator) {
  const png = [...(await target.screenshot())];
  const { width, height, data } = await page.evaluate(async (bytes) => {
    const image = await createImageBitmap(new Blob([new Uint8Array(bytes)], { type: 'image/png' }));
    const canvas = document.createElement('canvas');
    Object.assign(canvas, { width: image.width, height: image.height });
    const context = canvas.getContext('2d');
    context?.drawImage(image, 0, 0);
    const all = context?.getImageData(0, 0, image.width, image.height).data ?? [];
    return { width: image.width, height: image.height, data: [...all] };
  }, png);
  const at = (x: number, y: number) =>
    data.slice((y * width + x) * 4, (y * width + x) * 4 + 3).join();
  return { width, height, at };
}

/** How light a colour "r,g,b" is: the sum of its three parts. */
export const lightness = (colour: string) =>
  colour.split(',').reduce((sum, part) => sum + Number(part), 0);

/** The contrast of two colours "r,g,b", by the formula of WCAG 2. */
export function contrast(one: string, two: string): number {
  const luminance = (colour: string) => {
    const [r = 0, g = 0, b = 0] = colour.split(',').map((part) => {
      const value = Number(part) / 255;
      return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const [light = 0, dark = 0] = [luminance(one), luminance(two)].sort((a, b) => b - a);
  return (light + 0.05) / (dark + 0.05);
}
