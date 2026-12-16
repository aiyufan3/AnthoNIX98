import { el } from '../ui/element.ts';

const PIXEL = 3;
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const SPOKES = 9;
const RINGS = 11;

/**
 * The AnthoNIX98 wallpaper. This file is artwork, not under the MIT licence: see Licence in README.md.
 *
 * A dithered gradient with a web in the corner, drawn at a third of the size so its pixels show.
 */
export function createWallpaper(): {
  element: HTMLCanvasElement;
  draw(width: number, height: number): void;
} {
  const element = el('canvas', { class: 'wallpaper', 'aria-hidden': 'true' });

  return {
    element,
    draw(areaWidth, areaHeight) {
      const width = Math.max(1, Math.ceil(areaWidth / PIXEL));
      const height = Math.max(1, Math.ceil(areaHeight / PIXEL));
      if (element.width === width && element.height === height) return;
      element.width = width;
      element.height = height;
      const pen = element.getContext('2d');
      if (!pen) return;
      const colour = (name: string) => getComputedStyle(element).getPropertyValue(name);

      pen.fillStyle = colour('--color-desktop');
      pen.fillRect(0, 0, width, height);
      pen.fillStyle = colour('--color-desktop-deep');
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          const threshold = ((BAYER[(y % 4) * 4 + (x % 4)] ?? 0) + 0.5) / 16;
          if ((x / width + y / height) / 2 > threshold) pen.fillRect(x, y, 1, 1);
        }
      }

      pen.fillStyle = colour('--color-desktop-thread');
      const reach = Math.min(width, height) * 0.95;
      const point = (spoke: number, distance: number): [number, number] => {
        const angle = Math.PI + (spoke / (SPOKES - 1)) * (Math.PI / 2);
        return [width + Math.cos(angle) * distance, height + Math.sin(angle) * distance];
      };
      const line = ([x1, y1]: [number, number], [x2, y2]: [number, number]) => {
        const steps = Math.ceil(Math.max(Math.abs(x2 - x1), Math.abs(y2 - y1), 1));
        for (let i = 0; i <= steps; i++) {
          const at = i / steps;
          pen.fillRect(Math.round(x1 + (x2 - x1) * at), Math.round(y1 + (y2 - y1) * at), 1, 1);
        }
      };
      for (let spoke = 0; spoke < SPOKES; spoke++) {
        line(point(spoke, 0), point(spoke, reach));
        if (!spoke) continue;
        for (let ring = 1; ring <= RINGS; ring++) {
          const distance = reach * (ring / (RINGS + 1)) ** 1.25;
          // Threads sag towards the middle, so each is drawn as two straight halves.
          const middle = point(spoke - 0.5, distance * 0.94);
          line(point(spoke - 1, distance), middle);
          line(middle, point(spoke, distance));
        }
      }
    },
  };
}
