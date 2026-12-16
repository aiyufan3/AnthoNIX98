import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { ESLint } from 'eslint';
import { build } from 'vite';
import { checkDist } from '../../scripts/check-dist.ts';

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'dist-'));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

/** Bundles one entry file the way the site is bundled, and checks the result. */
async function bundled(source: string) {
  const entry = join(dir, 'entry.ts');
  const outDir = join(dir, 'out');
  writeFileSync(entry, source);
  await build({
    configFile: false,
    logLevel: 'silent',
    root: dir,
    build: { outDir, lib: { entry, formats: ['es'], fileName: 'entry' }, minify: true },
  });
  return checkDist(outDir, 'proxy');
}

test('a bundle without proxy text passes', async () => {
  expect(await bundled('console.log("hello")')).toEqual([]);
});

test('a bundle that imports the proxy prompt fails', async () => {
  const prompt = JSON.stringify(resolve('proxy/prompt.example.ts'));
  const problems = await bundled(
    `import { EXAMPLE_PROMPT } from ${prompt}; console.log(EXAMPLE_PROMPT)`,
  );
  expect(problems.join()).toContain('proxy text');
});

test('a key in the bundle fails', async () => {
  const key = ['sk', 'a1B2c3D4e5F6g7H8i9J0k1L2m3'].join('-');
  expect((await bundled(`console.log("${key}")`)).join()).toContain('sk- key');
});

test('nothing to check is a failure, not a pass', () => {
  expect(checkDist(join(dir, 'missing'), 'proxy').join()).toContain('is empty');
  mkdirSync(join(dir, 'out'));
  writeFileSync(join(dir, 'out', 'a.js'), '1');
  expect(checkDist(join(dir, 'out'), join(dir, 'no-proxy')).join()).toContain('no text found');
});

test('lint refuses a proxy import and innerHTML in site code', async () => {
  const code = `import { EXAMPLE_PROMPT } from '../proxy/prompt.example.ts';\ndocument.body.innerHTML = EXAMPLE_PROMPT;\n`;
  const [result] = await new ESLint().lintText(code, { filePath: 'src/sample.ts' });
  const rules = result?.messages.map((message) => message.ruleId);
  expect(rules).toContain('no-restricted-imports');
  expect(rules).toContain('no-restricted-properties');
});
