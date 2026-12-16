/**
 * Compares the tests that really ran with tests/count.json, and that file with the default branch. A test that is
 * removed, switched off or no longer picked up makes the numbers differ. Lowering a number fails against the default
 * branch, unless `removed` names the feature that went and each test that went with it. Run it after both test
 * commands. `--write` saves the numbers after adding tests.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const FILE = 'tests/count.json';
const BASE = 'origin/main';

interface Numbers {
  readonly unit: number;
  readonly e2e: number;
}

export interface Counts extends Numbers {
  /** By feature, the titles of the tests that were deleted with it. A browser test counts once for each project. */
  readonly removed?: Readonly<Record<string, Readonly<Record<keyof Numbers, readonly string[]>>>>;
}

export interface Ran extends Numbers {
  readonly notRun: number;
}

export function compare(ran: Ran, saved: Counts, base: Counts | undefined): string[] {
  const problems: string[] = [];
  if (ran.notRun) problems.push(`${ran.notRun} test(s) were skipped or did not pass`);
  // What an earlier change removed is already in the numbers of the default branch.
  const removed = Object.entries(saved.removed ?? {}).filter(([name]) => !base?.removed?.[name]);
  for (const kind of ['unit', 'e2e'] as const) {
    const gone = removed.reduce((sum, [, tests]) => sum + new Set(tests[kind]).size, 0);
    if (ran[kind] !== saved[kind])
      problems.push(`${ran[kind]} ${kind} tests ran, but ${FILE} says ${saved[kind]}`);
    if (base && saved[kind] < base[kind] - gone)
      problems.push(`${FILE} lowers ${kind} from ${base[kind]} to ${saved[kind]}`);
  }
  return problems;
}

const read = <T>(file: string) => JSON.parse(readFileSync(file, 'utf8')) as T;

export function readReports(unitFile: string, e2eFile: string): Ran {
  const unit = read<{ numTotalTests: number; numPassedTests: number }>(unitFile);
  const { stats } = read<{
    stats: { expected: number; skipped: number; unexpected: number; flaky: number };
  }>(e2eFile);
  return {
    unit: unit.numPassedTests,
    e2e: stats.expected,
    notRun:
      unit.numTotalTests - unit.numPassedTests + stats.skipped + stats.unexpected + stats.flaky,
  };
}

const git = (...args: string[]) => spawnSync('git', args, { encoding: 'utf8' });

/** The default branch, or the commit before when this is that branch. */
function against(): string {
  const head = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' });
  return git('rev-parse', BASE).stdout === head ? 'HEAD^' : BASE;
}

/** A title counts as removed when the tests of the default branch have it and the tests here do not. */
function notReallyRemoved(saved: Counts, base: Counts | undefined): string[] {
  if (!base) return [];
  const has = (title: string, ...where: string[]) =>
    git('grep', '-qF', '-e', title, ...where, '--', 'tests/unit', 'tests/e2e').status === 0;
  return Object.entries(saved.removed ?? {})
    .filter(([feature]) => !base.removed?.[feature])
    .flatMap(([, { unit, e2e }]) => [
      ...unit,
      // A browser test is listed with its project in front: "mobile: opens a window".
      ...e2e.map((title) => title.replace(/^\w+: /, '')),
    ])
    .filter((title) => !has(title, against()) || has(title))
    .map((title) => `${FILE} lists "${title}" as removed, but it was not there or still is`);
}

/** The numbers to compare with. */
function baseline(): Counts | undefined {
  const base = git('rev-parse', '--verify', '--quiet', BASE);
  if (base.status !== 0) {
    if (process.env.REQUIRE_BASELINE) throw new Error(`${BASE} is missing`);
    return undefined;
  }
  const shown = git('show', `${against()}:${FILE}`);
  return shown.status === 0 ? (JSON.parse(shown.stdout) as Counts) : undefined;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  try {
    const ran = readReports('test-results/unit.json', 'test-results/e2e.json');
    if (process.argv.includes('--write'))
      writeFileSync(
        FILE,
        `${JSON.stringify({ ...read<Counts>(FILE), unit: ran.unit, e2e: ran.e2e }, null, 2)}\n`,
      );
    if (!existsSync(FILE)) throw new Error(`${FILE} is missing`);
    const base = baseline();
    const saved = read<Counts>(FILE);
    const problems = [...compare(ran, saved, base), ...notReallyRemoved(saved, base)];
    if (problems.length) throw new Error(problems.join('\n'));
    const before = base ? `${base.unit} and ${base.e2e} before` : 'nothing to compare with yet';
    console.log(`${ran.unit} unit and ${ran.e2e} browser tests ran; ${before}`);
  } catch (error) {
    console.error(`test count: ${(error as Error).message}`);
    process.exitCode = 1;
  }
}
