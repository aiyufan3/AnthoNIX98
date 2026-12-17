import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { ESLint } from 'eslint';
import { build, type Plugin } from 'vite';
import { checkDist } from '../../scripts/check-dist.ts';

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

const key = ['sk', 'a1B2c3D4e5F6g7H8i9J0k1L2m3'].join('-');

test('a bundle with nothing shaped like a key passes', async () => {
  expect(checkDist(await bundle('console.log("hello")'))).toEqual([]);
});

test('a key in the bundle fails', async () => {
  expect(checkDist(await bundle(`console.log("${key}")`)).join()).toContain('sk- key');
});

test('a key packed into the bundle as base64 fails', () => {
  const packed = Buffer.from(`const k = "${key}"`).toString('base64');
  writeFileSync(join(dir, 'a.js'), `const u = "data:text/plain;base64,${packed}"`);
  expect(checkDist(dir).join()).toContain('sk- key');
});

test('nothing to check is a failure, not a pass', () => {
  expect(checkDist(join(dir, 'missing')).join()).toContain('is empty');
  mkdirSync(join(dir, 'out'));
  writeFileSync(join(dir, 'out', 'a.js'), '1');
  expect(checkDist(join(dir, 'out'))).toEqual([]);
});

test('lint refuses innerHTML, and any way into the AI layer but its front door', async () => {
  const rules = async (code: string, filePath = 'src/sample.ts') => {
    const [result] = await new ESLint().lintText(code, { filePath });
    return result?.messages.map((message) => message.ruleId);
  };
  const deep = `import { findFact } from '../ai/facts.ts';\ndocument.body.innerHTML = String(findFact);\n`;
  expect(await rules(deep, 'src/apps/sample.ts')).toEqual([
    'no-restricted-imports',
    'no-restricted-properties',
  ]);
  expect(await rules(deep, 'src/apps/sample.js')).toContain('no-restricted-imports');
  const door = `import { answer } from '../ai/index.ts';\nanswer.toString();\n`;
  expect(await rules(door, 'src/apps/sample.ts')).toEqual([]);
  expect(await rules(`await import('../ai/facts.ts');\n`, 'src/apps/sample.ts')).toEqual([
    'no-restricted-syntax',
  ]);
  expect(await rules(`await import('../ai/index.ts');\n`, 'src/apps/sample.ts')).toEqual([]);
  for (const hidden of ['`../ai/facts.ts`', "'../ai/' + 'facts.ts'"])
    expect(await rules(`await import(${hidden});\n`, 'src/apps/sample.ts'), hidden).toEqual([
      'no-restricted-syntax',
    ]);
  // Inside, the layer reads only the configuration and the archive, and never the page or the network.
  const inside = (code: string) => rules(code, 'src/ai/sample.ts');
  for (const from of ['../ui/element.ts', './../ui/element.ts', 'vite', './sub/a.ts'])
    expect(await inside(`import { el } from '${from}';\nel('p');\n`), from).toEqual([
      'no-restricted-imports',
    ]);
  expect(
    await inside(`import { loadArchive } from '../archive/archive.ts';\nloadArchive();\n`),
  ).toEqual(['no-restricted-imports']);
  expect(await inside(`import { a } from './facts.ts';\nexport const b = a;\n`)).toEqual([]);
  expect(await inside(`await import('./facts.ts');\n`)).toEqual(['no-restricted-syntax']);
  expect(
    await inside(`import { site } from '../../site.config.ts';\nexport const n = site.name;\n`),
  ).toEqual([]);
  expect(
    await inside(
      `import type { Archive } from '../archive/archive.ts';\nexport type A = Archive;\n`,
    ),
  ).toEqual([]);
  for (const use of [
    'export const t = document.title;',
    'void fetch("/a");',
    'export const n = window.name;',
    'localStorage.clear();',
    'sessionStorage.clear();',
    'void globalThis.fetch("/a");',
    'export const l = location.href;',
    'export const u = navigator.userAgent;',
    'export const e = new EventSource("/a");',
  ])
    expect(await inside(`${use}\n`), use).toEqual(['no-restricted-globals']);
});

test('lint keeps your own files on the stable interface, and keys out of every setting', async () => {
  const rules = async (code: string, filePath: string) => {
    const [result] = await new ESLint().lintText(code, { filePath });
    return result?.messages.map((message) => message.ruleId);
  };
  const el = (from: string) => `import { el } from '${from}';\nel('p');\n`;
  expect(await rules(el('../src/public.ts'), 'windows/a.ts')).toEqual([]);
  expect(await rules(el('../src/ui/element.ts'), 'windows/a.ts')).toEqual([
    'no-restricted-imports',
  ]);
  expect(await rules(el('../src/ai/index.ts'), 'ai.config.ts')).toEqual(['no-restricted-imports']);
  expect(await rules(`await import('./src/ui/element.ts');\n`, 'ai.config.ts')).toEqual([
    'no-restricted-syntax',
  ]);
  expect(await rules(`await import('../src/ai/facts.ts');\n`, 'windows/a.ts')).toContain(
    'no-restricted-syntax',
  );
  // The README's example of an answer source passes as it is.
  const readme = readFileSync('README.md', 'utf8');
  const example = /### The AI layer[\s\S]*?```ts\n([\s\S]*?)```/.exec(readme)?.[1];
  expect(example).toContain('AnswerSource');
  expect(await rules(example ?? '', 'ai.config.ts')).toEqual([]);
  for (const file of ['site.config.ts', 'ai.config.ts'])
    for (const field of [
      'apiKey',
      'token',
      'apiToken',
      'clientSecret',
      'prompt',
      'system',
      'instructions',
      "'x-api-key'",
      "'system_prompt'",
      'apiKeys',
      'secrets',
      'prompts',
      'passwd',
      'accessTokens',
      'tokens',
      'secret_tokens',
      'user_tokens',
      'github_tokens',
      'apiKeyList',
      'secretValue',
      'clientCredentialsFile',
      'refresh_token',
      'bearer_token',
      'secret_max_tokens',
      'tokenList',
      'tokenValue',
      'authHeader',
    ])
      expect(await rules(`export const a = { b: { ${field}: 'x' } };\n`, file), field).toEqual([
        'no-restricted-syntax',
      ]);
  const ordinary = [
    'keywords',
    'max_tokens',
    'max_completion_tokens',
    'budget_tokens',
    'min_tokens',
    'skip_special_tokens',
    'truncate_prompt_tokens',
    'top_n_tokens',
    'spaces_between_special_tokens',
    'max_output_tokens',
    'max_new_tokens',
    'return_tokens',
    'banned_tokens',
    'tokenizer',
    'prompt_tokens',
    'temperature',
    'response_format',
    'reasoning_effort',
    'stop_token_ids',
    'thinking_token_budget',
    'prompt_cache_key',
    'safe_prompt',
    'cache_prompt',
    'add_generation_prompt',
  ];
  ordinary.push('headers');
  const fine = `export const a = { extra: { ${ordinary.map((name) => `${name}: 1`).join(', ')} } };\n`;
  expect(await rules(fine, 'ai.config.ts')).toEqual([]);
  const files = `export const a = { 'SYSTEM.LOG': 'x', 'SECRET.TXT': 'x' };\n`;
  expect(await rules(files, 'story.config.ts')).toEqual([]);
});
