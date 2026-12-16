/** Fails when there are fewer tests than on the default branch, or when any test is switched off. */
import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const BASE = 'origin/main';

export const countTests = (source: string) =>
  source.match(/^[ \t]*(?:test|it)(?:\.each\([^\n]*\))?\(/gm)?.length ?? 0;

export const switchedOff = (source: string) =>
  /\b(?:test|it|describe)\.(?:skip|skipIf|runIf|only|fixme|todo|fails|fail)\b|\b(?:xit|xtest|xdescribe)\(/.test(
    source,
  );

const git = (...args: string[]) => execFileSync('git', args, { encoding: 'utf8' });
const testFiles = (list: string) =>
  list.split('\n').filter((file) => /\.(test|spec)\.ts$/.test(file));
const sum = (sources: string[]) => sources.reduce((total, source) => total + countTests(source), 0);

function main(): string {
  const files = testFiles(git('ls-files', '--cached', '--others', '--exclude-standard', 'tests'));
  const sources = files.map((file) => readFileSync(file, 'utf8'));
  const off = files.filter((_, i) => switchedOff(sources[i] ?? ''));
  if (off.length) throw new Error(`tests switched off in ${off.join(', ')}`);
  const now = sum(sources);
  if (spawnSync('git', ['rev-parse', '--verify', '--quiet', BASE]).status !== 0) {
    if (process.env.REQUIRE_BASELINE) throw new Error(`${BASE} is missing`);
    return `${now} tests; no ${BASE} to compare with`;
  }
  const before = sum(
    testFiles(git('ls-tree', '-r', '--name-only', BASE, 'tests')).map((f) =>
      git('show', `${BASE}:${f}`),
    ),
  );
  if (now < before) throw new Error(`${now} tests, but ${BASE} has ${before}`);
  return `${now} tests, ${before} on ${BASE}`;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  try {
    console.log(main());
  } catch (error) {
    console.error(`test count: ${(error as Error).message}`);
    process.exitCode = 1;
  }
}
