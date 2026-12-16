import type { AssistantConfig } from './config.ts';
import { findFact } from './facts.ts';
import { readReply, recent, type Reply, type Turn } from './protocol.ts';
import { recallQuestion } from './recall.ts';

export const TIMEOUT_MS = 20_000;

export interface Answer extends Reply {
  /** Where the answer came from: the conversation, the facts on this page, nowhere, or a model. */
  readonly from: 'conversation' | 'facts' | 'nothing' | 'model';
  /** True when a model was asked and did not answer. */
  readonly fellBack?: boolean;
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

/** Asks the proxy when there is one, and answers locally when there is not or when it fails in any way. */
export async function answer(
  question: string,
  before: readonly Turn[],
  config: AssistantConfig,
  signal: AbortSignal,
  ask: typeof fetch = fetch,
  timeout = TIMEOUT_MS,
): Promise<Answer> {
  const local = answerLocally(question, before, config);
  const known = config.facts.some(({ title, found }) => found && title === local.sources[0]);
  if (!config.proxy || known || recallQuestion(question, before)) return local;
  try {
    const turns = recent([...before, { role: 'user', text: question }]);
    const response = await ask(new URL('ask', `${config.proxy.replace(/\/$/, '')}/`), {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ turns }),
      signal: AbortSignal.any([signal, AbortSignal.timeout(timeout)]),
    });
    const reply = response.ok ? readReply(await response.json()) : undefined;
    if (reply) return { ...reply, from: 'model' };
  } catch {
    // Offline, refused, too slow or not JSON: all the same to the visitor.
  }
  return { ...local, fellBack: true };
}
