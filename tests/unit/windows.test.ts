import { beforeEach, expect, test } from 'vitest';
import { fit, MIN_SIZE, move, place, resize } from '../../src/shell/geometry.ts';
import { createWindows, type Windows } from '../../src/shell/windows.ts';

const area = { width: 1000, height: 600 };
const size = { width: 400, height: 300 };
let windows: Windows;
beforeEach(() => {
  windows = createWindows(area);
  for (const id of ['a', 'b', 'c']) windows.open(id, size);
});

test('the last window opened or focused is in front', () => {
  expect(windows.active()).toBe('c');
  windows.focus('a');
  expect(windows.order()).toEqual(['b', 'c', 'a']);
  expect(windows.list().map(({ id }) => id)).toEqual(['a', 'b', 'c']);
});

test('closing goes back to the window used before, not the one opened last', () => {
  windows.focus('a');
  windows.focus('b');
  windows.close('b');
  expect(windows.active()).toBe('a');
});

test('a minimised window is no longer active and never becomes so by itself', () => {
  windows.minimise('c');
  expect(windows.active()).toBe('b');
  windows.close('b');
  windows.close('a');
  expect(windows.active()).toBeUndefined();
  windows.focus('c');
  expect(windows.active()).toBe('c');
});

test('opening an open window brings it back where it was', () => {
  const rect = { x: 5, y: 6, width: 300, height: 200 };
  windows.setRect('a', rect);
  windows.minimise('a');
  windows.open('a', size);
  expect(windows.list()).toHaveLength(3);
  expect(windows.list()[0]).toMatchObject({ rect, minimised: false });
});

test('maximising keeps the size to restore to', () => {
  const before = windows.list()[0]?.rect;
  windows.toggleMaximised('a');
  expect(windows.list()[0]).toMatchObject({ maximised: true, rect: before });
  windows.toggleMaximised('a');
  expect(windows.list()[0]).toMatchObject({ maximised: false, rect: before });
});

test('a smaller screen pulls every window back inside', () => {
  windows.setRect('a', { ...size, x: 600, y: 300 });
  windows.setArea({ width: 320, height: 240 });
  for (const { rect } of windows.list()) {
    expect(rect.x + rect.width).toBeLessThanOrEqual(320);
    expect(rect.y + rect.height).toBeLessThanOrEqual(240);
    expect(Math.min(rect.x, rect.y)).toBeGreaterThanOrEqual(0);
  }
});

test('moving and sizing stay inside the area and above the smallest size', () => {
  const rect = { ...size, x: 100, y: 100 };
  expect(move(rect, -500, -500, area)).toMatchObject({ x: 0, y: 0 });
  expect(move(rect, 5000, 5000, area)).toMatchObject({ x: 600, y: 300 });
  expect(resize(rect, -5000, -5000, area)).toMatchObject(MIN_SIZE);
  expect(resize(rect, 5000, 5000, area)).toMatchObject({ width: 900, height: 500 });
  expect(fit({ x: 0, y: 0, width: 9000, height: 9000 }, area)).toMatchObject(area);
});

test('windows opened one after another do not cover each other exactly', () => {
  const places = [0, 1, 2].map((n) => place(size, area, n));
  expect(new Set(places.map(({ x, y }) => `${x},${y}`)).size).toBe(3);
});

test('a window gets its own size back when the screen grows again', () => {
  const rect = { x: 500, y: 200, width: 450, height: 350 };
  windows.setRect('a', rect);
  windows.setArea({ width: 320, height: 240 });
  windows.setArea(area);
  expect(windows.list()[0]?.rect).toEqual(rect);
});

test('pressing the desktop leaves no window active until one is used', () => {
  windows.release();
  expect(windows.active()).toBeUndefined();
  windows.focus('a');
  expect(windows.active()).toBe('a');
});

test('on a short screen a window too tall for it opens filling it, and keeps a size that fits to restore to', () => {
  const sideways = createWindows({ width: 844, height: 338 });
  sideways.open('tall', { width: 440, height: 560 });
  sideways.open('low', { width: 420, height: 300 });
  const [tall, low] = sideways.list();
  expect(tall).toMatchObject({ maximised: true, rect: { width: 440, height: 338 } });
  expect(low?.maximised).toBe(false);
  // A screen tall enough to use a window cut short leaves it at its own size.
  const tablet = createWindows({ width: 1024, height: 548 });
  tablet.open('tall', { width: 440, height: 560 });
  expect(tablet.list()[0]).toMatchObject({ maximised: false, rect: { height: 548 } });
});
