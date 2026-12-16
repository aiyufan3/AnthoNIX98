import { expect, test } from 'vitest';
import { arrange, between, cellAt, cellRect, neighbour, touches } from '../../src/shell/grid.ts';

const area = { width: 400, height: 290 };
const ids = ['a', 'b', 'c', 'd', 'e'];
const distinct = (placed: Map<string, { column: number; row: number }>) =>
  new Set([...placed.values()].map(({ column, row }) => `${column},${row}`)).size;

test('icons fill each column in turn', () => {
  const placed = arrange(ids, area);
  expect(placed.get('c')).toEqual({ column: 0, row: 2 });
  expect(placed.get('d')).toEqual({ column: 1, row: 0 });
});

test('an icon dropped on another goes to the nearest free cell', () => {
  const placed = arrange(
    ids,
    area,
    new Map([
      ['a', { column: 2, row: 1 }],
      ['b', { column: 2, row: 1 }],
    ]),
  );
  expect(placed.get('a')).toEqual({ column: 2, row: 1 });
  expect(placed.get('b')).not.toEqual({ column: 2, row: 1 });
  expect(distinct(placed)).toBe(5);
});

test('a place off the screen is brought back, and icons never share a cell', () => {
  const placed = arrange(ids, area, new Map([['a', { column: 99, row: -4 }]]));
  expect(placed.get('a')).toEqual({ column: 3, row: 0 });
  expect(distinct(arrange(ids, { width: 10, height: 10 }))).toBe(5);
});

test('a cell and its corner match', () => {
  const { x, y } = cellRect({ column: 2, row: 1 });
  expect(cellAt(x + 20, y - 20)).toEqual({ column: 2, row: 1 });
});

test('a selection box can be drawn in any direction', () => {
  expect(between(50, 60, 10, 20)).toEqual({ x: 10, y: 20, width: 40, height: 40 });
  expect(touches(between(0, 0, 30, 30), cellRect({ column: 0, row: 0 }))).toBe(true);
  expect(touches(between(0, 0, 5, 5), cellRect({ column: 0, row: 0 }))).toBe(false);
});

test('arrow keys go to the nearest icon that way', () => {
  const placed = arrange(ids, area);
  expect(neighbour('a', 'ArrowDown', placed)).toBe('b');
  expect(neighbour('b', 'ArrowRight', placed)).toBe('e');
  expect(neighbour('a', 'ArrowLeft', placed)).toBeUndefined();
  expect(neighbour('a', 'x', placed)).toBeUndefined();
});
