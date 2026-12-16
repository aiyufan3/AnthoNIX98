import { expect, test } from 'vitest';
import { checkStyles } from '../../scripts/check-styles.ts';

const tokens = ':root { --ink: #000; }';

test('accepts defined and used variables', () => {
  expect(checkStyles({ 'tokens.css': tokens, 'a.css': '#desktop { color: var(--ink); }' })).toEqual(
    [],
  );
});

test('finds undefined, unused and misplaced values', () => {
  const problems = checkStyles({
    'tokens.css': tokens,
    'a.css': '.a { color: var(--missing); }\n.b { color: #fff; }\n.c { color: rgb(0 0 0); }',
  });
  expect(problems).toEqual([
    'a.css:2 colour outside tokens.css',
    'a.css:3 colour outside tokens.css',
    'a.css undefined --missing',
    'unused --ink',
  ]);
});

test('follows variables that are set and read from code', () => {
  const code = `node.style.setProperty('--level', '1');`;
  expect(checkStyles({ 'a.ts': code, 'a.css': '.a { width: var(--level); }' })).toEqual([]);
  expect(checkStyles({ 'a.ts': `read('--nowhere')` })).toEqual(['a.ts undefined --nowhere']);
});
