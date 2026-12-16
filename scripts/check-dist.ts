/** Fails when the built site holds something shaped like a secret, or text that belongs to the proxy. */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { findSecrets, isBinary } from './lib/rules.ts';

const filesIn = (dir: string): string[] =>
  existsSync(dir)
    ? readdirSync(dir, { recursive: true, withFileTypes: true })
        .filter((entry) => entry.isFile() && !entry.parentPath.includes('node_modules'))
        .map((entry) => join(entry.parentPath, entry.name))
    : [];

/** The plain runs of text in a source file that survive bundling: no quotes, escapes or line breaks. */
const runs = (source: string) =>
  source
    .split(/[\n"'`\\${}]/)
    .map((run) => run.trim())
    .filter((run) => run.length >= 24 && /[a-z]{3,} [a-z]{2,}/i.test(run));

export function checkDist(distDir: string, proxyDir: string): string[] {
  const files = filesIn(distDir);
  if (!files.length) return [`${distDir} is empty; build first`];
  const secretText = filesIn(proxyDir)
    .filter((file) => /\.(ts|js|json|md|txt|toml|jsonc)$/.test(file))
    .flatMap((file) => runs(readFileSync(file, 'utf8')));
  if (!secretText.length) return [`no text found in ${proxyDir} to check against`];
  return files.flatMap((file) => {
    const data = readFileSync(file);
    if (isBinary(data)) return [];
    const text = data.toString('utf8');
    const leaked = secretText.some((run) => text.includes(run)) ? ['proxy text'] : [];
    return [...findSecrets(text), ...leaked].map((what) => `${file}: ${what}`);
  });
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const problems = checkDist('dist', 'proxy');
  for (const problem of problems) console.error(problem);
  if (problems.length) process.exitCode = 1;
  else console.log(`dist clean: ${filesIn('dist').length} files`);
}
