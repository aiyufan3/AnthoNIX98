import { el } from '../ui/element.ts';
import { createMenu, type Menu, type MenuEntry } from '../ui/menu.ts';
import { setAttribute } from '../ui/update.ts';

export interface Heading {
  readonly label: string;
  /** Made each time the menu opens, so that its marks show the settings as they are then. */
  readonly entries: () => readonly MenuEntry[];
}

/**
 * A menu bar of 1998: one stop for Tab, the left and right arrows between its headings, and a menu under each that
 * opens with Enter, Space or the down arrow. While one menu is open, the arrows and the mouse move to the others.
 */
export function createMenuBar(headings: readonly Heading[], signal: AbortSignal) {
  const parts: { button: HTMLButtonElement; menu: Menu }[] = [];
  const wrap = (at: number) => (at + parts.length) % parts.length;
  /** The heading Tab comes back to. */
  const stopAt = (at: number) =>
    parts.forEach(({ button }, index) =>
      setAttribute(button, 'tabindex', index === at ? '0' : '-1'),
    );
  /** Moves an open menu to the left as far as it needs to stay inside the window, but never past its left edge. */
  const fit = (menu: HTMLElement) => {
    menu.style.left = '';
    const room = element.getBoundingClientRect();
    const { left, right } = menu.getBoundingClientRect();
    const over = Math.min(right - room.right, left - room.left);
    if (over > 0) menu.style.left = `${-over}px`;
  };
  const openAt = (at: number, first: 0 | -1 | 'none') => {
    const index = wrap(at);
    parts.forEach(({ menu }, other) => other !== index && menu.close());
    stopAt(index);
    parts[index]?.button.focus();
    parts[index]?.menu.open(headings[index]?.entries() ?? [], first);
    if (parts[index]) fit(parts[index].menu.element);
  };

  const element = el('div', { class: 'music__menubar', role: 'menubar', 'aria-label': 'Menu' });
  headings.forEach(({ label }, index) => {
    const id = `music-menu-${label.toLowerCase()}`;
    const button = el(
      'button',
      {
        type: 'button',
        class: 'music__heading',
        role: 'menuitem',
        'aria-haspopup': 'menu',
        'aria-expanded': 'false',
        'aria-controls': id,
        tabindex: index ? '-1' : '0',
      },
      label,
    );
    const menu = createMenu(label, signal, {
      changed: (open) => button.setAttribute('aria-expanded', String(open)),
      returnFocus: () => button.focus(),
      owns: (node) => button.contains(node),
      sideways: (by) => openAt(index + by, 0),
      marks: true,
    });
    menu.element.id = id;
    parts.push({ button, menu });

    // A click from the keyboard opens with the first item under the keyboard; from a mouse, with none.
    button.addEventListener('click', (event) => {
      if (menu.isOpen()) menu.close();
      else openAt(index, event.detail ? 'none' : 0);
    });
    // Only a mouse moves between open menus: on a screen the tap that follows would close the menu again.
    button.addEventListener('pointerenter', (event) => {
      if (event.pointerType !== 'mouse' || menu.isOpen()) return;
      if (parts.some((part) => part.menu.isOpen())) openAt(index, 'none');
    });
    button.addEventListener('keydown', (event) => {
      const to = {
        ArrowRight: index + 1,
        ArrowLeft: index - 1,
        Home: 0,
        End: parts.length - 1,
      }[event.key];
      if (to !== undefined) {
        event.preventDefault();
        stopAt(wrap(to));
        parts[wrap(to)]?.button.focus();
      } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        openAt(index, event.key === 'ArrowUp' ? -1 : 0);
      }
    });
    element.append(el('span', { class: 'music__menu', role: 'none' }, button, menu.element));
  });
  return { element };
}
