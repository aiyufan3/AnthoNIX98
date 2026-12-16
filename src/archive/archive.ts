/** One public repository, as the weekly job found it. Nothing else about anyone is kept. */
export interface Repository {
  readonly name: string;
  readonly url: string;
  readonly description: string;
  readonly language: string;
  /** Dates are days, such as 2026-12-15. */
  readonly changed: string;
  /** The words that set it apart from everything else in the archive. */
  readonly terms: readonly string[];
}

/** Two things in the archive that belong together, from 0 to 1. */
export interface Link {
  readonly between: readonly [string, string];
  readonly strength: number;
}

export interface Archive {
  /** When the job last finished, or null when it never has. */
  readonly ranAt: string | null;
  readonly repositories: readonly Repository[];
  readonly links: readonly Link[];
}

export const EMPTY: Archive = { ranAt: null, repositories: [], links: [] };

const DAY = 86_400_000;
/** It runs every week, so after this it is late. */
const LATE_DAYS = 9;
const TIMEOUT_MS = 5000;

const isText = (value: unknown): value is string => typeof value === 'string';
const isList = (value: unknown): value is unknown[] => Array.isArray(value);

function isRepository(value: unknown): value is Repository {
  const given = (value ?? {}) as Record<string, unknown>;
  const { url, terms } = given;
  return (
    ['name', 'description', 'language', 'changed'].every((key) => isText(given[key])) &&
    isText(url) &&
    url.startsWith('https://github.com/') &&
    isList(terms) &&
    terms.every(isText)
  );
}

function isLink(value: unknown): value is Link {
  const { between, strength } = (value ?? {}) as Partial<Link>;
  return (
    isList(between) && between.length === 2 && between.every(isText) && typeof strength === 'number'
  );
}

/** An archive from a file, or the empty one when it is not one. */
export function readArchive(body: unknown): Archive {
  const { ranAt, repositories, links } = (body ?? {}) as Partial<Archive>;
  const ran = isText(ranAt) && !Number.isNaN(Date.parse(ranAt));
  if (!ran || !isList(repositories) || !repositories.every(isRepository)) return EMPTY;
  return { ranAt, repositories, links: isList(links) && links.every(isLink) ? links : [] };
}

/** When it last ran, in words that stay true when it has stopped. */
export function lastRun({ ranAt }: Archive, now: Date): { text: string; late: boolean } {
  if (!ranAt) return { text: 'It has not run yet.', late: true };
  const days = Math.max(0, Math.floor((now.getTime() - Date.parse(ranAt)) / DAY));
  const ago = days === 0 ? 'today' : days === 1 ? 'yesterday' : `${days} days ago`;
  const date = new Date(ranAt).toLocaleDateString('en-GB', { dateStyle: 'long', timeZone: 'UTC' });
  const late = days > LATE_DAYS;
  return { text: `Last run: ${ago}, on ${date}.${late ? ' It should run every week.' : ''}`, late };
}

/** The archive that was published with the site. */
export async function loadArchive(signal: AbortSignal): Promise<Archive> {
  try {
    const response = await fetch('./archive.json', {
      signal: AbortSignal.any([signal, AbortSignal.timeout(TIMEOUT_MS)]),
      cache: 'no-cache',
    });
    return response.ok ? readArchive(await response.json()) : EMPTY;
  } catch {
    return EMPTY;
  }
}
