export interface Size {
  readonly width: number;
  readonly height: number;
}

export interface Rect extends Size {
  readonly x: number;
  readonly y: number;
}

export const MIN_SIZE: Size = { width: 240, height: 140 };
const CASCADE_STEP = 24;
const CASCADE_LENGTH = 6;

const between = (value: number, low: number, high: number) =>
  Math.round(Math.max(low, Math.min(value, Math.max(low, high))));

/** Shrinks and moves a rectangle until all of it is inside the area. */
export function fit(rect: Rect, area: Size): Rect {
  const width = Math.min(rect.width, area.width);
  const height = Math.min(rect.height, area.height);
  return {
    width,
    height,
    x: between(rect.x, 0, area.width - width),
    y: between(rect.y, 0, area.height - height),
  };
}

/** The middle of the area, each next window a step further down and right. */
export function place(size: Size, area: Size, opened: number): Rect {
  const shift = (opened % CASCADE_LENGTH) * CASCADE_STEP;
  return fit(
    {
      ...size,
      x: (area.width - size.width) / 2 + shift,
      y: (area.height - size.height) / 3 + shift,
    },
    area,
  );
}

export const move = (rect: Rect, dx: number, dy: number, area: Size): Rect =>
  fit({ ...rect, x: rect.x + dx, y: rect.y + dy }, area);

export const resize = (rect: Rect, dx: number, dy: number, area: Size): Rect => ({
  ...rect,
  width: between(rect.width + dx, MIN_SIZE.width, area.width - rect.x),
  height: between(rect.height + dy, MIN_SIZE.height, area.height - rect.y),
});
