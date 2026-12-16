import { expect, test, vi } from 'vitest';
import {
  asMarkdown,
  draftFrom,
  problemsWith,
  readDraft,
  SECTIONS,
  type Idea,
} from '../../src/prd/draft.ts';
import { writeDraft } from '../../src/prd/write.ts';

const idea: Idea = {
  idea: 'An app that helps crews plan and track the tides',
  user: 'small boat crews',
  context: 'signal drops in fog',
  limits: '6 weeks, two people',
};

test('reads as sentences and uses what was typed', () => {
  const draft = draftFrom(idea);
  expect(draft.problem).toBe(
    'Small boat crews have no good way to plan and track the tides. Signal drops in fog.',
  );
  expect(draft.goal).toBe(
    'Let small boat crews plan and track the tides, within these limits: 6 weeks, two people.',
  );
  expect(draft.name).toBe('Plan Track Tides');
  expect(draft.scope).toContain('Plan and organise');
  expect(draft.rollout.join()).toMatch(/3 weeks.*2 weeks.*1 week\)/);
});

test('fills every section for ideas of any kind', () => {
  for (const text of [
    'Sell hats',
    'build a tool to share maps',
    'a "Quiet Tide" reminder',
    '给船员看的潮汐表应用程序',
    'x'.repeat(500),
  ]) {
    const draft = draftFrom({ idea: text, user: 'you', context: '', limits: '' });
    for (const [key] of SECTIONS)
      expect(draft[key].length, `${text.slice(0, 20)} ${key}`).toBeGreaterThan(0);
    expect(draft.name).not.toBe('');
  }
  expect(draftFrom({ ...idea, idea: 'a "Quiet Tide" reminder' }).name).toBe('Quiet Tide');
});

test('asks for what is missing, and nothing else', () => {
  expect(problemsWith(idea)).toEqual({});
  expect(Object.keys(problemsWith({ ...idea, idea: 'short', user: ' ' }))).toEqual([
    'idea',
    'user',
  ]);
});

test('writes Markdown with every section', () => {
  const markdown = asMarkdown(draftFrom(idea));
  expect(markdown).toMatch(/^# /);
  for (const [, title] of SECTIONS) expect(markdown).toContain(`## ${title}`);
});

test('takes a whole draft from the proxy, and uses the rules for anything less', async () => {
  const whole = draftFrom(idea);
  const signal = new AbortController().signal;
  const from = (body: unknown, status = 200) => vi.fn(async () => Response.json(body, { status }));
  expect(await writeDraft(idea, 'https://proxy.example/', signal, from(whole))).toEqual({
    draft: whole,
    by: 'model',
  });
  for (const ask of [
    from({ ...whole, risks: [] }),
    from({ ...whole, goal: 7 }),
    from(whole, 500),
    from(null),
  ]) {
    expect((await writeDraft(idea, 'https://proxy.example', signal, ask)).by).toBe('rules');
  }
  expect(readDraft({ ...whole, scope: Array(50).fill('x') })?.scope).toHaveLength(8);
  const unused = from(whole);
  expect((await writeDraft(idea, '', signal, unused)).by).toBe('rules');
  expect(unused).not.toHaveBeenCalled();
});
