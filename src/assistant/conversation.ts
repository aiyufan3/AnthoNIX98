import type { Answer } from './answer.ts';
import { MAX_QUESTION, type Turn } from './protocol.ts';

export interface Entry {
  readonly question: string;
  /** Missing while the answer is on its way. */
  readonly answer?: Answer;
}

/** One conversation. It takes a new question only when the last one is answered. */
export function createConversation(
  find: (question: string, before: readonly Turn[]) => Promise<Answer>,
  changed: () => void,
) {
  const entries: Entry[] = [];
  const busy = () => entries.length > 0 && !entries.at(-1)?.answer;

  return {
    entries: () => entries as readonly Entry[],
    busy,
    /** False when the question was empty or another is still being answered. */
    async ask(typed: string): Promise<boolean> {
      const question = [...typed.trim()].slice(0, MAX_QUESTION).join('');
      if (!question || busy()) return false;
      // An answer that was only "not in my files" is left out, so it never reads as something a model said.
      const before = entries.flatMap(({ question: text, answer }): Turn[] => [
        { role: 'user', text },
        ...(answer && answer.from !== 'nothing'
          ? [{ role: 'assistant' as const, text: answer.text }]
          : []),
      ]);
      const at = entries.push({ question }) - 1;
      changed();
      entries[at] = { question, answer: await find(question, before) };
      changed();
      return true;
    },
  };
}
