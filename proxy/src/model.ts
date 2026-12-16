import { cost, mostTokens } from './money.ts';
import { config } from '../proxy.config.ts';
import { ANSWER_TIMEOUT_MS } from './settings.ts';

const { provider, answerLength, temperature } = config;

export interface Message {
  readonly role: 'system' | 'user' | 'assistant';
  readonly content: string;
}

/** The most a call can cost, before it is made. Some room is left for what the provider adds around messages. */
export const mostItCosts = (messages: readonly Message[]) =>
  cost(mostTokens(JSON.stringify(messages)) + 200, answerLength, provider);

export interface Outcome {
  /** The model's JSON, when it gave some. */
  readonly value?: unknown;
  /** What it cost, when the provider said. */
  readonly used?: number;
  readonly failure?: 'refused' | 'timeout' | 'network' | 'json';
}

interface Completion {
  readonly choices?: readonly { readonly message?: { readonly content?: unknown } }[];
  readonly usage?: { readonly prompt_tokens?: unknown; readonly completion_tokens?: unknown };
}

/** Anything but a plain count is no word on the cost at all. */
const isCount = (value: unknown): value is number =>
  Number.isSafeInteger(value) && Number(value) >= 0;

const parse = (text: unknown): unknown => {
  try {
    return typeof text === 'string' ? JSON.parse(text) : undefined;
  } catch {
    return undefined;
  }
};

export async function callModel(messages: readonly Message[], key: string): Promise<Outcome> {
  let response: Response;
  let completion: Completion | null;
  try {
    response = await fetch(provider.url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` },
      body: JSON.stringify({
        ...provider.extra,
        model: provider.model,
        messages,
        max_tokens: answerLength,
        temperature,
        response_format: { type: 'json_object' },
        stream: false,
      }),
      signal: AbortSignal.timeout(ANSWER_TIMEOUT_MS),
    });
    // Turned away, so not charged. A failure on their side may still be, so nothing is given back for it. The
    // reason stays here: it can name the account.
    if (!response.ok) return { failure: 'refused', used: response.status < 500 ? 0 : undefined };
    completion = (await response.json()) as Completion | null;
  } catch (error) {
    return { failure: (error as Error).name === 'TimeoutError' ? 'timeout' : 'network' };
  }
  const { prompt_tokens: tokensIn, completion_tokens: tokensOut } = completion?.usage ?? {};
  const used =
    isCount(tokensIn) && isCount(tokensOut) ? cost(tokensIn, tokensOut, provider) : undefined;
  const value = parse(completion?.choices?.[0]?.message?.content);
  return value === undefined ? { failure: 'json', used } : { value, used };
}
