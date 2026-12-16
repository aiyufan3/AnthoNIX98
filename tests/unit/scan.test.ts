import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { sha256 } from '../../scripts/lib/rules.ts';

// Samples are put together here, so this file never holds one whole.
const fakeKey = ['sk', 'a1B2c3D4e5F6g7H8i9J0k1L2m3'].join('-');
const fakePhone = ['+1 415', '867', '5309'].join('-');
const fakeEmail = ['someone', 'mail.com'].join('@');
const fakePath = ['', 'Users', 'someone', 'notes.txt'].join('/');
const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0, 1, 2, 3]);

let repo: string;
const git = (...args: string[]) => execFileSync('git', args, { cwd: repo, stdio: 'pipe' });
const write = (name: string, data: string | Buffer) => writeFileSync(join(repo, name), data);
const commit = (message: string) => {
  git('add', '-A');
  git('commit', '-q', '--allow-empty', '-m', message);
};
const scan = (env: Record<string, string> = {}) => {
  const run = spawnSync('node', [resolve('scripts/scan.ts'), repo], {
    encoding: 'utf8',
    env: { ...process.env, REQUIRE_GITLEAKS: '', SCAN_IDENTITY: '', ...env },
  });
  return { ok: run.status === 0, output: run.stdout + run.stderr };
};

beforeEach(() => {
  repo = mkdtempSync(join(tmpdir(), 'scan-'));
  git('init', '-q');
  git('config', 'user.name', 'tester');
  git('config', 'user.email', 'tester@users.noreply.github.com');
  git('config', 'commit.gpgsign', 'false');
  write('readme.md', 'Nothing to see.\n');
  commit('start');
});
afterEach(() => rmSync(repo, { recursive: true, force: true }));

test('a clean repository passes', () => {
  expect(scan()).toMatchObject({ ok: true });
});

test.each([
  ['a key', fakeKey, 'sk- key'],
  ['a phone number', `call ${fakePhone}`, 'phone number'],
  ['an email address', fakeEmail, 'email address'],
  ['a home folder path', `see ${fakePath}`, 'home folder path'],
])('%s in a file fails the scan and is not repeated in the output', (_, text, rule) => {
  write('notes.md', `first line\n${text}\n`);
  const { ok, output } = scan();
  expect(ok).toBe(false);
  expect(output).toContain(`notes.md:2  `);
  expect(output).toContain(rule);
  expect(output).not.toContain(text);
});

test('a key that was committed and later deleted still fails', () => {
  write('notes.md', fakeKey);
  commit('add notes');
  rmSync(join(repo, 'notes.md'));
  commit('remove notes');
  const { ok, output } = scan();
  expect(ok).toBe(false);
  expect(output).toMatch(/history \w+ notes\.md/);
});

test('personal data in a commit message fails', () => {
  commit(`write to ${fakeEmail}`);
  expect(scan().ok).toBe(false);
});

test('media fails until its exact bytes are listed with an origin and a licence', () => {
  write('icon.png', png);
  expect(scan().output).toContain('media not listed');
  const asset = { path: 'icon.png', sha256: sha256(png), origin: 'drawn here', license: 'MIT' };
  write('assets.json', JSON.stringify({ assets: [asset] }));
  expect(scan().ok).toBe(true);
  write('icon.png', Buffer.concat([png, Buffer.from([9])]));
  expect(scan().ok).toBe(false);
});

test('media under a text file name is still found', () => {
  write('notes.txt', png);
  expect(scan().output).toContain('media not listed');
});

test('the private list is matched without showing its text', () => {
  const list = join(repo, '.git', 'private-list');
  writeFileSync(list, 'Quiet Harbour\nre:\\bwren\\b\n');
  git('config', 'scan.denylist', list);
  expect(scan().ok).toBe(true);
  write('notes.md', 'A letter from quiet harbour');
  const { ok, output } = scan();
  expect(ok).toBe(false);
  expect(output).toContain('private list entry 1');
  expect(output.toLowerCase()).not.toContain('harbour');
  rmSync(list);
  expect(scan().output).toContain('the file is missing');
});

test('strict identity refuses unsigned commits, other addresses and tool credits', () => {
  const strict = { SCAN_IDENTITY: 'strict' };
  expect(scan(strict).output).toContain('commit is not signed');
  commit(`tidy up\n\n${['Co-Authored', 'By: A Tool <tool@example.com>'].join('-')}`);
  expect(scan(strict).output).toContain('message credits a tool');
  git('config', 'user.email', 'tester@example.com');
  commit('another');
  expect(scan(strict).output).toContain('not a noreply address');
  expect(scan().ok).toBe(true);
});

test('a missing gitleaks fails where it is required', () => {
  const node = process.execPath;
  const run = spawnSync(node, [resolve('scripts/scan.ts'), repo], {
    encoding: 'utf8',
    env: { PATH: '/usr/bin:/bin', REQUIRE_GITLEAKS: '1' },
  });
  expect(run.status).toBe(1);
  expect(run.stderr).toContain('gitleaks is required');
});
