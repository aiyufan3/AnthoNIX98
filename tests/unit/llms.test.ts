import { expect, test } from 'vitest';
import { llmsText, oldProxy } from '../../scripts/lib/llms.ts';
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
  // The greeting says who the facts are about, such as an example character; nothing says they are about the owner.
  expect(text).toContain(`says: “${example.greeting}”`);
  expect(text).toContain('Other text on the site, such as the story, may be invented.');
  expect(text).not.toMatch(/owner/i);
  for (const other of [example.unknown, ...example.suggestions]) expect(text).not.toContain(other);
});

test('a copy that still names a proxy is told that it is no longer asked, and how to ask it', () => {
  expect(oldProxy(site, {})).toBeUndefined();
  const named = { ...site, assistant: { ...example, proxy: 'https://ask.example.com' } };
  expect(oldProxy(named, {})).toContain('https://ask.example.com');
  expect(oldProxy(named, {})).toContain('ai.config.ts');
  expect(oldProxy(site, { VITE_ASSISTANT_PROXY: 'https://other.example' })).toContain(
    'https://other.example',
  );
});
