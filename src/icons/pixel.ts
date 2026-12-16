/** What each letter of a drawing stands for. A dot is see-through. */
const PALETTE: Readonly<Record<string, string>> = {
  k: '--icon-ink',
  w: '--icon-paper',
  g: '--icon-face',
  s: '--icon-shade',
  t: '--icon-screen',
  r: '--icon-red',
  b: '--icon-blue',
  n: '--icon-green',
  d: '--color-desktop-deep',
};

/** Drawn for this project, 16 by 16, one letter per pixel. */
export const ICONS = {
  floppy: `
................
.kkkkkkkkkkkkk..
.kbkwwwwwwwkbbk.
.kbkwrrrrrwkbbk.
.kbkwwwwwwwkbbk.
.kbkwssssswkbbk.
.kbkwwwwwwwkbbk.
.kbbkkkkkkkbbbk.
.kbbbbbbbbbbbbk.
.kbbkkkkkkkkbbk.
.kbbkggggkgkbbk.
.kbbkggggkgkbbk.
.kbbkggggkgkbbk.
.kkkkkkkkkkkkkk.
................
................`,
  clock: `
................
.....kkkkkk.....
...kkwwwwwwkk...
..kwwwwkwwwwwk..
..kwwwwkwwwwwk..
.kwwwwwkwwwwwwk.
.kwwwwwkwwwwwwk.
.kwwwwwkwwwwwwk.
.kwwwwwkkkkwwwk.
.kwwwwwwwwwwwwk.
.kwwwwwwwwwwwwk.
..kwwwwwwwwwwk..
..kwwwwwwwwwwk..
...kkwwwwwwkk...
.....kkkkkk.....
................`,
  computer: `
................
..kkkkkkkkkkkk..
..kwwwwwwwwwwk..
..kwttttttttsk..
..kwtwttttttsk..
..kwttwtttttsk..
..kwtwttwwttsk..
..kwttttttttsk..
..kssssssssssk..
..kkkkkkkkkkkk..
......kggk......
.kkkkkkkkkkkkkk.
.kwwwwwwwwwwwwk.
.kggggggggrgggk.
.kkkkkkkkkkkkkk.
................`,
  terminal: `
................
.kkkkkkkkkkkkkk.
.kbbbbbbbbbwwwk.
.kkkkkkkkkkkkkk.
.kkkkkkkkkkkkkk.
.kkwkkkkkkkkkkk.
.kkkwkkkkkkkkkk.
.kkkkwkkkkkkkkk.
.kkkwkkkkkkkkkk.
.kkwkkwwwwkkkkk.
.kkkkkkkkkkkkkk.
.kkkkkkkkkkkkkk.
.kssssssssssssk.
.kkkkkkkkkkkkkk.
................
................`,
  book: `
................
.kkkkkk..kkkkkk.
kwwwwwwkkwwwwwwk
kwssssswwssssswk
kwwwwwwkkwwwwwwk
kwssssswwsssswwk
kwwwwwwkkwwwwwwk
kwssssswwssssswk
kwwwwwwkkwwwwwwk
kwssswwwwssswwwk
kwwwwwwkkwwwwwwk
kwwwwwwkkwwwwwwk
krrrrrrkkrrrrrrk
.kkkkkkkkkkkkkk.
................
................`,
  power: `
................
.......kk.......
.......kk.......
....kk.kk.kk....
...kk..kk..kk...
..kk...kk...kk..
..kk...kk...kk..
..kk...kk...kk..
..kk........kk..
..kk........kk..
..kk........kk..
...kk......kk...
....kkk..kkk....
......kkkk......
................
................`,
  speech: `
................
..kkkkkkkkkkkk..
.kwwwwwwwwwwwwk.
kwwwwwwwwwwwwwwk
kwwbbbbbbbbbbwwk
kwwwwwwwwwwwwwwk
kwwbbbbbbbwwwwwk
kwwwwwwwwwwwwwwk
kwwbbbbbbbbbwwwk
kwwwwwwwwwwwwwwk
.kwwwwwwwwwwwwk.
..kkkwwkkkkkkk..
...kwwk.........
...kwk..........
...kk...........
................`,
  drawers: `
................
.kkkkkkkkkkkkkk.
.kwwwwwwwwwwwwk.
.kwggggggggggsk.
.kwgggkkkkgggsk.
.kwgggkwwkgggsk.
.kwggggggggggsk.
.kssssssssssssk.
.kwwwwwwwwwwwwk.
.kwggggggggggsk.
.kwgggkkkkgggsk.
.kwgggkwwkgggsk.
.kwggggggggggsk.
.kssssssssssssk.
.kkkkkkkkkkkkkk.
................`,
  sliders: `
................
.kkkkkkkkkkkkkk.
.kwwwwwwwwwwwwk.
.kwggkggkggkgsk.
.kwggkgbbbgkgsk.
.kwggkgbbbgkgsk.
.kwggkggkggkgsk.
.kwgrrrgkggkgsk.
.kwgrrrgkggkgsk.
.kwggkggkgnnnsk.
.kwggkggkgnnnsk.
.kwggkggkggkgsk.
.kssssssssssssk.
.kkkkkkkkkkkkkk.
................
................`,
} as const;

export type IconName = keyof typeof ICONS;

/** One of the icons above by its name, or your own drawing of 16 lines with 16 letters. */
export type Icon = IconName | { readonly pixels: string };

const SVG = 'http://www.w3.org/2000/svg';

/** A drawing as rows of letters. Every row has to be as long as the first. */
export function readPixels(pixels: string): string[] {
  const rows = pixels
    .trim()
    .split('\n')
    .map((row) => row.trim());
  if (!rows[0] || rows.some((row) => row.length !== rows[0]?.length))
    throw new Error(
      `Every line of a drawing needs the same number of letters:\n${rows.join('\n')}`,
    );
  return rows;
}

/** A drawing as one path for each colour. */
export function pixelPaths(rows: readonly string[]): Map<string, string> {
  const paths = new Map<string, string>();
  rows.forEach((row, y) =>
    [...row].forEach((letter, x) => {
      if (letter === '.') return;
      const colour = PALETTE[letter];
      if (!colour) throw new Error(`A drawing uses the letter "${letter}", which has no colour.`);
      paths.set(colour, `${paths.get(colour) ?? ''}M${x} ${y}h1v1h-1z`);
    }),
  );
  return paths;
}

export function drawPixels(pixels: string) {
  const rows = readPixels(pixels);
  const paths = [...pixelPaths(rows)].map(([colour, d]) => {
    const path = document.createElementNS(SVG, 'path');
    path.setAttribute('d', d);
    path.style.fill = `var(${colour})`;
    return path;
  });
  return { width: rows[0]?.length ?? 0, height: rows.length, paths };
}

export function pixelIcon(icon: Icon): SVGSVGElement {
  const { width, height, paths } = drawPixels(typeof icon === 'string' ? ICONS[icon] : icon.pixels);
  if (width !== 16 || height !== 16) throw new Error('An icon is 16 lines with 16 letters each.');
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('class', 'pixel-icon');
  svg.setAttribute('viewBox', '0 0 16 16');
  svg.setAttribute('shape-rendering', 'crispEdges');
  svg.setAttribute('aria-hidden', 'true');
  svg.append(...paths);
  return svg;
}
