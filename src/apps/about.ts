import { site } from '../../site.config.ts';
import { windows } from '../../windows.config.ts';
import type { WindowModule } from '../shell/app.ts';
import { el } from '../ui/element.ts';

export const mount: WindowModule['mount'] = (body, { open }) => {
  const sampler = el('button', { type: 'button', class: 'button' }, 'See the controls');
  sampler.addEventListener('click', () => open('controls'));
  body.append(
    el(
      'div',
      { class: 'prose' },
      el('h1', {}, site.name),
      el('p', {}, site.description),
      el(
        'p',
        { class: 'for-mouse' },
        'Drag a title bar to move a window, or pull its lower right corner to resize it.',
      ),
      ...(windows.some(({ id }) => id === 'controls')
        ? [el('div', { class: 'row' }, sampler)]
        : []),
    ),
  );
};
