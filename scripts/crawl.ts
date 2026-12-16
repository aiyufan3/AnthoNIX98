/**
 * The weekly job. Reads the public repositories named in site.config.ts and writes public/archive.json for the site.
 * It keeps a repository's name, description, language and dates, and nothing else.
 *
 *   node scripts/crawl.ts [previous-archive.json]
 *
 * A repository that cannot be read keeps what the previous archive had. When none can be read, the previous archive
 * stays as it was, old date included.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { site } from '../site.config.ts';
import { readArchive, type Archive, type Repository } from '../src/arachne/archive.ts';
import { linksBetween, termsOf, type Text } from '../src/arachne/digest.ts';
import { scanText } from './lib/rules.ts';

const OUT = 'public/archive.json';
const TIMEOUT_MS = 15_000;
const NAME = /^[\w.-]+\/[\w.-]+$/;

type Found = Omit<Repository, 'terms' | 'firstSeen'>;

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
  readonly read: (name: string) => Promise<unknown>;
}

export interface Crawled {
  readonly archive: Archive;
  readonly notes: readonly string[];
  readonly ok: boolean;
}

export async function crawl({ names, previous, facts, now, read }: Options): Promise<Crawled> {
  const notes: string[] = [];
  const today = now.toISOString().slice(0, 10);
  const known = new Map(previous.repositories.map((entry) => [entry.url.toLowerCase(), entry]));
  const found: (Found & { firstSeen: string })[] = [];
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
      // Its name stays out of the notes: the log of a public repository can be read by anyone.
      if (entry) found.push({ ...entry, firstSeen: before?.firstSeen ?? today });
      else notes.push('Skipped a repository that is not public');
    } catch {
      notes.push(
        before ? `Could not read ${name}, kept what was known` : 'Could not read a repository',
      );
      if (before) found.push(before);
    }
  }
  if (!reached) return { archive: previous, notes, ok: false };

  const own = new Set(facts.map(({ title }) => title));
  const texts = found.map(({ name, description, language }) => ({
    title: name,
    text: `${description} ${language}`,
  }));
  const all = [...facts, ...texts.filter(({ title }) => !own.has(title))];
  const terms = termsOf(all);
  const repositories = found.map((entry) => ({
    name: entry.name,
    url: entry.url,
    description: entry.description,
    language: entry.language,
    changed: entry.changed,
    firstSeen: entry.firstSeen,
    terms: terms[all.findIndex(({ title }) => title === entry.name)] ?? [],
  }));
  return {
    archive: { ranAt: now.toISOString(), repositories, links: linksBetween(all) },
    notes,
    ok: true,
  };
}

async function readFromGitHub(name: string): Promise<unknown> {
  const token = process.env.GITHUB_TOKEN;
  const response = await fetch(`https://api.github.com/repos/${name}`, {
    headers: {
      accept: 'application/vnd.github+json',
      'user-agent': 'archive-crawler',
      ...(token && { authorization: `Bearer ${token}` }),
    },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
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
    read: readFromGitHub,
  });
  writeFileSync(OUT, `${JSON.stringify(archive, null, 2)}\n`);
  for (const note of notes) console.log(note);
  console.log(
    ok
      ? `CRAWL  ${archive.repositories.length} repositories\nDIGEST ${archive.repositories.reduce((n, r) => n + r.terms.length, 0)} terms\nDREAM  ${archive.links.length} links`
      : 'Nothing could be read, so the archive stays as it was',
  );
  if (!ok) process.exitCode = names.length ? 1 : 0;
}
