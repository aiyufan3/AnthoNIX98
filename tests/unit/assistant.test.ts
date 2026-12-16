import { expect, test, vi } from 'vitest';
import { site } from '../../site.config.ts';
import { answer, answerLocally } from '../../src/assistant/answer.ts';
import { readBlocks } from '../../src/assistant/blocks.ts';
import type { AssistantConfig } from '../../src/assistant/config.ts';
import { createConversation } from '../../src/assistant/conversation.ts';
import { findFacts } from '../../src/assistant/facts.ts';
import { MAX_QUESTION, MAX_TURNS, recent, type Turn } from '../../src/assistant/protocol.ts';

const config: AssistantConfig = {
  title: 'Helper',
  greeting: '',
  proxy: '',
  suggestions: [],
  unknown: 'not known',
  facts: [
    { title: 'AI work', keywords: ['ai', 'model'], text: 'Trained a small model.' },
    { title: 'Boats', keywords: ['boat', 'sail', '船'], text: 'Built two boats.' },
    { title: 'Contact', keywords: ['contact', 'email'], text: 'Write a letter.' },
  ],
};
const live = { ...config, proxy: 'https://proxy.example' };
const never = new AbortController().signal;
const reply = (body: unknown, status = 200) => vi.fn(async () => Response.json(body, { status }));

test('finds a fact by whole words, so "email" is not a question about AI', () => {
  expect(findFacts('what is the email?', config.facts)[0]?.title).toBe('Contact');
  expect(findFacts('any AI?', config.facts)[0]?.title).toBe('AI work');
  expect(findFacts('did you go sailing on boats', config.facts)[0]?.title).toBe('Boats');
  expect(findFacts('有没有船？', config.facts)[0]?.title).toBe('Boats');
});

test('says it does not know rather than offering something near', () => {
  for (const question of [
    'what is the weather',
    'who won in 1998',
    'again and again',
    '???',
    '二十',
  ]) {
    expect(answerLocally(question, [], config), question).toMatchObject({
      from: 'nothing',
      text: 'not known',
      sources: [],
    });
  }
});

test('remembers what was asked', () => {
  const before: Turn[] = [
    { role: 'user', text: 'one' },
    { role: 'assistant', text: 'x' },
    { role: 'user', text: 'two' },
  ];
  expect(answerLocally('What did I just ask?', before, config).text).toContain('two');
  expect(answerLocally('what was my first question', before, config).text).toContain('one');
  expect(answerLocally('我刚才问了什么', before, config).text).toContain('two');
  expect(answerLocally('what did i ask', [], config).text).toContain('first question');
});

test('the example answers every suggestion, and every window it names exists', async () => {
  const { apps } = await import('../../src/apps/index.ts');
  const { facts, suggestions } = site.assistant;
  for (const question of suggestions)
    expect(findFacts(question, facts).length, question).toBeGreaterThan(0);
  for (const { window } of facts) if (window) expect(apps.map(({ id }) => id)).toContain(window);
  expect(new Set(facts.map(({ title }) => title)).size).toBe(facts.length);
  expect(answerLocally('Who is Anthony?', [], site.assistant).text).toContain('invented');
  expect(answerLocally('Is the story true?', [], site.assistant).text).toContain('fiction');
});

test('asks the proxy with only the conversation, and takes its answer', async () => {
  const ask = reply({ text: ' From a model ', sources: ['Boats'] });
  const before: Turn[] = [{ role: 'user', text: 'hi' }];
  const got = await answer('boats?', before, live, never, ask);
  expect(got).toEqual({ text: 'From a model', sources: ['Boats'], from: 'model' });
  const [url, init] = ask.mock.calls[0] as unknown as [URL, RequestInit];
  expect(String(url)).toBe('https://proxy.example/ask');
  expect(JSON.parse(String(init.body))).toEqual({
    turns: [...before, { role: 'user', text: 'boats?' }],
  });
});

test('falls back to the facts when the proxy fails in any way', async () => {
  const failures = [
    reply({ error: 'rate' }, 429),
    reply({ text: '', sources: [] }),
    reply({ text: 'no sources' }),
    reply('nonsense'),
    vi.fn(async () => new Response('<html>')),
    vi.fn(async () => Promise.reject(new TypeError('offline'))),
  ];
  for (const ask of failures) {
    expect(await answer('boats?', [], live, never, ask)).toMatchObject({
      text: 'Built two boats.',
      from: 'facts',
      fellBack: true,
    });
  }
  const unused = reply({});
  await answer('boats?', [], config, never, unused);
  await answer('what did i ask', [], live, never, unused);
  expect(unused).not.toHaveBeenCalled();
});

test('sends a short history that starts with a question', () => {
  const long = Array.from({ length: 40 }, (_, i): Turn => ({
    role: i % 2 ? 'assistant' : 'user',
    text: 'x'.repeat(9000),
  }));
  const sent = recent(long);
  expect(sent.length).toBeLessThanOrEqual(MAX_TURNS);
  expect(sent[0]?.role).toBe('user');
  expect(sent[0]?.text).toHaveLength(MAX_QUESTION);
});

test('one question at a time, and a failure never enters the history', async () => {
  const seen: (readonly Turn[])[] = [];
  let finish = () => {};
  const conversation = createConversation(
    async (question, before) => {
      seen.push(before);
      await new Promise<void>((resolve) => (finish = resolve));
      return {
        text: `about ${question}`,
        sources: [],
        from: question === 'odd' ? 'nothing' : 'facts',
      };
    },
    () => {},
  );
  const first = conversation.ask('  odd ');
  expect(await conversation.ask('second')).toBe(false);
  expect(conversation.entries()).toHaveLength(1);
  finish();
  expect(await first).toBe(true);
  expect(await conversation.ask('   ')).toBe(false);
  const next = conversation.ask('third');
  expect(seen[1]).toEqual([{ role: 'user', text: 'odd' }]);
  finish();
  await next;
  expect(conversation.busy()).toBe(false);
});

test('reads the Markdown a model writes, and leaves markup as text', () => {
  expect(
    readBlocks('Hello **you**\nand me\n\n## Next\n- one\n- `two`\n1. three\n\n<b>x</b>'),
  ).toEqual([
    { kind: 'text', text: 'Hello you and me' },
    { kind: 'heading', text: 'Next' },
    { kind: 'list', items: ['one', 'two', 'three'] },
    { kind: 'text', text: '<b>x</b>' },
  ]);
});
