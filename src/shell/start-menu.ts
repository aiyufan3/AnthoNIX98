import { el } from '../ui/element.ts';
import { pixelIcon, type IconName } from '../icons/pixel.ts';

export interface MenuEntry {
  readonly label: string;
  readonly icon: IconName;
  readonly run: () => void;
}

/** The Start button and its menu: click, arrow keys, Home, End, Escape and Tab. */
export function createStartMenu(entries: readonly MenuEntry[], signal: AbortSignal) {
  const menu = el('div', { class: 'menu', id: 'start-menu', role: 'menu', 'aria-label': 'Start' });
  const button = el(
    'button',
    {
      type: 'button',
      class: 'bar__start',
      'aria-haspopup': 'menu',
      'aria-controls': menu.id,
    },
    pixelIcon('spider'),
    'Start',
  );

  const setOpen = (open: boolean) => {
    menu.hidden = !open;
    button.setAttribute('aria-expanded', String(open));
  };
  const items = entries.map((entry) => {
    const item = el(
      'button',
      { type: 'button', class: 'menu__item', role: 'menuitem', tabindex: '-1' },
      pixelIcon(entry.icon),
      entry.label,
    );
    item.addEventListener('click', () => {
      setOpen(false);
      button.focus();
      entry.run();
    });
    return item;
  });
  menu.append(...items);
  setOpen(false);

  button.addEventListener('click', () => {
    setOpen(menu.hidden !== false);
    if (!menu.hidden) items[0]?.focus();
  });
  button.addEventListener('keydown', (event) => {
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
    event.preventDefault();
    setOpen(true);
    items.at(event.key === 'ArrowUp' ? -1 : 0)?.focus();
  });
  menu.addEventListener('keydown', (event) => {
    const at = items.indexOf(document.activeElement as HTMLButtonElement);
    const next = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: -1 }[event.key];
    if (next !== undefined) {
      event.preventDefault();
      items.at(next === items.length ? 0 : next)?.focus();
    } else if (event.key === 'Escape') {
      setOpen(false);
      button.focus();
    } else if (event.key === 'Tab') setOpen(false);
  });
  document.addEventListener(
    'pointerdown',
    (event) => {
      const target = event.target as Node;
      if (!menu.contains(target) && !button.contains(target)) setOpen(false);
    },
    { signal },
  );

  return { button, menu };
}
