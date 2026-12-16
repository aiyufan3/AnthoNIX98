/** Icons drawn for this project as 16 by 16 grids, one letter per pixel. */
const PALETTE: Readonly<Record<string, string>> = {
  k: '--icon-ink',
  w: '--icon-paper',
  g: '--icon-face',
  s: '--icon-shade',
  t: '--icon-screen',
  r: '--icon-red',
  b: '--icon-blue',
  n: '--icon-green',
};

export const ICONS = {
  spider: `
................
.k............k.
..k..k....k..k..
...k..k..k..k...
....k.kkkk.k....
.....kkkkkk.....
.kkkkkrkkrkkkkk.
.....kkkkkk.....
....kkkkkkkk....
.kkkkkkkkkkkkkk.
....kkkkkkkk....
...k.kkkkkk.k...
..k...kkkk...k..
.k..k......k..k.
...k........k...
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
  page: `
................
...kkkkkkkk.....
...kwwwwwwkk....
...kwwwwwwkwk...
...kwrrrwwkkkk..
...kwwwwwwwwwk..
...kwssssssswk..
...kwwwwwwwwwk..
...kwssssssswk..
...kwwwwwwwwwk..
...kwsssssswwk..
...kwwwwwwwwwk..
...kwwwwwnnnwk..
...kwwwwwwwwwk..
...kkkkkkkkkkk..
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

/** The grid as one SVG path per colour. */
export function iconPaths(name: IconName): Map<string, string> {
  const paths = new Map<string, string>();
  ICONS[name]
    .trim()
    .split('\n')
    .forEach((row, y) =>
      [...row].forEach((letter, x) => {
        if (letter === '.') return;
        const colour = PALETTE[letter];
        if (!colour) throw new Error(`${name} uses an unknown colour: ${letter}`);
        paths.set(colour, `${paths.get(colour) ?? ''}M${x} ${y}h1v1h-1z`);
      }),
    );
  return paths;
}

const SVG = 'http://www.w3.org/2000/svg';

export function pixelIcon(name: IconName): SVGSVGElement {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('class', 'pixel-icon');
  svg.setAttribute('viewBox', '0 0 16 16');
  svg.setAttribute('shape-rendering', 'crispEdges');
  svg.setAttribute('aria-hidden', 'true');
  for (const [colour, d] of iconPaths(name)) {
    const path = document.createElementNS(SVG, 'path');
    path.setAttribute('d', d);
    path.style.fill = `var(${colour})`;
    svg.append(path);
  }
  return svg;
}
