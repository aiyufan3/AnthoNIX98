/**
 * The digits of the music window's display, drawn as seven segments, 7 wide and 11 high. Each letter of the template
 * names its segment: a at the top, then clockwise b to f, and g across the middle.
 */
const TEMPLATE = `
.aaaaa.
f.....b
f.....b
f.....b
f.....b
.ggggg.
e.....c
e.....c
e.....c
e.....c
.ddddd.`;

const LIT: Readonly<Record<string, string>> = {
  '0': 'abcdef',
  '1': 'bc',
  '2': 'abdeg',
  '3': 'abcdg',
  '4': 'bcfg',
  '5': 'acdfg',
  '6': 'acdefg',
  '7': 'abc',
  '8': 'abcdefg',
  '9': 'abcdfg',
  '-': 'g',
  ' ': '',
};

/**
 * One character as a drawing: lit segments in ink (k), the others as ghosts (s). Every segment letter is replaced,
 * because b, d and g are also colours of a drawing.
 */
export function digitPixels(char: string): string {
  const lit = LIT[char] ?? '';
  return TEMPLATE.replace(/[a-g]/g, (segment) => (lit.includes(segment) ? 'k' : 's'));
}

/** The colon between minutes and seconds, 3 wide and 11 high. */
export const COLON = `
...
...
...
.k.
...
...
...
.k.
...
...
...`;
