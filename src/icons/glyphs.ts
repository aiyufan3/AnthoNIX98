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
