import type { AnswerSource } from '../../../src/public.ts';

/** The server of answers the browser tests stand in for, when a build is given one. */
const server = import.meta.env.VITE_TEST_ANSWERS;

/** A source as a copy might write one: it asks a server of its own, and holds no key. */
const model: AnswerSource = {
  name: 'The model',
  async ask(turns, signal) {
    const response = await fetch(`${server}/ask`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ turns }),
      signal,
    });
    if (!response.ok) throw new Error(`The server said ${response.status}`);
    return response.json();
  },
};

export const sources: readonly AnswerSource[] = server ? [model] : [];
