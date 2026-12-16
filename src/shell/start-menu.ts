import { pixelIcon, type Icon } from '../icons/pixel.ts';
import { el } from '../ui/element.ts';
import { createMenu, type MenuEntry } from '../ui/menu.ts';

/** The Start button and its menu. */
export function createStartMenu(
  name: string,
  icon: Icon,
  entries: readonly MenuEntry[],
  signal: AbortSignal,
) {
  const button = el(
    'button',
    {
      type: 'button',
      class: 'bar__start',
      'aria-haspopup': 'menu',
      'aria-controls': 'start-menu',
      'aria-expanded': 'false',
    },
    pixelIcon(icon),
    'Start',
  );
  const menu = createMenu('Start', signal, {
    changed: (open) => button.setAttribute('aria-expanded', String(open)),
    returnFocus: () => button.focus(),
    owns: (node) => button.contains(node),
  });
  menu.element.id = 'start-menu';
  menu.element.classList.add('menu--start');
  menu.element.dataset.brand = name;

  button.addEventListener('click', (event) => {
    if (menu.isOpen()) menu.close();
    else menu.open(entries, event.detail ? 'none' : 0);
  });
  button.addEventListener('keydown', (event) => {
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
    event.preventDefault();
    menu.open(entries, event.key === 'ArrowUp' ? -1 : 0);
  });

  return { button, menu: menu.element };
}
