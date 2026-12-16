/**
 * Looks for secrets, personal data and unlisted media in the working tree and in every commit. Findings name the
 * place and the rule, never the text. Settings, all optional:
 *   git config scan.denylist <file>   a private list kept outside the repository
 *   git config scan.identity strict   commits must be signed, use a noreply address and carry no tool credit
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import {
  checkAsset,
  hasAttribution,
  isBinary,
  isMedia,
  parseDenylist,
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

function scanFile(where: string, path: string, data: Buffer, assets: Asset[], denied: Rule[]) {
  const named = scanText(`${where} (name)`, path, denied);
  const media = isMedia(path, data) ? checkAsset(where, data, assets) : [];
  const text = isBinary(data) ? data.toString('latin1') : data.toString('utf8');
  // In binary data the generic patterns only find noise; the private list still applies.
  const content = isBinary(data)
    ? denied.filter((r) => r.pattern.test(text)).map((r) => ({ where, rule: r.name }))
    : scanText(where, text, denied);
  return [...named, ...media, ...content];
}

function scanTree(assets: Asset[], denied: Rule[]): { count: number; findings: Finding[] } {
  const files = gitText('ls-files', '-z', '--cached', '--others', '--exclude-standard')
    .split('\0')
    .filter((file) => file && existsSync(join(root, file)));
  return {
    count: files.length,
    findings: files.flatMap((f) => scanFile(f, f, readFileSync(join(root, f)), assets, denied)),
  };
}

function scanHistory(assets: Asset[], denied: Rule[], strict: boolean) {
  const commits = lines(gitText('rev-list', '--all', 'HEAD'));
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
    if (!people.every((p) => /<([^>]+@users\.)?noreply(@|\.)github\.com>/.test(p)))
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
  for (const line of lines(gitText('rev-list', '--objects', '--all', 'HEAD'))) {
    const [id = '', ...rest] = line.split(' ');
    const path = rest.join(' ');
    if (!path || seen.has(line)) continue;
    seen.add(line);
    if (gitText('cat-file', '-t', id).trim() !== 'blob') continue;
    const where = `history ${id.slice(0, 9)} ${path}`;
    findings.push(...scanFile(where, path, git('cat-file', 'blob', id), assets, denied));
  }
  return { commits: commits.length, findings };
}

function runGitleaks(): string {
  if (spawnSync('gitleaks', ['version']).error) {
    if (env.REQUIRE_GITLEAKS) throw new Error('gitleaks is required here, but is not installed');
    return 'gitleaks not installed, skipped';
  }
  for (const mode of ['git', 'dir']) {
    const options = mode === 'git' ? ['--log-opts=--all HEAD'] : [];
    const args = [mode, '.', '--no-banner', '--redact', '--exit-code', '1', ...options];
    const run = spawnSync('gitleaks', args, { cwd: root, encoding: 'utf8' });
    if (run.status !== 0) throw new Error(`gitleaks ${mode} failed:\n${run.stdout}${run.stderr}`);
  }
  return 'gitleaks clean';
}

try {
  if (gitText('rev-parse', '--is-shallow-repository').trim() === 'true')
    throw new Error('this is a shallow clone, so its history cannot be scanned');
  const manifest = join(root, 'assets.json');
  const { assets } = existsSync(manifest)
    ? (JSON.parse(readFileSync(manifest, 'utf8')) as { assets: Asset[] })
    : { assets: [] };
  const denied = denylist();
  const strict = (env.SCAN_IDENTITY || gitConfig('scan.identity')) === 'strict';
  const tree = scanTree(assets, denied);
  const history = scanHistory(assets, denied, strict);
  const findings = [...tree.findings, ...history.findings];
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
