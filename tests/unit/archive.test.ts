import { expect, test, vi } from 'vitest';
import { crawl, keep, readFromGitHub } from '../../scripts/crawl.ts';
import { EMPTY, lastRun, readArchive, type Archive } from '../../src/archive/archive.ts';
import { linksBetween, termsOf } from '../../src/archive/digest.ts';
import { published } from '../../scripts/published.ts';
import { answer, answerLocally } from '../../src/assistant/answer.ts';
import { assistant, withArchive } from '../../src/assistant/current.ts';

const repo = (name: string, more: Record<string, unknown> = {}) => ({
  name,
  private: false,
  html_url: `https://github.com/someone/${name}`,
  description: `The ${name} repository`,
  language: 'Go',
  pushed_at: '2026-12-10T10:00:00Z',
  owner: { login: 'someone', email: 'x' },
  ...more,
});
const facts = [
  { title: 'Boats', text: 'Wooden boats for a shallow harbour, with sails and oars.' },
  { title: 'Maps', text: 'Printed maps of the shallow harbour and its channels.' },
  { title: 'Bread', text: 'Sourdough bread, baked slowly in a stone oven.' },
];
const now = new Date('2026-12-15T06:00:00Z');
const run = (names: string[], answers: Record<string, unknown>, previous: Archive = EMPTY) =>
  crawl({
    names,
    previous,
    facts,
    now,
    read: async (name) => {
      if (!(name in answers)) throw new Error('404');
      return answers[name];
    },
  });

test('keeps a few things about a public repository, and nothing about any other', () => {
  expect(keep(repo('tide'))).toEqual({
    name: 'tide',
    url: 'https://github.com/someone/tide',
    description: 'The tide repository',
    language: 'Go',
    changed: '2026-12-10',
  });
  expect(keep(repo('tide', { private: true }))).toBeUndefined();
  expect(keep(repo('tide', { private: undefined }))).toBeUndefined();
  expect(keep(repo('tide', { html_url: 'javascript:alert(1)' }))).toBeUndefined();
  expect(keep(null)).toBeUndefined();
  const contact = ['write to me', ['me', 'mail.com'].join('@')].join(' ');
  expect(keep(repo('tide', { description: contact }))?.description).toBe('');
  expect(keep(repo('tide', { description: null, language: null }))).toMatchObject({
    description: '',
    language: '',
  });
});

test('a private repository is skipped, and its name is not written down anywhere', async () => {
  const { archive, notes } = await run(['someone/tide', 'someone/secret-plan'], {
    'someone/tide': repo('tide'),
    'someone/secret-plan': repo('secret-plan', { private: true }),
  });
  expect(archive.repositories.map(({ name }) => name)).toEqual(['tide']);
  expect(JSON.stringify({ archive, notes })).not.toContain('secret-plan');
  const unreadable = await run(['someone/tide', 'someone/secret-plan'], {
    'someone/tide': repo('tide'),
  });
  expect(JSON.stringify(unreadable)).not.toContain('secret-plan');
});

test('what cannot be reached is kept, what is no longer public is gone, and a failed run changes nothing', async () => {
  const down = new Error('503');
  const all = { 'someone/tide': repo('tide'), 'someone/lamp': repo('lamp') };
  const names = Object.keys(all);
  const { archive } = await run(names, all);
  const later = { ...archive, ranAt: '2026-12-01T06:00:00.000Z' };
  const left = async (lamp: unknown) =>
    crawl({
      names,
      previous: later,
      facts,
      now,
      read: async (name) => {
        const given = name === 'someone/lamp' ? lamp : repo('tide');
        if (given instanceof Error) throw given;
        return given;
      },
    });
  const named = ({ archive: { repositories } }: Awaited<ReturnType<typeof left>>) =>
    repositories.map(({ name }) => name);
  const unreachable = await left(down);
  expect(named(unreachable)).toEqual(['tide', 'lamp']);
  // GitHub answers 404 for a repository that has become private, and that is all anyone may learn.
  for (const gone of [undefined, repo('lamp', { private: true })]) {
    const result = await left(gone);
    expect(named(result)).toEqual(['tide']);
    expect(JSON.stringify(result)).not.toContain('lamp');
  }
  expect(unreachable.notes.join()).not.toContain('lamp');
  expect(await run(names, {}, later)).toMatchObject({ ok: false, archive: later });
});

test('the archive that is online comes back, and an outage never passes for an empty one', async () => {
  const { archive } = await run(['someone/tide'], { 'someone/tide': repo('tide') });
  const pages = { build_type: 'workflow', html_url: 'http://site.example/desk/' };
  const online =
    (about: () => Response, file: () => Response): typeof fetch =>
    async (url) =>
      String(url).startsWith('https://api.github.com/') ? about() : file();
  const on = () => Response.json(pages);
  const status = (code: number) => () => new Response('', { status: code });
  const read = (about: () => Response, file: () => Response) =>
    published('someone/desk', 'x', online(about, file), 0);

  // Also at an address without https, which a custom domain can have.
  expect(await read(on, () => Response.json(archive))).toEqual(archive);
  expect(await read(on, status(404))).toEqual(EMPTY);
  expect(await read(status(404), status(404))).toBeUndefined();
  expect(
    await read(() => Response.json({ ...pages, build_type: 'legacy' }), status(404)),
  ).toBeUndefined();
  // One failure is not an outage.
  let failures = 1;
  expect(await read(on, () => (failures-- ? status(503)() : Response.json(archive)))).toEqual(
    archive,
  );
  await expect(read(on, status(503))).rejects.toThrow('archive.json: 503');
  await expect(read(on, () => new Response('<html>'))).rejects.toThrow();
  await expect(read(status(500), status(404))).rejects.toThrow('pages: 500');
  await expect(
    read(on, () => {
      throw new Error('down');
    }),
  ).rejects.toThrow('no answer');
});

