/** Fails when the built site holds something shaped like a secret, or text that belongs to the proxy. */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import ts from 'typescript';
import { findSecrets, isBinary } from './lib/rules.ts';

const SETTINGS = /^(package(-lock)?|tsconfig|wrangler)\b/;
const WINDOW = 24;
const WINDOW_CJK = 10;
const CJK = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/gu;

const filesIn = (dir: string): string[] =>
  existsSync(dir)
    ? readdirSync(dir, { recursive: true, withFileTypes: true })
        .filter((entry) => entry.isFile() && !entry.parentPath.includes('node_modules'))
        .map((entry) => join(entry.parentPath, entry.name))
    : [];

/** Text with the files packed into it as base64 written out after it. */
const unpacked = (text: string) =>
  [
    text,
    ...[...text.matchAll(/;base64,([\w+/=]+)/g)].map(([, data = '']) =>
      Buffer.from(data, 'base64').toString('utf8'),
    ),
  ].join('\n');

/** Letters and digits only, with escapes undone, so quoting and line breaks make no difference. */
const plain = (text: string) =>
  text
    .replace(/\\u\{?([0-9a-f]{4,6})\}?/gi, (_, code: string) =>
      String.fromCodePoint(parseInt(code, 16)),
    )
    .replace(/\\[nrt]/g, ' ')
    .replace(/[^\p{L}\p{N}]/gu, '')
    .toLowerCase();

/** The texts written in a file: the strings of a script, or all of any other file. */
function texts(file: string): string[] {
  const source = readFileSync(file, 'utf8');
  if (!/\.[cm]?[jt]s$/.test(file)) return [source];
  const found: string[] = [];
  const visit = (node: ts.Node) => {
    if (
      ts.isStringLiteralLike(node) ||
      ts.isTemplateHead(node) ||
      ts.isTemplateMiddleOrTemplateTail(node)
    )
      found.push(node.text);
    ts.forEachChild(node, visit);
  };
  visit(ts.createSourceFile(file, source, ts.ScriptTarget.Latest));
  return found;
}

/** Every stretch of a text long enough to be recognised. */
function windows(text: string): string[] {
  const clean = plain(text);
  const cjk = (clean.match(CJK)?.length ?? 0) > clean.length / 3;
  const length = cjk ? WINDOW_CJK : WINDOW;
  const count = Math.max(0, clean.length - length + 1);
  return Array.from({ length: count }, (_, i) => clean.slice(i, i + length));
}

export function checkDist(distDir: string, proxyDir: string): string[] {
  const files = filesIn(distDir);
  if (!files.length) return [`${distDir} is empty; build first`];
  const privateText = new Set(
    filesIn(proxyDir)
      .filter((file) => !SETTINGS.test(basename(file)) && !isBinary(readFileSync(file)))
      .flatMap(texts)
      .flatMap(windows),
  );
  if (!privateText.size) return [`no text found in ${proxyDir} to check against`];
  return files.flatMap((file) => {
    const data = readFileSync(file);
    if (isBinary(data)) return [];
    const text = unpacked(data.toString('utf8'));
    const built = plain(text);
    const leaked = [...privateText].some((part) => built.includes(part)) ? ['proxy text'] : [];
    return [...findSecrets(text), ...leaked].map((what) => `${file}: ${what}`);
  });
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const problems = checkDist('dist', 'proxy');
  for (const problem of problems) console.error(problem);
  if (problems.length) process.exitCode = 1;
  else console.log(`dist clean: ${filesIn('dist').length} files`);
}
