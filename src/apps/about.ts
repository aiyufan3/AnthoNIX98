import { site } from '../../site.config.ts';
import type { AppModule } from '../shell/app.ts';
import { el } from '../ui/element.ts';

export const mount: AppModule['mount'] = (body, { open }) => {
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
      el('div', { class: 'row' }, sampler),
    ),
  );
};
