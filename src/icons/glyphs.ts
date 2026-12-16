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

/** The signs on the music window's keys, 10 wide and 8 high, in the same letters. */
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
  repeat: `
.......k..
.kkkkkkkk.
.k.....k..
.k........
........k.
..k.....k.
.kkkkkkkk.
..k.......`,
  sound: `
....k.....
...kk...k.
kkkkk.k.k.
kkkkk.k.k.
kkkkk.k.k.
kkkkk.k.k.
...kk...k.
....k.....`,
  muted: `
....k.....
...kk.....
kkkkk.k..k
kkkkk..kk.
kkkkk..kk.
kkkkk.k..k
...kk.....
....k.....`,
} as const;
