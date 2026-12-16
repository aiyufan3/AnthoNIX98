import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { expect, test } from 'vitest';

const slug = (heading: string) =>
  heading
    .toLowerCase()
    .replace(/[^\p{L}\p{N} -]/gu, '')
    .trim()
    .replaceAll(' ', '-');
const headings = (file: string) =>
  [...readFileSync(file, 'utf8').matchAll(/^#+ (.+)$/gm)].map(([, text = '']) => slug(text));

test('every link from one document to another file or heading works', () => {
  for (const file of ['README.md', 'CONTRIBUTING.md', 'AGENTS.md', 'docs/proxy.md']) {
    const text = readFileSync(file, 'utf8');
    for (const [, link = ''] of text.matchAll(/\]\((?!https?:)([^)]+)\)/g)) {
      const [path = '', heading] = link.split('#');
      const target = path ? join(dirname(file), path) : file;
      expect(existsSync(target), `${file} → ${link}`).toBe(true);
      if (heading) expect(headings(target), `${file} → ${link}`).toContain(heading);
    }
  }
});

test('every command a document tells you to run exists', () => {
  const { scripts } = JSON.parse(readFileSync('package.json', 'utf8')) as {
    scripts: Record<string, string>;
  };
  for (const file of ['README.md', 'CONTRIBUTING.md', 'AGENTS.md', 'docs/proxy.md']) {
    for (const [, name = ''] of readFileSync(file, 'utf8').matchAll(/npm run ([\w:]+)/g))
      expect(Object.keys(scripts), `${file}: ${name}`).toContain(name);
  }
});

test('the example window in README.md is the one the browser tests open', () => {
  const block =
    /^ {3}```ts\n([\s\S]*?)^ {3}```/m.exec(readFileSync('README.md', 'utf8'))?.[1] ?? '';
  const tested = readFileSync('tests/support/config/windows/countdown.ts', 'utf8');
  expect(block.replace(/^ {3}/gm, '')).toBe(tested.replace('../../../../src/', '../src/'));
});

test('README.md names every icon, colour letter and file of the interface', async () => {
  const { ICONS } = await import('../../src/icons/pixel.ts');
  const text = readFileSync('README.md', 'utf8');
  for (const name of [...Object.keys(ICONS), 'copyButton', 'createGauge', 'windows.config.ts'])
    expect(text, name).toContain(`\`${name}`);
});
