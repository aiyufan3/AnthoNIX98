import { expect, test } from 'vitest';
import { MEDIA } from '../../src/icons/glyphs.ts';
import { readPixels } from '../../src/icons/pixel.ts';

test('every key sign is 10 by 8 in ink alone', () => {
  for (const [name, glyph] of Object.entries(MEDIA)) {
    const rows = readPixels(glyph);
    expect(rows, name).toHaveLength(8);
    expect(
      rows.every((row) => row.length === 10 && /^[k.]+$/.test(row)),
      name,
    ).toBe(true);
  }
});

test('the keys of the second row are drawn, Skip Backwards as the mirror of Skip Forwards', () => {
  expect(Object.keys(MEDIA).sort()).toEqual([
    'back',
    'forward',
    'next',
    'pause',
    'play',
    'previous',
    'stop',
  ]);
  const mirror = (glyph: string) => readPixels(glyph).map((row) => [...row].reverse().join(''));
  // Two arrows each, without the bar of Previous Track and Next Track.
  expect(mirror(MEDIA.forward)).toEqual(readPixels(MEDIA.back));
  for (const glyph of [MEDIA.back, MEDIA.forward])
    expect(readPixels(glyph).filter((row) => row.split('k').length - 1 === 8)).toHaveLength(2);
});
