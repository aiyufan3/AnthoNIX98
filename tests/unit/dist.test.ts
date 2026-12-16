import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { ESLint } from 'eslint';
import { build, type Plugin } from 'vite';
import { checkDist } from '../../scripts/check-dist.ts';
import { refuseProxy } from '../../vite.config.ts';

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'dist-'));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

/** Bundles one entry file the way the site is bundled. */
async function bundle(source: string, plugins: Plugin[] = []) {
  const entry = join(dir, 'entry.ts');
  const outDir = join(dir, 'out');
  writeFileSync(entry, source);
  await build({
    configFile: false,
    logLevel: 'silent',
    root: dir,
    plugins,
    build: { outDir, lib: { entry, formats: ['es'], fileName: 'entry' }, minify: true },
  });
  return outDir;
}

test('a bundle without proxy text passes', async () => {
  expect(checkDist(await bundle('console.log("hello")'), 'proxy')).toEqual([]);
});

test('a bundle that holds the proxy prompt fails', async () => {
  const prompt = JSON.stringify(resolve('proxy/prompt.example.ts'));
  const out = await bundle(`import { EXAMPLE_PROMPT } from ${prompt}; console.log(EXAMPLE_PROMPT)`);
  expect(checkDist(out, 'proxy').join()).toContain('proxy text');
});

test.each([
  [
    'short lines',
    'p.ts',
    'export default `Be kind.\nBe brief.\nSay what you know.\nSay no more.`;',
  ],
  [
    'Chinese text',
    'p.ts',
    "export default '你只根据给定的资料回答问题，资料没有写的就直接说不知道。';",
  ],
  ['a plain text file', 'p.yaml', 'role: You look after the harbour records and nothing else.'],
])('a prompt written as %s is recognised', async (_, name, text) => {
  const proxy = join(dir, 'proxy');
  mkdirSync(proxy);
  writeFileSync(join(proxy, name), text);
  const from = name.endsWith('.ts') ? `./proxy/${name}` : `./proxy/${name}?raw`;
  const out = await bundle(`import p from '${from}'; console.log(p)`);
  expect(checkDist(out, proxy).join()).toContain('proxy text');
});

test('a prompt packed into the bundle as base64 is recognised', () => {
  const text = readFileSync('proxy/prompt.example.ts').toString('base64');
  writeFileSync(join(dir, 'a.js'), `const u = "data:text/plain;base64,${text}"`);
  expect(checkDist(dir, 'proxy').join()).toContain('proxy text');
});

test('the build stops on any import of proxy code', async () => {
  const path = resolve('proxy/prompt.example.ts');
  for (const source of [
    `import { EXAMPLE_PROMPT } from '${path}'; console.log(EXAMPLE_PROMPT)`,
    `import('${path}').then(console.log)`,
    `import text from '${path}?raw'; console.log(text)`,
  ]) {
    await expect(bundle(source, [refuseProxy()])).rejects.toThrow('must not import proxy');
  }
  await expect(bundle('console.log(1)', [refuseProxy()])).resolves.toBeTruthy();
  expect(readFileSync('vite.config.ts', 'utf8')).toMatch(/plugins: .*refuseProxy\(\)/);
});

test('a key in the bundle fails', async () => {
  const key = ['sk', 'a1B2c3D4e5F6g7H8i9J0k1L2m3'].join('-');
  expect(checkDist(await bundle(`console.log("${key}")`), 'proxy').join()).toContain('sk- key');
});

test('nothing to check is a failure, not a pass', () => {
  expect(checkDist(join(dir, 'missing'), 'proxy').join()).toContain('is empty');
  mkdirSync(join(dir, 'out'));
  writeFileSync(join(dir, 'out', 'a.js'), '1');
  expect(checkDist(join(dir, 'out'), join(dir, 'no-proxy')).join()).toContain('no text found');
});

test('lint refuses proxy imports and innerHTML in site code', async () => {
  const rules = async (code: string, filePath = 'src/sample.ts') => {
    const [result] = await new ESLint().lintText(code, { filePath });
    return result?.messages.map((message) => message.ruleId);
  };
  const named = `import { EXAMPLE_PROMPT } from '../proxy/prompt.example.ts';\ndocument.body.innerHTML = EXAMPLE_PROMPT;\n`;
  expect(await rules(named)).toEqual(['no-restricted-imports', 'no-restricted-properties']);
  expect(await rules(named, 'src/sample.js')).toContain('no-restricted-imports');
  expect(await rules(`import p from '../proxy';\nalert(p);\n`)).toEqual(['no-restricted-imports']);
  expect(await rules(`await import('../proxy/prompt.example.ts');\n`)).toEqual([
    'no-restricted-syntax',
  ]);
});
