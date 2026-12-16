/**
 * The weekly job. Reads the public repositories named in site.config.ts and writes public/archive.json for the site.
 * It keeps a repository's name, description, language and last change, and nothing else.
 *
 *   node scripts/crawl.ts [previous-archive.json]
 *
 * A repository that is private, gone or renamed away leaves the archive. One that cannot be reached right now keeps
 * what was known. When none can be reached, the previous archive stays as it was, old date included. The notes never
 * name a repository that was not read, because the log of a public repository is public too.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { site } from '../site.config.ts';
import { readArchive, type Archive, type Repository } from '../src/archive/archive.ts';
import { linksBetween, termsOf, type Text } from '../src/archive/digest.ts';
import { scanText } from './lib/rules.ts';

const OUT = 'public/archive.json';
const TIMEOUT_MS = 15_000;
const NAME = /^[\w.-]+\/[\w.-]+$/;

type Found = Omit<Repository, 'terms'>;

/** The few fields that are kept, or nothing for a repository that is not public. */
export function keep(body: unknown): Found | undefined {
  const given = (body ?? {}) as Record<string, unknown>;
  if (given.private !== false) return undefined;
  const text = (key: string) => (typeof given[key] === 'string' ? given[key].trim() : '');
  const description = text('description').slice(0, 350);
  const [name, url, changed] = [text('name'), text('html_url'), text('pushed_at')];
  if (!name || !url.startsWith('https://github.com/') || !changed) return undefined;
  return {
    name,
    url,
    // A description with a key or contact details in it is left out, whoever wrote it.
    description: scanText('description', description).length ? '' : description,
    language: text('language'),
    changed: changed.slice(0, 10),
  };
}

interface Options {
  readonly names: readonly string[];
  readonly previous: Archive;
  readonly facts: readonly Text[];
  readonly now: Date;
  /** The repository, or nothing when there is none that everyone can see. Throws when that cannot be told. */
  readonly read: (name: string) => Promise<unknown>;
}

export interface Crawled {
  readonly archive: Archive;
  readonly notes: readonly string[];
  readonly ok: boolean;
}

export async function crawl({ names, previous, facts, now, read }: Options): Promise<Crawled> {
  const notes: string[] = [];
  const known = new Map(previous.repositories.map((entry) => [entry.url.toLowerCase(), entry]));
  const found: Found[] = [];
  let reached = 0;

  for (const name of new Set(names)) {
    const before = known.get(`https://github.com/${name}`.toLowerCase());
    if (!NAME.test(name)) {
      notes.push('Skipped a name that is not owner/repository');
      continue;
    }
    try {
      const entry = keep(await read(name));
      reached += 1;
      if (entry) found.push(entry);
      else notes.push('Left out a repository that is not public, or has nothing in it');
    } catch {
      notes.push(`Could not reach a repository${before ? ', so kept what was known' : ''}`);
      if (before) found.push(before);
    }
  }
  if (!reached) return { archive: previous, notes, ok: false };

  // Two repositories may share a name, and one may share it with a fact, which then speaks for it.
  const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
  const titled = found.map((entry) => ({
    ...entry,
    name:
      found.filter(({ name }) => same(name, entry.name)).length > 1
        ? entry.url.replace('https://github.com/', '')
        : entry.name,
  }));
  const texts = titled.map(({ name, description, language }) => ({
    title: name,
    text: `${description} ${language}`,
  }));
  const terms = termsOf([...facts, ...texts]).slice(facts.length);
  const repositories = titled.map((entry, i) => ({
    name: entry.name,
    url: entry.url,
    description: entry.description,
    language: entry.language,
    changed: entry.changed,
    terms: terms[i] ?? [],
  }));
  const all = [...facts, ...texts.filter(({ title }) => !facts.some((f) => same(f.title, title)))];
  return {
    archive: { ranAt: now.toISOString(), repositories, links: linksBetween(all) },
    notes,
    ok: true,
  };
}

export async function readFromGitHub(name: string, get: typeof fetch = fetch): Promise<unknown> {
  const token = process.env.GITHUB_TOKEN;
  const response = await get(`https://api.github.com/repos/${name}`, {
    headers: {
      accept: 'application/vnd.github+json',
      'user-agent': 'archive-crawler',
      ...(token && { authorization: `Bearer ${token}` }),
    },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  // Private, deleted, or taken down: GitHub does not say which.
  if ([404, 410, 451].includes(response.status)) return undefined;
  if (!response.ok) throw new Error(String(response.status));
  return response.json();
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const file = process.argv[2];
  let previous = readArchive(undefined);
  if (file && existsSync(file)) {
    try {
      previous = readArchive(JSON.parse(readFileSync(file, 'utf8')));
    } catch {
      console.log('The previous archive could not be read, starting afresh');
    }
  }
  const here = process.env.GITHUB_REPOSITORY;
  const names = site.crawl.length ? site.crawl : here ? [here] : [];
  const { archive, notes, ok } = await crawl({
    names,
    previous,
    facts: site.assistant.facts,
    now: new Date(),
    read: (name) => readFromGitHub(name),
  });
  writeFileSync(OUT, `${JSON.stringify(archive, null, 2)}\n`);
  for (const note of notes) console.log(note);
  console.log(
    ok
      ? `Read ${archive.repositories.length} repositories, picked ${archive.repositories.reduce((n, r) => n + r.terms.length, 0)} words and found ${archive.links.length} connections`
      : 'Nothing could be read, so the archive stays as it was',
  );
  if (!ok) process.exitCode = names.length ? 1 : 0;
}
