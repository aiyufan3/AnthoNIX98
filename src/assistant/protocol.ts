/** What the site sends the proxy and gets back. Both sides use this file, and the proxy checks it again. */
export interface Turn {
  readonly role: 'user' | 'assistant';
  readonly text: string;
}

export interface Reply {
  readonly text: string;
  /** Titles of the facts the answer rests on. Empty means it rests on none. */
  readonly sources: readonly string[];
}

export const MAX_QUESTION = 500;
export const MAX_ANSWER = 2000;
export const MAX_TURNS = 13;

/** The latest turns, cut to size, starting with a question. */
export function recent(turns: readonly Turn[]): Turn[] {
  const kept = turns.slice(-MAX_TURNS);
  const first = kept.findIndex(({ role }) => role === 'user');
  return kept.slice(Math.max(first, 0)).map(({ role, text }) => ({
    role,
    text: [...text].slice(0, role === 'user' ? MAX_QUESTION : MAX_ANSWER).join(''),
  }));
}

const isStrings = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((item) => typeof item === 'string');

export function readReply(body: unknown): Reply | undefined {
  const { text, sources } = (body ?? {}) as { text?: unknown; sources?: unknown };
  if (typeof text !== 'string' || !text.trim() || !isStrings(sources)) return undefined;
  return { text: [...text.trim()].slice(0, MAX_ANSWER).join(''), sources: sources.slice(0, 5) };
}
