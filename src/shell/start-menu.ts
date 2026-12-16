import { pixelIcon } from '../icons/pixel.ts';
import { el } from '../ui/element.ts';
import { createMenu, type MenuEntry } from '../ui/menu.ts';

/** The Start button and its menu. */
export function createStartMenu(entries: readonly MenuEntry[], signal: AbortSignal) {
  const button = el(
    'button',
    {
      type: 'button',
      class: 'bar__start',
      'aria-haspopup': 'menu',
      'aria-controls': 'start-menu',
      'aria-expanded': 'false',
    },
    pixelIcon('spider'),
    'Start',
  );
  const menu = createMenu('Start', signal, {
    changed: (open) => button.setAttribute('aria-expanded', String(open)),
    returnFocus: () => button.focus(),
    owns: (node) => button.contains(node),
  });
  menu.element.id = 'start-menu';
  menu.element.classList.add('menu--start');

  button.addEventListener('click', () => (menu.isOpen() ? menu.close() : menu.open(entries)));
  button.addEventListener('keydown', (event) => {
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
    event.preventDefault();
    menu.open(entries, event.key === 'ArrowUp' ? -1 : 0);
  });

  return { button, menu: menu.element };
}
