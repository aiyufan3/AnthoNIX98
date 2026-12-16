/**
 * Run by the publishing workflow. Says whether Pages publishes from a workflow, and brings back the archive that is
 * online now, so that a new version of the site does not lose it. Anything unclear stops the run: the site then stays
 * as it is.
 */
import { appendFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { readArchive, type Archive } from '../src/archive/archive.ts';

const TIMEOUT_MS = 20_000;
const TRIES = 3;

async function ask(url: string, get: typeof fetch, pause: number, headers = {}): Promise<Response> {
  for (let left = TRIES; ; left--) {
    const response = await get(url, { headers, signal: AbortSignal.timeout(TIMEOUT_MS) }).catch(
      () => undefined,
    );
    if (response?.ok || response?.status === 404) return response;
    if (left <= 1) throw new Error(`${new URL(url).pathname}: ${response?.status ?? 'no answer'}`);
    await new Promise((resolve) => setTimeout(resolve, pause));
  }
}

/** The archive online now. Nothing when Pages is off, and the empty archive when none was ever published. */
export async function published(
  repository: string,
  token: string,
  get: typeof fetch = fetch,
  pause = 5000,
): Promise<Archive | undefined> {
  const pages = await ask(`https://api.github.com/repos/${repository}/pages`, get, pause, {
    authorization: `Bearer ${token}`,
  });
  if (pages.status === 404) return undefined;
  const { build_type, html_url } = (await pages.json()) as Record<string, unknown>;
  if (build_type !== 'workflow' || typeof html_url !== 'string') return undefined;
  const online = await ask(`${html_url.replace(/\/$/, '')}/archive.json`, get, pause);
  return readArchive(online.status === 404 ? undefined : await online.json());
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const { GITHUB_REPOSITORY = '', GITHUB_TOKEN = '', GITHUB_OUTPUT } = process.env;
  const archive = await published(GITHUB_REPOSITORY, GITHUB_TOKEN);
  if (archive) {
    writeFileSync('public/archive.json', `${JSON.stringify(archive, null, 2)}\n`);
    if (GITHUB_OUTPUT) appendFileSync(GITHUB_OUTPUT, 'ready=yes\n');
    console.log(`Last archive: ${archive.ranAt ?? 'none yet'}`);
  } else {
    console.log(
      '::notice::Not published. Set Settings → Pages → Source to GitHub Actions, then run this workflow again.',
    );
  }
}
