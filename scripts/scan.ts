/**
 * Looks for secrets, personal data and unlisted media in the working tree, every commit and every tag. Findings
 * name the place and the rule, never the text. Settings, all optional:
 *   git config scan.denylist <file>   a private list kept outside the repository
 *   git config scan.identity strict   commits must be signed, use a noreply address and carry no tool credit
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, lstatSync, readFileSync, readlinkSync } from 'node:fs';
import { join, resolve } from 'node:path';
import {
  checkAsset,
  hasAttribution,
  isBinary,
  isMedia,
  parseDenylist,
  safeName,
  scanText,
  type Asset,
  type Finding,
  type Rule,
} from './lib/rules.ts';

const root = resolve(process.argv[2] ?? '.');
const env = process.env;

const git = (...args: string[]) =>
  execFileSync('git', args, { cwd: root, maxBuffer: 1 << 30, stdio: ['ignore', 'pipe', 'pipe'] });
const gitText = (...args: string[]) => git(...args).toString('utf8');
// Branches, tags and fetched branches, but not stashes.
const REFS = ['--branches', '--tags', '--remotes', 'HEAD'];
const NOREPLY = /<([^>]+@users\.)?noreply(@|\.)github\.com>/;
const lines = (text: string) => text.split('\n').filter(Boolean);

function gitConfig(key: string): string {
  const found = spawnSync('git', ['config', '--get', key], { cwd: root, encoding: 'utf8' });
  return found.stdout.trim();
}

function denylist(): Rule[] {
  const file = gitConfig('scan.denylist');
  if (!file) return [];
  if (!existsSync(file)) throw new Error('scan.denylist is set, but the file is missing');
  return parseDenylist(readFileSync(file, 'utf8'));
}

/** A fork's own contact details belong here. The repository itself is scanned in strict mode, and has none. */
const OWN_DETAILS = /^(?:site|story|windows)\.config\.ts$|^windows\//;

const readStrict = () => (env.SCAN_IDENTITY || gitConfig('scan.identity')) === 'strict';

/** Every branch is scanned, so the lists of every branch count. */
function listedAssets(): Asset[] {
  const tips = lines(gitText('for-each-ref', '--format=%(objectname)', 'refs')).map((tip) => {
    const shown = spawnSync('git', ['show', `${tip}:assets.json`], { cwd: root, encoding: 'utf8' });
    return shown.status === 0 ? shown.stdout : '';
  });
  const file = join(root, 'assets.json');
  const here = existsSync(file) ? readFileSync(file, 'utf8') : '';
  return [here, ...new Set(tips)]
    .filter(Boolean)
    .flatMap((list) => (JSON.parse(list) as { assets: Asset[] }).assets);
}

function scanFile(prefix: string, path: string, data: Buffer, assets: Asset[], denied: Rule[]) {
  const where = `${prefix}${safeName(path, denied)}`;
  const named = scanText(`${where} (name)`, path, denied);
  const media = isMedia(path, data) ? checkAsset(where, data, assets) : [];
  // In binary data the generic patterns only find noise; the private list still applies.
  const content = isBinary(data)
    ? denied
        .filter((rule) => rule.pattern.test(data.toString('latin1')))
        .map((rule) => ({ where, rule: rule.name }))
    : scanText(where, data.toString('utf8'), denied);
  const own = OWN_DETAILS.test(path) && !readStrict();
  const kept = own ? content.filter(({ rule }) => !rule.startsWith('personal:')) : content;
  return [...named, ...media, ...kept];
}

/** A link is scanned as the path it points to, the way git stores it. */
function readEntry(file: string): Buffer {
  const path = join(root, file);
  return lstatSync(path).isSymbolicLink() ? Buffer.from(readlinkSync(path)) : readFileSync(path);
}

const present = (file: string) => lstatSync(join(root, file), { throwIfNoEntry: false });

function scanTree(assets: Asset[], denied: Rule[]): { count: number; findings: Finding[] } {
  const files = gitText('ls-files', '-z', '--cached', '--others', '--exclude-standard')
    .split('\0')
    .filter((file) => file && present(file));
  return {
    count: files.length,
    findings: files.flatMap((f) => scanFile('', f, readEntry(f), assets, denied)),
  };
}

