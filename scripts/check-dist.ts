/** Fails when the built site holds something shaped like a secret, also in a file packed into it as base64. */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { findSecrets, isBinary } from './lib/rules.ts';

const filesIn = (dir: string): string[] =>
  existsSync(dir)
    ? readdirSync(dir, { recursive: true, withFileTypes: true })
        .filter((entry) => entry.isFile())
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

export function checkDist(distDir: string): string[] {
  const files = filesIn(distDir);
  if (!files.length) return [`${distDir} is empty; build first`];
  return files.flatMap((file) => {
    const data = readFileSync(file);
    if (isBinary(data)) return [];
    return findSecrets(unpacked(data.toString('utf8'))).map((what) => `${file}: ${what}`);
  });
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const problems = checkDist('dist');
  for (const problem of problems) console.error(problem);
  if (problems.length) process.exitCode = 1;
  else console.log(`dist clean: ${filesIn('dist').length} files`);
}
