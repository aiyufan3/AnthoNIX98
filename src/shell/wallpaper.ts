import { drawPixels } from '../icons/pixel.ts';
import { el } from '../ui/element.ts';

export type Wallpaper =
  | { readonly kind: 'plain' }
  | {
      /** A small pattern that repeats, drawn in letters like the icons. "d" is the deeper desktop colour. */
      readonly kind: 'tile';
      readonly pixels: string;
      /** How large one letter is on the screen, in pixels. */
      readonly scale: number;
    }
  | {
      /** A picture in public/, named without the folder. */
      readonly kind: 'picture';
      readonly file: string;
      readonly fit: 'fill' | 'tile' | 'centre';
    };

const SVG = 'http://www.w3.org/2000/svg';

function tiled(pixels: string, scale: number): SVGSVGElement {
  const node = (name: string, attributes: Record<string, string | number>) => {
    const element = document.createElementNS(SVG, name);
    for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, String(value));
    return element;
  };
  const { width, height, paths } = drawPixels(pixels);
  const svg = node('svg', { 'shape-rendering': 'crispEdges' }) as SVGSVGElement;
  const pattern = node('pattern', {
    id: 'wallpaper',
    width,
    height,
    patternUnits: 'userSpaceOnUse',
    patternTransform: `scale(${scale})`,
  });
  pattern.append(...paths);
  svg.append(pattern, node('rect', { width: '100%', height: '100%', fill: 'url(#wallpaper)' }));
  return svg;
}

export function createWallpaper(wallpaper: Wallpaper): Element {
  const element = wallpaper.kind === 'tile' ? tiled(wallpaper.pixels, wallpaper.scale) : el('div');
  element.setAttribute('class', 'wallpaper');
  element.setAttribute('aria-hidden', 'true');
  if (wallpaper.kind === 'picture' && element instanceof HTMLElement) {
    element.classList.add(`wallpaper--${wallpaper.fit}`);
    const { href } = new URL(wallpaper.file, document.baseURI);
    element.style.backgroundImage = `url(${JSON.stringify(href)})`;
  }
  return element;
}
