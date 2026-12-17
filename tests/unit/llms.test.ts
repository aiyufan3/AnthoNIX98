import { expect, test } from 'vitest';
import { llmsText } from '../../scripts/lib/llms.ts';
import { example } from '../support/example.ts';

const site = {
  name: 'Test Desk',
  description: 'A desktop that only the tests see.',
  assistant: example,
};

test('llms.txt gives an agent the facts as their owner wrote them, and nothing else', () => {
  const found = { title: 'quillwort', keywords: [], text: 'Grows marsh plants.', found: true };
  const text = llmsText({ ...site, assistant: { ...example, facts: [...example.facts, found] } });
  expect(text.startsWith('# Test Desk\n\n> A desktop that only the tests see.\n')).toBe(true);
  for (const { title, text: written } of example.facts) {
    expect(text).toContain(`### ${title}\n\n${written.trim()}\n`);
  }
  // What the weekly job found is data in archive.json, not something the owner wrote.
  expect(text).not.toContain('quillwort');
  expect(text).toContain('[archive.json](archive.json)');
  // It says what speaks for the owner, and holds no greeting, suggestion or answer for not knowing.
  expect(text).toContain('Only they speak for the owner');
  for (const other of [example.greeting, example.unknown, ...example.suggestions])
    expect(text).not.toContain(other);
});
