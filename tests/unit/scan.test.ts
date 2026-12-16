import { execFileSync, spawnSync } from 'node:child_process';
import {
  chmodSync,
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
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
  git('config', 'tag.gpgsign', 'false');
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

test('international, joined and bracketed phone numbers fail, and fictional ones pass', () => {
  for (const number of [
    ['tel:+1', '4158675309'].join(''),
    ['(415)', '867-5309'].join(''),
    ['+44 20', '7946', '1958'].join(' '),
  ]) {
    write('notes.md', number);
    expect(scan().output, number).toContain('phone number');
  }
  write(
    'notes.md',
    '+1 415-555-0142, icon@2x.png, https://example.com/home/page, someone@example.com, href="/home/about", viewBox="100 200 1000 800", git@gitlab.com:a/b',
  );
  expect(scan().ok).toBe(true);
});

test('a name that matches is blanked in the output', () => {
  write(`cv ${fakeEmail}.txt`, 'x');
  const { ok, output } = scan();
  expect(ok).toBe(false);
  expect(output).toContain('cv ***');
  expect(output).not.toContain(fakeEmail);
});

test('tag messages, tag names and other branches are scanned', () => {
  git('tag', '-a', 'v1', '-m', fakeKey);
  expect(scan().output).toContain('ref v1 message');
  git('tag', '-d', 'v1');
  git('tag', fakeKey);
  const named = scan().output;
  expect(named).toContain('ref ***');
  expect(named).not.toContain(fakeKey);
  git('tag', '-d', fakeKey);
  git('switch', '-q', '-c', 'side');
  write('notes.md', fakeKey);
  commit('side work');
  git('switch', '-q', '-');
  expect(scan().ok).toBe(false);
});

test('media that was committed and later deleted still fails', () => {
  write('icon.png', png);
  commit('add icon');
  rmSync(join(repo, 'icon.png'));
  commit('remove icon');
  expect(scan().output).toMatch(/history \w+ icon\.png {2}media/);
});

test('ignored files, stashes and links to folders do not stop the scan', () => {
  write('.gitignore', '.dev.vars\n');
  write('.dev.vars', fakeKey);
  mkdirSync(join(repo, 'docs'));
  write('docs/a.md', 'a');
  symlinkSync('docs', join(repo, 'link'));
  commit('settings');
  write('notes.md', fakeKey);
  git('stash', '-u', '-q');
  expect(scan()).toMatchObject({ ok: true });
});

test('a gitleaks finding fails the scan, and gitleaks is told to hide what it finds', () => {
  const bin = join(repo, '.git', 'bin');
  mkdirSync(bin);
  const fake = join(bin, 'gitleaks');
  writeFileSync(fake, '#!/bin/sh\n[ "$1" = version ] && exit 0\necho "$@" > "$0.args"\nexit 1\n');
  chmodSync(fake, 0o755);
  const { ok, output } = scan({ PATH: `${bin}:${process.env.PATH}` });
  expect(ok).toBe(false);
  expect(output).toContain('gitleaks failed');
  expect(readFileSync(`${fake}.args`, 'utf8')).toContain('--redact');
});

test('the hook lets a clean push through and stops one with a finding', () => {
  const bin = join(repo, '.git', 'bin');
  mkdirSync(bin);
  writeFileSync(join(bin, 'gitleaks'), '#!/bin/sh\nexit 0\n');
  chmodSync(join(bin, 'gitleaks'), 0o755);
  const remote = join(repo, '.git', 'remote');
  execFileSync('git', ['init', '-q', '--bare', remote]);
  cpSync('scripts', join(repo, 'scripts'), { recursive: true });
  cpSync('.githooks', join(repo, '.githooks'), { recursive: true });
  write('package.json', '{ "type": "module" }');
  git('config', 'core.hooksPath', '.githooks');
  commit('add scripts');
  const push = () =>
    spawnSync('git', ['push', '-q', remote, 'HEAD:refs/heads/x'], {
      cwd: repo,
      encoding: 'utf8',
      env: { ...process.env, SCAN_IDENTITY: '', PATH: `${bin}:${process.env.PATH}` },
    });
  expect(push().stderr).toBe('');
  write('notes.md', fakeKey);
  commit('notes');
  const refused = push();
  expect(refused.status).not.toBe(0);
  expect(refused.stderr).toContain('sk- key');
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
  writeFileSync(list, 're:(harbour');
  const invalid = scan();
  expect(invalid.output).toContain('private list entry 1 is not a valid pattern');
  expect(invalid.output).not.toContain('harbour');
  rmSync(list);
  expect(scan().output).toContain('the file is missing');
});

test('strict identity refuses unsigned commits, other addresses and tool credits', () => {
  const strict = { SCAN_IDENTITY: 'strict' };
  expect(scan(strict).output).toContain('commit is not signed');
  commit(`tidy up\n\n${['Co-Authored', 'By: Claude <tool@example.com>'].join('-')}`);
  expect(scan(strict).output).toContain('message credits a tool');
  git('config', 'user.email', 'tester@example.com');
  git('tag', '-a', 'v1', '-m', 'first');
  expect(scan(strict).output).toContain('tagger is not a noreply address');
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

test('a fork may put its own contact details in site.config.ts, but not a key', () => {
  write('site.config.ts', `email: '${fakeEmail}'`);
  expect(scan().ok).toBe(true);
  expect(scan({ SCAN_IDENTITY: 'strict' }).output).toContain('email address');
  write('site.config.ts', fakeKey);
  expect(scan().ok).toBe(false);
});

test('media on another branch counts as listed when that branch lists it', () => {
  git('switch', '-q', '-c', 'pictures');
  write('icon.png', png);
  const asset = { path: 'icon.png', sha256: sha256(png), origin: 'drawn here', license: 'MIT' };
  write('assets.json', JSON.stringify({ assets: [asset] }));
  commit('picture');
  git('switch', '-q', '-');
  expect(scan().ok).toBe(true);
  git('switch', '-q', 'pictures');
  write('assets.json', '{ "assets": [] }');
  commit('forget the picture');
  git('switch', '-q', '-');
  expect(scan().ok).toBe(false);
});
