/** The signs on a window's buttons, 10 wide and 8 high. Letters from a font sit wherever that font puts them. */
export const GLYPHS = {
  minimise: `
..........
..........
..........
..........
..........
..........
..kkkkkk..
..kkkkkk..`,
  maximise: `
.kkkkkkkk.
.kkkkkkkk.
.k......k.
.k......k.
.k......k.
.k......k.
.k......k.
.kkkkkkkk.`,
  restore: `
...kkkkkk.
...kkkkkk.
...k....k.
.kkkkkk.k.
.kkkkkk.k.
.k....kkk.
.k....k...
.kkkkkk...`,
  close: `
.kk....kk.
..kk..kk..
...kkkk...
....kk....
....kk....
...kkkk...
..kk..kk..
.kk....kk.`,
} as const;

/** The signs on the music window's keys, 10 wide and 8 high, in the same letters, each in the middle of its square. */
export const MEDIA = {
  play: `
...k......
...kk.....
...kkk....
...kkkk...
...kkkk...
...kkk....
...kk.....
...k......`,
  pause: `
..kk..kk..
..kk..kk..
..kk..kk..
..kk..kk..
..kk..kk..
..kk..kk..
..kk..kk..
..kk..kk..`,
  stop: `
..........
..kkkkkk..
..kkkkkk..
..kkkkkk..
..kkkkkk..
..kkkkkk..
..kkkkkk..
..........`,
  previous: `
k....k...k
k...kk..kk
k..kkk.kkk
k.kkkkkkkk
k.kkkkkkkk
k..kkk.kkk
k...kk..kk
k....k...k`,
  next: `
k...k....k
kk..kk...k
kkk.kkk..k
kkkkkkkk.k
kkkkkkkk.k
kkk.kkk..k
kk..kk...k
k...k....k`,
  back: `
....k...k.
...kk..kk.
..kkk.kkk.
.kkkkkkkk.
.kkkkkkkk.
..kkk.kkk.
...kk..kk.
....k...k.`,
  forward: `
.k...k....
.kk..kk...
.kkk.kkk..
.kkkkkkkk.
.kkkkkkkk.
.kkk.kkk..
.kk..kk...
.k...k....`,
} as const;

/** The arrow on the key of a drop-down list, 10 wide and 8 high, in the middle of its square. */
export const ARROW = `
..........
..........
.kkkkkkkk.
..kkkkkk..
...kkkk...
....kk....
..........
..........`;

/** The marks of menu items that are on: a tick for a setting, a dot for the one chosen of several. */
export const MARKS = {
  check: `
..........
.......k..
......kk..
.k...kkk..
.kk.kkk...
.kkkkk....
..kkk.....
...k......`,
  radio: `
..........
..........
...kkkk...
..kkkkkk..
..kkkkkk..
...kkkk...
..........
..........`,
} as const;
