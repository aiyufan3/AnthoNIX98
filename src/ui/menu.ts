import { MARKS } from '../icons/glyphs.ts';
import { pixelDrawing, pixelIcon, type Icon } from '../icons/pixel.ts';
import { el } from './element.ts';

export interface MenuEntry {
  readonly label: string;
  readonly icon?: Icon;
  readonly run: () => void;
  /** A setting that is on or off, or one of several choices of which one is on. */
  readonly choice?: 'check' | 'radio';
  readonly checked?: boolean;
  /** A line goes before it, between two groups. */
  readonly divided?: boolean;
}

const ROLES = { check: 'menuitemcheckbox', radio: 'menuitemradio' } as const;

export interface Menu {
  readonly element: HTMLElement;
  readonly isOpen: () => boolean;
  /** Opens with the first item focused, the last with -1, or no item for a mouse. */
  open(entries: readonly MenuEntry[], first?: 0 | -1 | 'none'): void;
  close(): void;
}

/** A list of commands with arrow keys, Home, End, Escape and Tab. It closes on a press anywhere else. */
export function createMenu(
  label: string,
  signal: AbortSignal,
  hooks: {
    changed?: (open: boolean) => void;
    returnFocus: () => void;
    owns?: (node: Node) => boolean;
    /** The left or right arrow, in a menu of a menu bar: the menu beside it opens in its place. */
    sideways?: (by: 1 | -1) => void;
    /** Every item keeps room for a mark, as in a menu bar, so that the words of all its menus line up. */
    marks?: boolean;
  },
): Menu {
  const element = el('div', {
    class: 'menu',
    role: 'menu',
    tabindex: '-1',
    'aria-label': label,
    hidden: true,
  });
  let items: HTMLButtonElement[] = [];

  const close = () => {
    if (element.hidden !== false) return;
    element.hidden = true;
    hooks.changed?.(false);
  };
  /** With `marked`, the item keeps room for a mark, so that every label in the menu starts at the same place. */
  const itemFor = (entry: MenuEntry, marked: boolean) => {
    const mark = el('span', { class: 'menu__mark' });
    if (entry.checked) mark.append(pixelDrawing(MARKS[entry.choice ?? 'check'], 'menu__sign'));
    const item = el(
      'button',
      {
        type: 'button',
        class: 'menu__item',
        role: entry.choice ? ROLES[entry.choice] : 'menuitem',
        tabindex: '-1',
        ...(entry.choice && { 'aria-checked': String(entry.checked === true) }),
      },
      ...(marked ? [mark] : []),
      ...(entry.icon ? [pixelIcon(entry.icon)] : []),
      entry.label,
    );
    // One highlight, shared by the mouse and the arrow keys.
    item.addEventListener('pointermove', () => item.focus({ preventScroll: true }));
    item.addEventListener('click', () => {
      close();
      hooks.returnFocus();
      entry.run();
    });
    return item;
  };

  element.addEventListener('contextmenu', (event) => event.preventDefault());
  element.addEventListener('keydown', (event) => {
    const at = items.indexOf(document.activeElement as HTMLButtonElement);
    const next = { ArrowDown: at + 1, ArrowUp: Math.max(at, 0) - 1, Home: 0, End: -1 }[event.key];
    event.stopPropagation();
    if (next !== undefined) {
      event.preventDefault();
      items.at(next === items.length ? 0 : next)?.focus();
    } else if (event.key === 'Escape') {
      close();
      hooks.returnFocus();
    } else if (event.key === 'Tab') close();
    else if (hooks.sideways && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
      event.preventDefault();
      close();
      hooks.sideways(event.key === 'ArrowLeft' ? -1 : 1);
    }
  });
  document.addEventListener(
    'pointerdown',
    (event) => {
      const target = event.target as Node;
      if (!element.contains(target) && !hooks.owns?.(target)) close();
    },
    { signal, capture: true },
  );

  return {
    element,
    isOpen: () => element.hidden === false,
    close,
    open(entries, first = 0) {
      const marked = hooks.marks === true || entries.some((entry) => entry.choice);
      items = entries.map((entry) => itemFor(entry, marked));
      element.replaceChildren(
        ...items.flatMap((item, at) =>
          entries[at]?.divided
            ? [el('div', { class: 'menu__rule', role: 'separator' }), item]
            : item,
        ),
      );
      element.hidden = false;
      hooks.changed?.(true);
      (first === 'none' ? element : items.at(first))?.focus();
    },
  };
}
