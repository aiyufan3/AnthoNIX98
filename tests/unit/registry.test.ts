import { expect, test, vi } from 'vitest';
import { ICONS, pixelPaths, readPixels, type IconName } from '../../src/icons/pixel.ts';
import { builtIn, defineWindow, type WindowDefinition } from '../../src/public.ts';
import { loadWindow, windowsById } from '../../src/shell/app.ts';
import { applyTheme } from '../../src/shell/theme.ts';
import { site } from '../../site.config.ts';
import { windows } from '../../windows.config.ts';

test('every window has its own id, and its module exports mount', async () => {
  expect(windowsById(windows).size).toBe(windows.length);
  expect(() => windowsById([...windows, builtIn.about, builtIn.about])).toThrow('id "about"');
  for (const window of [...windows, ...Object.values(builtIn)])
    expect(typeof (await loadWindow(window)).mount, window.id).toBe('function');
});

test('a window that cannot work says what is wrong with it', () => {
  const good: WindowDefinition = {
    id: 'notes',
    title: 'Notes',
    icon: 'book',
    size: { width: 300, height: 200 },
    mount() {},
  };
  expect(defineWindow(good)).toBe(good);
  for (const id of ['Notes', 'my notes', '', '../x', '1st'])
    expect(() => defineWindow({ ...good, id }), id).toThrow('lower-case');
  expect(() => defineWindow({ ...good, title: ' ' })).toThrow('needs a title');
  expect(() => defineWindow({ ...good, size: { width: 0, height: 9 } })).toThrow('needs a size');
});

test('every icon is a 16 by 16 grid in known colours', () => {
  const own = [site.icon, ...windows.map(({ icon }) => icon)].flatMap((icon) =>
    typeof icon === 'string' ? [] : icon.pixels,
  );
  const drawings = [...(Object.keys(ICONS) as IconName[]).map((name) => ICONS[name]), ...own];
  for (const drawing of drawings) {
    const rows = readPixels(drawing);
    expect(rows, drawing).toHaveLength(16);
    expect(rows[0], drawing).toHaveLength(16);
    expect(pixelPaths(rows).size).toBeGreaterThan(0);
  }
});

test('a drawing with a short line or an unknown letter is refused', () => {
  expect(() => readPixels('kk\nk')).toThrow('same number of letters');
  expect(() => readPixels(' ')).toThrow();
  expect(() => pixelPaths(['k?'])).toThrow('"?"');
});

test('a theme changes the colours it names, and refuses what is not a colour', () => {
  vi.stubGlobal('CSS', { supports: (_: string, value: string) => value.startsWith('#') });
  const setProperty = vi.fn();
  const root = { style: { setProperty } } as unknown as HTMLElement;
  applyTheme({ desktop: '#204060', 'title-end': '#000' }, root);
  expect(setProperty.mock.calls).toEqual([
    ['--color-desktop', '#204060'],
    ['--color-title-end', '#000'],
  ]);
  expect(() => applyTheme({ face: 'greyish' }, root)).toThrow('"greyish" is not a colour (face)');
  vi.unstubAllGlobals();
});
