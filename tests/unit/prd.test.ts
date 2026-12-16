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
    'There is no good answer yet for small boat crews: An app that helps crews plan and track the tides. Signal drops in fog.',
  );
  expect(draft.goal).toBe(
    'Give small boat crews a first version worth coming back to. Limits: 6 weeks, two people.',
  );
  expect(draft.scope).toContain('Plan and organise');
});

test('the plan fits the time there is', () => {
  for (const total of [3, 4, 5, 6, 7, 12, 90]) {
    const { rollout } = draftFrom({ ...idea, limits: `${total} weeks` });
    const weeks = rollout.map((line) => Number(/\((\d+) weeks?\)/.exec(line)?.[1]));
    expect(
      weeks.reduce((sum, n) => sum + n, 0),
      String(total),
    ).toBe(total);
    expect(Math.min(...weeks)).toBeGreaterThan(0);
  }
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
    fellBack: false,
  });
  for (const ask of [
    from({ ...whole, risks: [] }),
    from({ ...whole, goal: 7 }),
    from(whole, 500),
    from(null),
  ]) {
    expect(await writeDraft(idea, 'https://proxy.example', signal, ask)).toMatchObject({
      by: 'rules',
      fellBack: true,
    });
  }
  expect(readDraft({ ...whole, scope: Array(50).fill('x') })?.scope).toHaveLength(8);
  const unused = from(whole);
  expect((await writeDraft(idea, '', signal, unused)).by).toBe('rules');
  expect(unused).not.toHaveBeenCalled();
});
