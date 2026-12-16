import { readReply, recent, type Reply, type Turn } from '../../src/assistant/protocol.ts';
import type { Verdict } from './limits.ts';
import { callModel, mostItCosts, type Message } from './model.ts';
import { DOLLAR } from './money.ts';
import { answerPrompt, factsFrom, type Secrets } from './prompts.ts';
import { MAX_BODY_BYTES } from './settings.ts';
import { visitorName } from './visitor.ts';

export { Limits } from './limits.ts';

interface Env extends Secrets {
  readonly API_KEY?: string;
  readonly ALLOWED_ORIGINS?: string;
  readonly DAILY_USD?: string;
  readonly LIMITS: {
    getByName(name: string): {
      reserve(visitor: string, day: string, amount: number, limit: number): Promise<Verdict>;
      settle(day: string, reserved: number, used: number): Promise<void>;
    };
  };
}

const isTurn = (value: unknown): value is Turn => {
  const { role, text } = (value ?? {}) as Partial<Turn>;
  return (role === 'user' || role === 'assistant') && typeof text === 'string';
};

/** What to send the model for a question, or nothing when the body does not end in one. */
function messagesFor(body: unknown, secrets: Secrets): Message[] | undefined {
  const given = (body as { turns?: unknown } | null)?.turns;
  if (!Array.isArray(given) || !given.every(isTurn)) return undefined;
  const turns = recent(given);
  const question = turns.at(-1);
  if (question?.role !== 'user' || !question.text.trim()) return undefined;
  return [
    { role: 'system', content: answerPrompt(secrets) },
    ...turns.map(({ role, text }) => ({ role, content: text })),
  ];
}

/** The model's JSON as a reply. Only titles that exist count as a source. */
function replyFrom(value: unknown, secrets: Secrets): Reply | undefined {
  const reply = readReply(value);
  const titles = new Set(factsFrom(secrets).map(({ title }) => title));
  return reply && { ...reply, sources: reply.sources.filter((title) => titles.has(title)) };
}

/** The body as JSON, read no further than the limit whatever the headers claim. */
async function readBody(request: Request): Promise<unknown> {
  const reader = request.body?.getReader();
  const decoder = new TextDecoder();
  let text = '';
  for (let size = 0; reader;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > MAX_BODY_BYTES) {
      await reader.cancel();
      return undefined;
    }
    text += decoder.decode(value, { stream: true });
  }
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const origin = request.headers.get('origin') ?? '';
    const allowed = (env.ALLOWED_ORIGINS ?? '').split(',').map((entry) => entry.trim());
    const known = origin !== '' && allowed.includes(origin);
    const headers: Record<string, string> = {
      'cache-control': 'no-store',
      vary: 'origin',
      ...(known && { 'access-control-allow-origin': origin }),
    };
    const refuse = (status: number, error: string) => Response.json({ error }, { status, headers });

    // Another site's visitors, and scripts that do not even claim to be a page, stop here.
    if (!known) return refuse(403, 'origin');
    if (new URL(request.url).pathname !== '/ask') return refuse(404, 'path');
    if (request.method === 'OPTIONS') {
      return new Response(null, {
        status: 204,
        headers: {
          ...headers,
          'access-control-allow-methods': 'POST',
          'access-control-allow-headers': 'content-type',
          'access-control-max-age': '86400',
        },
      });
    }
    if (request.method !== 'POST') return refuse(405, 'method');
    if (!/^application\/json\b/i.test(request.headers.get('content-type') ?? ''))
      return refuse(415, 'type');
    if (!env.API_KEY) return refuse(503, 'setup');

    let messages: Message[] | undefined;
    try {
      messages = messagesFor(await readBody(request), env);
    } catch {
      console.error('The FACTS secrets are not a JSON list of { title, text }');
      return refuse(503, 'setup');
    }
    if (!messages) return refuse(400, 'body');

    const limits = env.LIMITS.getByName('all');
    const day = new Date().toISOString().slice(0, 10);
    const address = request.headers.get('cf-connecting-ip') ?? 'unknown';
    const visitor = await visitorName(address, day, env.API_KEY);
    const reserved = mostItCosts(messages);
    const verdict = await limits.reserve(visitor, day, reserved, Number(env.DAILY_USD) * DOLLAR);
    if (verdict !== 'ok') return refuse(verdict === 'rate' ? 429 : 503, verdict);

    const { value, used, failure } = await callModel(messages, env.API_KEY);
    // With no word on the cost, such as after a timeout, all of what was set aside counts as spent.
    if (used !== undefined) await limits.settle(day, reserved, used);
    const reply = failure ? undefined : replyFrom(value, env);
    if (!reply) {
      // The kind of failure only: never a question, an answer or an address.
      console.error(`model: ${failure ?? 'shape'}`);
      return refuse(502, 'model');
    }
    return Response.json(reply, { headers });
  },
};
