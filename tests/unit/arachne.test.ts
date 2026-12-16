import { expect, test, vi } from 'vitest';
import { crawl, keep } from '../../scripts/crawl.ts';
import { EMPTY, lastRun, readArchive, type Archive } from '../../src/arachne/archive.ts';
import { linksBetween, termsOf } from '../../src/arachne/digest.ts';
import { answerLocally } from '../../src/assistant/answer.ts';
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

test('keeps four things about a public repository, and nothing about any other', () => {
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

test('what cannot be read is kept from last time, and a failed run changes nothing', async () => {
  const first = await run(['someone/tide', 'someone/lamp'], {
    'someone/tide': repo('tide'),
    'someone/lamp': repo('lamp'),
  });
  const later = {
    ...first.archive,
    ranAt: '2026-12-01T06:00:00.000Z',
    repositories: first.archive.repositories.map((r) => ({ ...r, firstSeen: '2026-12-01' })),
  };
  const half = await run(
    ['someone/tide', 'someone/lamp', 'someone/new'],
    { 'someone/tide': repo('tide'), 'someone/new': repo('new') },
    later,
  );
  expect(half.archive.repositories.map(({ name, firstSeen }) => `${name} ${firstSeen}`)).toEqual([
    'tide 2026-12-01',
    'lamp 2026-12-01',
    'new 2026-12-15',
  ]);
  const none = await run(['someone/tide'], {}, later);
  expect(none).toMatchObject({ ok: false, archive: later });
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
  const answer = answerLocally('What is quillwort?', [], config);
  expect(answer).toMatchObject({ from: 'facts', sources: ['quillwort'] });
  expect(answer.text).toBe('Grows marsh plants. Mostly Go. Last changed on 2026-12-10.');
});
