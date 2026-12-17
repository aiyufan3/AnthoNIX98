import { findFact } from './facts.ts';
import type { AssistantConfig } from './knowledge.ts';
import { recallQuestion } from './recall.ts';
import { readReply, recent, type Reply, type Turn } from './turns.ts';

export const TIMEOUT_MS = 20_000;

/**
 * Somewhere else an answer can come from, such as a language model behind a server of your own. It is given the
 * conversation, which ends with the question, and gives back a reply, or nothing when it has none to give. It runs in
 * the visitor's browser, so it must never hold a key: whatever it knows, every visitor can read.
 */
export interface AnswerSource {
  /** What it is called in the line under an answer, such as "The model". */
  readonly name: string;
  ask(turns: readonly Turn[], signal: AbortSignal): Promise<Reply | undefined>;
}

export interface Answer extends Reply {
  /** Where the answer came from: the conversation, the facts on this page, nowhere, or an answer source. */
  readonly from: 'conversation' | 'facts' | 'nothing' | 'source';
  /** The name of the answer source that gave it. */
  readonly source?: string;
  /** Answer sources that were asked and failed: offline, too slow, refused or broken. */
  readonly missed?: readonly string[];
}

/** An answer without any network: from the conversation or the facts, or a plain "not in my files". */
export function answerLocally(
  question: string,
  before: readonly Turn[],
  config: AssistantConfig,
): Answer {
  const recalled = recallQuestion(question, before);
  if (recalled) return { text: recalled, sources: [], from: 'conversation' };
  const { fact, small } = findFact(question, config);
  if (fact) return { text: fact.text, sources: [fact.title], from: 'facts' };
  if (small) return { text: config.greeting, sources: [], from: 'conversation' };
  return { text: config.unknown, sources: [], from: 'nothing' };
}

/** Waits for a source no longer than `signal` allows, even one that never looks at it. */
const within = <T>(asked: Promise<T>, signal: AbortSignal) =>
  new Promise<T>((resolve, reject) => {
    const stop = () => reject(signal.reason);
    if (signal.aborted) return stop();
    signal.addEventListener('abort', stop, { once: true });
    asked.then(resolve, reject).finally(() => signal.removeEventListener('abort', stop));
  });

/**
 * Asks each answer source in turn, and answers from the conversation and the facts when there is none, when none
 * answers, or when the question is about something only this page knows.
 */
export async function answer(
  question: string,
  before: readonly Turn[],
  config: AssistantConfig,
  signal: AbortSignal,
  sources: readonly AnswerSource[] = [],
  timeout = TIMEOUT_MS,
): Promise<Answer> {
  const local = answerLocally(question, before, config);
  const known = config.facts.some(({ title, found }) => found && title === local.sources[0]);
  if (!sources.length || known || recallQuestion(question, before)) return local;
  const turns = recent([...before, { role: 'user', text: question }]);
  // An answer may rest only on facts that are really in the files: a source cannot add one.
  const titles = new Set(config.facts.map(({ title }) => title));
  const missed: string[] = [];
  for (const source of sources) {
    if (signal.aborted) break;
    try {
      const deadline = AbortSignal.any([signal, AbortSignal.timeout(timeout)]);
      const given = await within(Promise.resolve(source.ask(turns, deadline)), deadline);
      // Nothing to say is not a failure; something that is not a reply is.
      if (given === undefined) continue;
      const reply = readReply(given);
      if (reply) {
        const backed = reply.sources.filter((title) => titles.has(title));
        const told: Answer = { ...reply, sources: backed, from: 'source', source: source.name };
        return missed.length ? { ...told, missed } : told;
      }
    } catch {
      // Offline, refused, too slow or broken: all the same to the visitor.
    }
    missed.push(source.name);
  }
  return missed.length ? { ...local, missed } : local;
}
