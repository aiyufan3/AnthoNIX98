import { el } from '../ui/element.ts';
import { GLYPHS } from '../icons/glyphs.ts';
import { pixelDrawing, pixelIcon } from '../icons/pixel.ts';
import type { WindowDefinition } from './app.ts';
import { onDrag } from './drag.ts';
import { move, resize, type Rect, type Size } from './geometry.ts';
import type { Windows, WindowState } from './windows.ts';

export interface Frame {
  readonly element: HTMLElement;
  readonly body: HTMLElement;
  render(state: WindowState, view: { layer: number; active: boolean }): void;
}

/** Two taps on the title bar this close in time and place are a double-click, for a finger or a pen. */
const DOUBLE_TAP_MS = 400;
const DOUBLE_TAP_REACH = 24;

const sign = (glyph: keyof typeof GLYPHS) => pixelDrawing(GLYPHS[glyph], 'frame__sign');

const button = (label: string, glyph: keyof typeof GLYPHS, onClick: () => void, extra = '') => {
  const node = el(
    'button',
    { type: 'button', class: `frame__button ${extra}`.trim(), 'aria-label': label },
    sign(glyph),
  );
  node.addEventListener('click', onClick);
  return node;
};

/** One window's border, title bar and buttons. Everything it does goes through `windows`. */
export function createFrame(
  app: WindowDefinition,
  windows: Windows,
  area: () => Size,
  signal: AbortSignal,
): Frame {
  const titleId = `frame-${app.id}-title`;
  const toggle = button(
    'Maximise',
    'maximise',
    () => windows.toggleMaximised(app.id),
    'frame__toggle',
  );
  const title = el('h2', { id: titleId, class: 'frame__title' }, app.title);
  const bar = el(
    'header',
    { class: 'frame__bar' },
    pixelIcon(app.icon),
    title,
    button('Minimise', 'minimise', () => windows.minimise(app.id)),
    toggle,
    button('Close', 'close', () => windows.close(app.id)),
  );
  const body = el('div', { class: 'frame__body' });
  const grip = el('div', { class: 'frame__grip', 'aria-hidden': 'true' });
  const element = el(
    'section',
    { class: 'frame', role: 'dialog', tabindex: '-1', 'aria-labelledby': titleId },
    bar,
    body,
    grip,
  );
  element.dataset.window = app.id;

  let filled = false;
  let maximised = false;
  let rect: Rect;
  let from: Rect;
  const start = () => {
    from = rect;
    return !filled;
  };
  const moveTo = (dx: number, dy: number) => windows.setRect(app.id, move(from, dx, dy, area()));
  const sizeTo = (dx: number, dy: number) => windows.setRect(app.id, resize(from, dx, dy, area()));
  onDrag(bar, { start, move: moveTo }, signal);
  onDrag(grip, { start, move: sizeTo }, signal);

  // A press anywhere in the window, or Tab into it, brings it to the front.
  for (const type of ['pointerdown', 'focusin'] as const) {
    element.addEventListener(type, () => {
      if (!element.hidden && windows.active() !== app.id) windows.focus(app.id);
    });
  }
  // Pressing the title bar leaves the keyboard where it is inside the window.
  bar.addEventListener('mousedown', (event) => event.preventDefault());
  const onBar = (event: Event) => !(event.target as Element).closest('button');
  // Not every touch screen makes a double-click of two taps, so the bar counts them itself, and a double-click that
  // follows the same two taps does nothing more.
  let down: { x: number; y: number } | undefined;
  let tap: { at: number; x: number; y: number } | undefined;
  let toggledByTaps = -Infinity;
  const near = (a: { x: number; y: number }, b: { x: number; y: number }) =>
    Math.hypot(a.x - b.x, a.y - b.y) <= DOUBLE_TAP_REACH;
  bar.addEventListener('pointerdown', (event) => {
    down = { x: event.clientX, y: event.clientY };
  });
  bar.addEventListener('pointerup', (event) => {
    const here = { at: event.timeStamp, x: event.clientX, y: event.clientY };
    const still = down !== undefined && near(down, here);
    if (event.pointerType === 'mouse' || !onBar(event) || !still) return void (tap = undefined);
    if (tap && here.at - tap.at <= DOUBLE_TAP_MS && near(tap, here)) {
      tap = undefined;
      toggledByTaps = here.at;
      windows.toggleMaximised(app.id);
    } else tap = here;
  });
  bar.addEventListener('dblclick', (event) => {
    if (onBar(event) && event.timeStamp - toggledByTaps > DOUBLE_TAP_MS)
      windows.toggleMaximised(app.id);
  });

  return {
    element,
    body,
    render(state, { layer, active }) {
      rect = state.rect;
      filled = state.maximised;
      element.hidden = state.minimised;
      element.toggleAttribute('data-active', active);
      element.toggleAttribute('data-filled', filled);
      element.toggleAttribute('data-resizable', !filled);
      if (state.maximised !== maximised) {
        maximised = state.maximised;
        toggle.replaceChildren(sign(maximised ? 'restore' : 'maximise'));
        toggle.setAttribute('aria-label', maximised ? 'Restore' : 'Maximise');
      }
      const px = (value: number) => (filled ? '' : `${value}px`);
      Object.assign(element.style, {
        zIndex: String(layer),
        inset: filled ? '0' : `${rect.y}px auto auto ${rect.x}px`,
        width: px(rect.width),
        height: px(rect.height),
      });
    },
  };
}
