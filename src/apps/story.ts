import { story } from '../../story.config.ts';
import type { WindowModule } from '../shell/app.ts';
import { el } from '../ui/element.ts';

export const mount: WindowModule['mount'] = (body) => {
  body.append(
    el(
      'article',
      { class: 'prose' },
      el('h2', {}, story.title),
      el('p', {}, el('small', {}, story.label)),
      ...story.paragraphs.map((paragraph) => el('p', {}, paragraph)),
    ),
  );
};
