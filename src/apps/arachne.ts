import { story } from '../../story.config.ts';
import { lastRun, loadArchive, type Archive } from '../arachne/archive.ts';
import type { AppModule } from '../shell/app.ts';
import { el } from '../ui/element.ts';

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

function stages({ repositories, links }: Archive): HTMLElement {
  const words = repositories.reduce((sum, { terms }) => sum + terms.length, 0);
  const rows = [
    [
      story.stages.crawl,
      `Read ${count(repositories.length, 'public repository', 'public repositories')}`,
    ],
    [story.stages.digest, `Picked ${count(words, 'telling word', 'telling words')}`],
    [story.stages.dream, `Found ${count(links.length, 'connection', 'connections')}`],
  ] as const;
  return el(
    'dl',
    { class: 'stages' },
    ...rows.flatMap(([name, what]) => [el('dt', {}, name), el('dd', {}, what)]),
  );
}

export const mount: AppModule['mount'] = async (body, { signal }) => {
  const page = el('div', { class: 'prose' }, el('p', {}, 'Looking…'));
  body.append(page);
  const archive = await loadArchive(signal);
  if (signal.aborted) return;
  const run = lastRun(archive, new Date());
  page.replaceChildren(
    el('h2', {}, story.stages.title),
    el('p', { class: run.late ? 'late' : '' }, run.text),
    el(
      'p',
      {},
      el(
        'small',
        {},
        'A job on GitHub that runs once a week. It reads the name, description, language and dates of a few public repositories, and nothing else. It counts words; there is no model in it. The names are part of the story.',
      ),
    ),
  );
  if (!archive.ranAt) return;
  page.append(stages(archive), el('h3', {}, 'In the archive'));
  page.append(
    el(
      'ul',
      {},
      ...archive.repositories.map(({ name, url, description, language, changed, terms }) =>
        el(
          'li',
          {},
          el('a', { href: url, target: '_blank', rel: 'noopener' }, name),
          `${description ? `: ${description}` : ''} `,
          el(
            'small',
            {},
            [language, `changed ${changed}`, terms.join(', ')].filter(Boolean).join(' · '),
          ),
        ),
      ),
    ),
  );
  if (archive.links.length)
    page.append(
      el('h3', {}, 'What it connected'),
      el('ul', {}, ...archive.links.map(({ between }) => el('li', {}, between.join(' and ')))),
    );
};