test('repositories with the same name keep their own words, and are told apart', async () => {
  const at = (owner: string, description: string) =>
    repo('docs', { html_url: `https://github.com/${owner}/docs`, description });
  const { archive } = await run(['a/docs', 'b/docs', 'a/boats'], {
    'a/docs': at('a', 'Marsh plants and their seasons'),
    'b/docs': at('b', 'Railway timetables for night trains'),
    'a/boats': repo('boats', { description: 'Wooden boats with sails and oars' }),
  });
  const [first, second] = archive.repositories;
  expect([first?.name, second?.name]).toEqual(['a/docs', 'b/docs']);
  expect(first?.terms).toContain('marsh');
  expect(second?.terms).toContain('railway');
  // One that shares its name with a fact is not connected with that fact.
  for (const {
    between: [a, b],
  } of archive.links)
    expect(a.toLowerCase()).not.toBe(b.toLowerCase());
});

test('GitHub saying there is nothing to see is an answer, and anything else that fails is not', async () => {
  const read = (code: number) =>
    readFromGitHub('someone/lamp', async () => Response.json({ name: 'lamp' }, { status: code }));
  for (const code of [404, 410, 451]) expect(await read(code)).toBeUndefined();
  for (const code of [401, 403, 429, 500, 503]) await expect(read(code)).rejects.toThrow();
  expect(await read(200)).toEqual({ name: 'lamp' });
});

test('only plain owner/repository names are ever asked for', async () => {
  const read = vi.fn(async () => repo('tide'));
  await crawl({
    names: ['someone/tide/../../user', 'https://evil.example', '', 'a b/c', 'someone/tide?x=1'],
    previous: EMPTY,
    facts,
    now,
    read,
  });
  expect(read).not.toHaveBeenCalled();
});

test('the same texts give the same terms and links, in a sensible way', () => {
  expect(termsOf(facts)).toEqual(termsOf(structuredClone(facts)));
  expect(termsOf(facts)[2]).toContain('sourdough');
  expect(termsOf(facts).flat()).not.toContain('the');
  const links = linksBetween(facts);
  expect(links).toEqual(linksBetween(structuredClone(facts)));
  expect(links.map(({ between }) => between.join(' and '))).toEqual(['Boats and Maps']);
  expect(linksBetween(facts.slice(0, 2))).toEqual([]);
  expect(linksBetween([...facts, { title: '', text: '' }]).length).toBe(1);
  // Nothing in common is no connection, however close the sums come.
  const apart = ['marsh plants', 'night trains', 'stone ovens'].map((text, i) => ({
    title: `t${i}x`,
    text,
  }));
  expect(linksBetween(apart)).toEqual([]);
});

test('an archive that is broken or has been tampered with counts as none', async () => {
  const { archive } = await run(['someone/tide'], { 'someone/tide': repo('tide') });
  expect(readArchive(JSON.parse(JSON.stringify(archive)))).toEqual(archive);
  const [first] = archive.repositories;
  for (const bad of [
    null,
    'x',
    {},
    { ...archive, ranAt: 'soon' },
    { ...archive, repositories: [{ ...first, url: 'javascript:alert(1)' }] },
    { ...archive, repositories: [{ name: 'x' }] },
  ])
    expect(readArchive(bad)).toEqual(EMPTY);
});

test('says when it last ran, and admits it when that is long ago or never', () => {
  const at = (ranAt: string | null) => lastRun({ ...EMPTY, ranAt }, now);
  expect(at(null)).toEqual({ text: 'It has not run yet.', late: true });
  expect(at('2026-12-15T05:00:00Z').text).toBe('Last run: today, on 15 December 2026.');
  expect(at('2026-12-08T05:00:00Z')).toMatchObject({ late: false });
  expect(at('2026-10-01T05:00:00Z')).toEqual({
    text: 'Last run: 75 days ago, on 1 October 2026. It should run every week.',
    late: true,
  });
  // A clock that is behind does not give a date in the future.
  expect(at('2026-12-16T05:00:00Z').text).toContain('today');
});

test('the assistant can speak about what was found, but its own facts win', async () => {
  const own = assistant.facts[0]?.title ?? '';
  const { archive } = await run(['someone/quillwort', 'someone/own'], {
    'someone/quillwort': repo('quillwort', { description: 'Grows marsh plants' }),
    'someone/own': repo(own),
  });
  const config = withArchive(archive);
  expect(config.facts).toHaveLength(assistant.facts.length + 1);
  const named = answerLocally('What is quillwort?', [], config);
  expect(named).toMatchObject({ from: 'facts', sources: ['quillwort'] });
  expect(named.text).toBe('Grows marsh plants. Mostly Go. Last changed on 2026-12-10.');
  // Words from its description are common ones, so they are no reason to bring it up.
  for (const question of [
    'Do plants like the marsh?',
    'Do you know Go?',
    'What quillwort costs least?',
  ])
    expect(answerLocally(question, [], config).sources, question).not.toContain('quillwort');
  // The proxy has never heard of it, so it is not asked.
  const ask = vi.fn(async () => Response.json({ text: 'x', sources: [] }));
  const proxied = { ...config, proxy: 'https://proxy.example' };
  const { signal } = new AbortController();
  expect((await answer('What is quillwort?', [], proxied, signal, ask)).from).toBe('facts');
  expect(ask).not.toHaveBeenCalled();
  expect((await answer('Is it raining?', [], proxied, signal, ask)).from).toBe('model');
});
