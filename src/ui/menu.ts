import { pixelIcon, type IconName } from '../icons/pixel.ts';
import { el } from './element.ts';

export interface MenuEntry {
  readonly label: string;
  readonly icon?: IconName;
  readonly run: () => void;
}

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
  const itemFor = (entry: MenuEntry) => {
    const item = el(
      'button',
      { type: 'button', class: 'menu__item', role: 'menuitem', tabindex: '-1' },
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
      items = entries.map(itemFor);
      element.replaceChildren(...items);
      element.hidden = false;
      hooks.changed?.(true);
      (first === 'none' ? element : items.at(first))?.focus();
    },
  };
}