function scanHistory(assets: Asset[], denied: Rule[], strict: boolean) {
  const commits = lines(gitText('rev-list', ...REFS));
  const findings: Finding[] = [];
  for (const commit of commits) {
    const where = `commit ${commit.slice(0, 9)}`;
    const raw = gitText('cat-file', 'commit', commit);
    const split = raw.indexOf('\n\n');
    const header = raw.slice(0, split);
    const message = raw.slice(split + 2);
    findings.push(...scanText(`${where} message`, message, denied));
    if (!strict) continue;
    const people = header.match(/^(author|committer) .*$/gm) ?? [];
    if (!people.every((person) => NOREPLY.test(person)))
      findings.push({ where, rule: 'author or committer is not a noreply address' });
    if (!/^gpgsig/m.test(header)) findings.push({ where, rule: 'commit is not signed' });
    if (hasAttribution(message)) findings.push({ where, rule: 'message credits a tool' });
    findings.push(
      ...people.flatMap((p) =>
        denied
          .filter((r) => r.pattern.test(p))
          .map((r) => ({ where: `${where} people`, rule: r.name })),
      ),
    );
  }
  const seen = new Set<string>();
  for (const line of lines(gitText('rev-list', '--objects', ...REFS))) {
    const [id = '', ...rest] = line.split(' ');
    const path = rest.join(' ');
    if (!path || seen.has(line)) continue;
    seen.add(line);
    if (gitText('cat-file', '-t', id).trim() !== 'blob') continue;
    const data = git('cat-file', 'blob', id);
    findings.push(...scanFile(`history ${id.slice(0, 9)} `, path, data, assets, denied));
  }
  return { commits: commits.length, findings };
}

function scanRefs(denied: Rule[], strict: boolean): Finding[] {
  const format = '%(objectname) %(objecttype) %(refname:short)';
  return lines(gitText('for-each-ref', `--format=${format}`, 'refs/heads', 'refs/tags')).flatMap(
    (line) => {
      const [id = '', type, ...rest] = line.split(' ');
      const name = rest.join(' ');
      const where = `ref ${safeName(name, denied)}`;
      const named = scanText(`${where} (name)`, name, denied);
      if (type !== 'tag') return named;
      const raw = gitText('cat-file', 'tag', id);
      const split = raw.indexOf('\n\n');
      const found = scanText(`${where} message`, raw.slice(split + 2), denied);
      const tagger = /^tagger .*$/m.exec(raw.slice(0, split))?.[0] ?? '';
      if (strict && !NOREPLY.test(tagger))
        found.push({ where, rule: 'tagger is not a noreply address' });
      if (strict && hasAttribution(raw.slice(split + 2)))
        found.push({ where, rule: 'message credits a tool' });
      return [...named, ...found];
    },
  );
}

function runGitleaks(): string {
  if (spawnSync('gitleaks', ['version']).error) {
    if (env.REQUIRE_GITLEAKS) throw new Error('gitleaks is required here, but is not installed');
    return 'gitleaks not installed, skipped';
  }
  // Commits only: files git ignores, such as local settings, are meant to hold keys.
  const args = ['git', '.', '--no-banner', '--redact', '--exit-code', '1'];
  const run = spawnSync('gitleaks', [...args, `--log-opts=${REFS.join(' ')}`], {
    cwd: root,
    encoding: 'utf8',
  });
  if (run.status !== 0) throw new Error(`gitleaks failed:\n${run.stdout}${run.stderr}`);
  return 'gitleaks clean';
}

try {
  if (gitText('rev-parse', '--is-shallow-repository').trim() === 'true')
    throw new Error('this is a shallow clone, so its history cannot be scanned');
  const assets = listedAssets();
  const denied = denylist();
  const strict = readStrict();
  const tree = scanTree(assets, denied);
  const history = scanHistory(assets, denied, strict);
  const findings = [...tree.findings, ...history.findings, ...scanRefs(denied, strict)];
  for (const { where, rule } of findings) console.error(`${where}  ${rule}`);
  if (findings.length) throw new Error(`${findings.length} finding(s)`);
  console.log(
    `scan clean: ${tree.count} files, ${history.commits} commits, private list ${denied.length} entries, ` +
      `identity ${strict ? 'strict' : 'off'}, ${runGitleaks()}`,
  );
} catch (error) {
  console.error(`scan failed: ${(error as Error).message}`);
  process.exitCode = 1;
}
