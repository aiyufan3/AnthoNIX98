import { expect, test } from 'vitest';
import { COLON, digitPixels } from '../../src/icons/digits.ts';
import { MEDIA } from '../../src/icons/glyphs.ts';
import { readPixels } from '../../src/icons/pixel.ts';

/** Which of the seven segments are lit, by the letter of the template. */
const lit = (char: string) => {
  const rows = readPixels(digitPixels(char));
  const at = (x: number, y: number) => rows[y]?.[x];
  return {
    a: at(1, 0),
    b: at(6, 1),
    c: at(6, 6),
    d: at(1, 10),
    e: at(0, 6),
    f: at(0, 1),
    g: at(1, 5),
  };
};

test('a digit lights its own segments and shows the rest as ghosts', () => {
  expect(Object.values(lit('8'))).toEqual(Array(7).fill('k'));
  expect(lit('-')).toEqual({ a: 's', b: 's', c: 's', d: 's', e: 's', f: 's', g: 'k' });
  expect(lit('1')).toEqual({ a: 's', b: 'k', c: 'k', d: 's', e: 's', f: 's', g: 's' });
  expect(lit('7')).toEqual({ a: 'k', b: 'k', c: 'k', d: 's', e: 's', f: 's', g: 's' });
  expect(Object.values(lit(' '))).toEqual(Array(7).fill('s'));
  for (const char of [...'0123456789- ']) {
    const rows = readPixels(digitPixels(char));
    expect(rows, char).toHaveLength(11);
    expect(
      rows.every((row) => row.length === 7 && /^[ks.]+$/.test(row)),
      char,
    ).toBe(true);
  }
});

test('the colon is two dots, and every key sign is 10 by 8 in ink alone', () => {
  const colon = readPixels(COLON);
  expect(colon).toHaveLength(11);
  expect(colon.every((row) => row.length === 3)).toBe(true);
  const dots = colon.flatMap((row, y) =>
    [...row].flatMap((letter, x) => (letter === 'k' ? [`${x},${y}`] : [])),
  );
  expect(dots).toEqual(['1,3', '1,7']);
  for (const [name, glyph] of Object.entries(MEDIA)) {
    const rows = readPixels(glyph);
    expect(rows, name).toHaveLength(8);
    expect(
      rows.every((row) => row.length === 10 && /^[k.]+$/.test(row)),
      name,
    ).toBe(true);
  }
});
