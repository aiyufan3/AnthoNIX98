import type { Rect, Size } from './geometry.ts';

export interface Cell {
  readonly column: number;
  readonly row: number;
}

export const CELL: Size = { width: 92, height: 88 };
export const EDGE = 8;

const key = ({ column, row }: Cell) => `${column},${row}`;

export const gridSize = (area: Size) => ({
  columns: Math.max(1, Math.floor((area.width - EDGE) / CELL.width)),
  rows: Math.max(1, Math.floor((area.height - EDGE) / CELL.height)),
});

export const cellRect = ({ column, row }: Cell): Rect => ({
  ...CELL,
  x: EDGE + column * CELL.width,
  y: EDGE + row * CELL.height,
});

/** The cell whose corner is nearest to a point. */
export const cellAt = (x: number, y: number): Cell => ({
  column: Math.round((x - EDGE) / CELL.width),
  row: Math.round((y - EDGE) / CELL.height),
});

/**
 * Gives every id a cell of its own: the one it wants when that is free and on the screen, or else the nearest free
 * one. An id that wants none takes the next free cell, down each column in turn.
 */
export function arrange(
  ids: readonly string[],
  area: Size,
  wanted: ReadonlyMap<string, Cell> = new Map(),
): Map<string, Cell> {
  const { columns, rows } = gridSize(area);
  const taken = new Set<string>();
  const placed = new Map<string, Cell>();
  const cells: Cell[] = [];
  // Past the last column when there are more icons than cells, so none share one.
  const needed = Math.max(columns, Math.ceil(ids.length / rows));
  for (let column = 0; column < needed; column++)
    for (let row = 0; row < rows; row++) cells.push({ column, row });

  const put = (id: string, cell: Cell) => {
    taken.add(key(cell));
    placed.set(id, cell);
  };
  for (const id of ids) {
    const want = wanted.get(id);
    if (!want) continue;
    const away = (cell: Cell) => (cell.column - want.column) ** 2 + (cell.row - want.row) ** 2;
    const free = cells.filter((cell) => !taken.has(key(cell)));
    put(
      id,
      free.reduce((best, cell) => (away(cell) < away(best) ? cell : best)),
    );
  }
  for (const id of ids) {
    const next = cells.find((cell) => !taken.has(key(cell)));
    if (!placed.has(id) && next) put(id, next);
  }
  return placed;
}

/** The rectangle between two corners, whichever way it was drawn. */
export const between = (x1: number, y1: number, x2: number, y2: number): Rect => ({
  x: Math.min(x1, x2),
  y: Math.min(y1, y2),
  width: Math.abs(x2 - x1),
  height: Math.abs(y2 - y1),
});

export const touches = (a: Rect, b: Rect) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

/** The icon to go to from `from` with an arrow key: the nearest one that way. */
export function neighbour(
  from: string,
  arrow: string,
  placed: ReadonlyMap<string, Cell>,
): string | undefined {
  const here = placed.get(from);
  const step = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[
    arrow
  ];
  if (!here || !step) return undefined;
  const [dx = 0, dy = 0] = step;
  let best: { id: string; score: number } | undefined;
  for (const [id, cell] of placed) {
    const [x, y] = [cell.column - here.column, cell.row - here.row];
    const ahead = x * dx + y * dy;
    if (ahead <= 0) continue;
    const score = ahead + 3 * Math.abs(x * dy + y * dx);
    if (!best || score < best.score) best = { id, score };
  }
  return best?.id;
}
