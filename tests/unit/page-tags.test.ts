import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { site } from '../../site.config.ts';
import { PICTURE } from '../../scripts/lib/page-tags.ts';

function build(env: Record<string, string>) {
  const dir = mkdtempSync(join(tmpdir(), 'page-'));
  const run = spawnSync(
    'npx',
    ['vite', 'build', '--logLevel', 'error', '--outDir', dir, '--emptyOutDir'],
    {
      encoding: 'utf8',
      env: { ...process.env, VITEST: '', SITE_URL: '', ...env },
    },
  );
  const html = readFileSync(join(dir, 'index.html'), 'utf8');
  const picture = readFileSync(join(dir, PICTURE.file));
  rmSync(dir, { recursive: true });
  return { run, html, picture };
}

test('a published page describes itself with full addresses and a picture that exists', () => {
  const { run, html, picture } = build({ SITE_URL: 'https://you.example/desk/' });
  expect(run.stderr).toBe('');
  const content = (name: string) =>
    new RegExp(`<meta (?:name|property)="${name}" content="([^"]*)"`).exec(html)?.[1];
  expect(html.match(/<title>/g)).toHaveLength(1);
  expect(html).toContain('<link rel="canonical" href="https://you.example/desk/">');
  expect(content('og:image')).toBe('https://you.example/desk/social-preview.png');
  expect(content('twitter:image')).toBe(content('og:image'));
  expect(content('twitter:card')).toBe('summary_large_image');
  for (const name of ['description', 'og:title', 'og:description', 'og:url'])
    expect(content(name), name).toBeTruthy();
  // The size in a PNG's header is the size the tags give.
  expect([picture.readUInt32BE(16), picture.readUInt32BE(20)]).toEqual([
    PICTURE.width,
    PICTURE.height,
  ]);
  expect(picture.length).toBeLessThan(1_000_000);
});

test('a page that does not know its address leaves out what would be wrong', () => {
  const { html } = build({});
  expect(html).not.toContain('og:image');
  expect(html).not.toContain('canonical');
  expect(html).toContain('<title>');
  expect(site.title).toContain(site.name);
});
