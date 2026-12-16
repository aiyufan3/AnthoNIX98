/** Fails on a style variable that is undefined or unused, and on a colour written outside tokens.css. */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const TOKENS = 'tokens.css';
const COLOUR = /#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?|oklch|oklab|lab|lch)\(/i;

const NAMED =
  /:[^;{]*\b(?:black|white|gr[ae]y|silver|red|maroon|blue|navy|teal|aqua|cyan|green|lime|olive|yellow|orange|purple|fuchsia|magenta|pink|brown|gold|beige|ivory|tan)\b(?!-)/i;

export function checkStyles(sources: Readonly<Record<string, string>>): string[] {
  const problems: string[] = [];
  const defined = new Set<string>();
  const used = new Map<string, string>();
  for (const [file, source] of Object.entries(sources)) {
    const code = source.replace(/\/\*[\s\S]*?\*\//g, '');
    for (const [, name = ''] of code.matchAll(/(?<![\w-])(--[\w-]+)\s*:/g)) defined.add(name);
    for (const [, name = ''] of code.matchAll(/setProperty\(\s*['"](--[\w-]+)/g)) defined.add(name);
    for (const [, name = ''] of code.matchAll(/(?:var\(\s*|['"])(--[\w-]+)/g)) {
      if (!new RegExp(`setProperty\\(\\s*['"]${name}`).test(code)) used.set(name, file);
    }
    if (file.endsWith(TOKENS)) continue;
    code.split('\n').forEach((line, i) => {
      if (COLOUR.test(line.replace(/['"]#[a-z][\w-]*['"]/gi, '').replace(/^#[a-z][\w-]*/i, '')))
        problems.push(`${file}:${i + 1} colour outside ${TOKENS}`);
      else if (file.endsWith('.css') && NAMED.test(line.replace(/var\([^)]*\)/g, '')))
        problems.push(`${file}:${i + 1} named colour outside ${TOKENS}`);
    });
  }
  for (const [name, file] of used)
    if (!defined.has(name)) problems.push(`${file} undefined ${name}`);
  for (const name of defined) if (!used.has(name)) problems.push(`unused ${name}`);
  return problems;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const files = readdirSync('src', { recursive: true, encoding: 'utf8' })
    .filter((file) => /\.(css|ts)$/.test(file))
    .map((file) => join('src', file));
  const problems = checkStyles(Object.fromEntries(files.map((f) => [f, readFileSync(f, 'utf8')])));
  for (const problem of problems) console.error(problem);
  if (problems.length) process.exitCode = 1;
  else console.log(`styles clean: ${files.length} files`);
}
