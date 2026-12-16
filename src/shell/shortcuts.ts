import { pixelIcon } from '../icons/pixel.ts';
import { el } from '../ui/element.ts';
import { createMenu } from '../ui/menu.ts';
import type { WindowDefinition } from './app.ts';
import { onDrag } from './drag.ts';
import type { Rect, Size } from './geometry.ts';
import {
  arrange,
  between,
  CELL,
  cellAt,
  cellRect,
  EDGE,
  neighbour,
  touches,
  type Cell,
} from './grid.ts';

/** How far the mouse travels before a press becomes a drag. */
const SLACK = 4;

const place = (node: HTMLElement, { x, y }: { x: number; y: number }) => {
  node.style.left = `${x}px`;
  node.style.top = `${y}px`;
};

/**
 * The icons on the desktop. With a mouse, a press selects, a double-click opens, a drag moves the selected icons and
 * a drag from the background draws a selection box. A tap opens. Arrow keys move between icons and Enter opens.
 */
export function createShortcuts(
  apps: readonly WindowDefinition[],
  open: (id: string) => void,
  release: () => void,
  size: () => Size,
  signal: AbortSignal,
) {
  const ids = apps.map(({ id }) => id);
  const selected = new Set<string>();
  const buttons = new Map<string, HTMLButtonElement>();
  const list = el('ul', { class: 'shortcuts', tabindex: '-1', 'aria-label': 'Desktop' });
  const box = el('div', { class: 'selection', 'aria-hidden': 'true', hidden: true });
  let wanted = new Map<string, Cell>();
  let placed = new Map<string, Cell>();
  let touch = false;
  let adding = false;

  const show = () => {
    for (const [id, button] of buttons) {
      button.toggleAttribute('data-selected', selected.has(id));
      const cell = placed.get(id);
      if (cell) place(button, cellRect(cell));
    }
  };
  const select = (next: Iterable<string>) => {
    const chosen = [...next];
    selected.clear();
    chosen.forEach((id) => selected.add(id));
    show();
  };
  const layout = () => {
    placed = arrange(ids, size(), wanted);
    show();
  };

  const menu = createMenu('Desktop', signal, { returnFocus: () => (origin ?? list).focus() });
  let origin: HTMLElement | undefined;

  for (const app of apps) {
    const button = el(
      'button',
      { type: 'button', class: 'shortcut', 'data-shortcut': app.id },
      pixelIcon(app.icon),
      el('span', {}, app.title),
    );
    buttons.set(app.id, button);
    list.append(el('li', {}, button));

    button.addEventListener('pointerdown', (event) => {
      touch = event.pointerType !== 'mouse';
      if (touch || event.button > 2) return;
      release();
      adding = event.ctrlKey || event.metaKey || event.shiftKey;
      if (adding) {
        select(
          selected.has(app.id)
            ? [...selected].filter((id) => id !== app.id)
            : [...selected, app.id],
        );
      } else if (!selected.has(app.id)) select([app.id]);
    });
    // Enter and Space arrive as a click with no presses.
    button.addEventListener('click', (event) => {
      if (event.detail === 0 && selected.has(app.id)) [...selected].forEach(open);
      else if (event.detail === 0 || touch) open(app.id);
    });
    button.addEventListener('dblclick', () => {
      if (!touch) open(app.id);
    });

    let from = new Map<string, Rect>();
    let last: { x: number; y: number } | undefined;
    onDrag(
      button,
      {
        start: () => {
          last = undefined;
          from = new Map(
            [...selected].map((id) => [id, cellRect(placed.get(id) ?? { column: 0, row: 0 })]),
          );
          return !touch && from.has(app.id);
        },
        move: (dx, dy) => {
          if (!last && Math.hypot(dx, dy) < SLACK) return;
          last = { x: dx, y: dy };
          for (const [id, rect] of from) {
            const node = buttons.get(id);
            if (node) place(node, { x: rect.x + dx, y: rect.y + dy });
          }
        },
        end: (finished) => {
          if (last && finished) {
            const { x: dx, y: dy } = last;
            const others = [...placed].filter(([id]) => !from.has(id));
            const moved = [...from].map(([id, r]) => [id, cellAt(r.x + dx, r.y + dy)] as const);
            // Icons that stayed keep their cells; the moved ones take what is free around where they fell.
            wanted = new Map([...others, ...moved]);
            const order = [...others, ...moved].map(([id]) => id);
            placed = arrange(order, size(), wanted);
            wanted = new Map(placed);
          }
          // A plain press on one of several selected icons leaves only that one.
          if (!last && finished && !adding) select([app.id]);
          last = undefined;
          show();
        },
      },
      signal,
    );
  }

  let corner = { x: 0, y: 0 };
  let kept: string[] = [];
  list.addEventListener('pointerdown', (event) => {
    if (event.target !== list || event.button > 2) return;
    // The desktop takes the keyboard, so its keys work after a press on the background.
    list.focus({ preventScroll: true });
    release();
    if (event.button !== 0) return;
    touch = event.pointerType !== 'mouse';
    const bounds = list.getBoundingClientRect();
    corner = { x: event.clientX - bounds.left, y: event.clientY - bounds.top };
    kept = event.ctrlKey || event.metaKey || event.shiftKey ? [...selected] : [];
    select(kept);
  });
  onDrag(
    list,
    {
      start: (event) => event.target === list && event.pointerType === 'mouse',
      move: (dx, dy) => {
        const { width, height } = size();
        const limit = (value: number, high: number) => Math.max(0, Math.min(value, high));
        const drawn = between(
          corner.x,
          corner.y,
          limit(corner.x + dx, width),
          limit(corner.y + dy, height),
        );
        box.hidden = false;
        place(box, drawn);
        box.style.width = `${drawn.width}px`;
        box.style.height = `${drawn.height}px`;
        const inside = ids.filter((id) => {
          const cell = placed.get(id);
          return cell && touches(drawn, cellRect(cell));
        });
        select([...kept, ...inside]);
      },
      end: () => (box.hidden = true),
    },
    signal,
  );

  list.addEventListener('keydown', (event) => {
    // On the background, the arrow keys carry on from the first selected icon.
    const id = (event.target as HTMLElement).dataset.shortcut ?? [...selected][0];
    if (event.target === list && event.key === 'Enter') [...selected].forEach(open);
    if (event.key === 'Escape') select([]);
    if (event.key.toLowerCase() === 'a' && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      select(ids);
    }
    const next = id && neighbour(id, event.key, placed);
    if (!next) return;
    event.preventDefault();
    select([next]);
    buttons.get(next)?.focus();
  });

  list.addEventListener('contextmenu', (event) => {
    event.preventDefault();
    const button =
      (event.target as HTMLElement).closest<HTMLElement>('[data-shortcut]') ?? undefined;
    const id = button?.dataset.shortcut;
    if (id && !selected.has(id)) select([id]);
    if (!id) select([]);
    origin = button;
    const chosen = [...selected];
    const arrangeAll = () => {
      wanted = new Map();
      layout();
    };
    menu.open(
      [
        ...(id ? [{ label: 'Open', run: () => chosen.forEach(open) }] : []),
        { label: 'Select All', run: () => select(ids) },
        { label: 'Arrange Icons', run: arrangeAll },
      ],
      (event as PointerEvent).pointerType === 'mouse' ? 'none' : 0,
    );
    const bounds = list.getBoundingClientRect();
    // A menu asked for from the keyboard has no pointer position, so it opens on the icon.
    const at = event.clientX || event.clientY ? event : (button?.getBoundingClientRect() ?? bounds);
    const [x, y] =
      'clientX' in at ? [at.clientX, at.clientY] : [at.left + EDGE, at.top + CELL.height / 2];
    const { offsetWidth, offsetHeight } = menu.element;
    place(menu.element, {
      x: Math.max(0, Math.min(x - bounds.left, bounds.width - offsetWidth)),
      y: Math.max(0, Math.min(y - bounds.top, bounds.height - offsetHeight)),
    });
  });

  return { elements: [list, box, menu.element], button: (id: string) => buttons.get(id), layout };
}
