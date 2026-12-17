import { el } from '../ui/element.ts';
import { GLYPHS } from '../icons/glyphs.ts';
import { pixelDrawing, pixelIcon } from '../icons/pixel.ts';
import type { WindowDefinition } from './app.ts';
import { onDrag } from './drag.ts';
import { move, resize, type Rect, type Size } from './geometry.ts';
import { onDoubleTap } from './taps.ts';
import type { Windows, WindowState } from './windows.ts';

export interface Frame {
  readonly element: HTMLElement;
  readonly body: HTMLElement;
  render(state: WindowState, view: { layer: number; active: boolean }): void;
}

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
  // A double-click is the mouse's. A browser may make one of two touches that are no double tap, such as a long press
  // and a tap, so fingers and pens have their own.
  let pressedWith: string | undefined;
  bar.addEventListener('pointerdown', (event) => (pressedWith = event.pointerType));
  bar.addEventListener('dblclick', (event) => {
    const onButton = (event.target as Element).closest('button');
    if (pressedWith === 'mouse' && !onButton) windows.toggleMaximised(app.id);
  });
  onDoubleTap(bar, () => windows.toggleMaximised(app.id), signal);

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
