import { readReply, recent, type Turn } from '../../src/assistant/protocol.ts';
import { readDraft } from '../../src/prd/draft.ts';
import type { Verdict } from './limits.ts';
import { callModel, mostItCosts, type Call } from './model.ts';
import { DOLLAR } from './money.ts';
import { answerPrompt, draftPrompt, factsFrom, readIdea, type Secrets } from './prompts.ts';
import {
  ANSWER_TIMEOUT_MS,
  ANSWER_TOKENS,
  DRAFT_TIMEOUT_MS,
  DRAFT_TOKENS,
  MAX_BODY_BYTES,
} from './settings.ts';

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

/** What a path asks the model, and what it makes of the model's JSON. */
interface Job {
  readonly call: Call;
  readonly read: (value: unknown) => object | undefined;
}

const isTurn = (value: unknown): value is Turn => {
  const { role, text } = (value ?? {}) as Partial<Turn>;
  return (role === 'user' || role === 'assistant') && typeof text === 'string';
};

function answerJob(body: unknown, secrets: Secrets): Job | undefined {
  const given = (body as { turns?: unknown } | null)?.turns;
  if (!Array.isArray(given) || !given.every(isTurn)) return undefined;
  const turns = recent(given);
  const question = turns.at(-1);
  if (question?.role !== 'user' || !question.text.trim()) return undefined;
  const titles = new Set(factsFrom(secrets).map(({ title }) => title));
  return {
    call: {
      messages: [
        { role: 'system', content: answerPrompt(secrets) },
        ...turns.map(({ role, text }) => ({ role, content: text })),
      ],
      maxTokens: ANSWER_TOKENS,
      timeout: ANSWER_TIMEOUT_MS,
    },
    read(value) {
      const reply = readReply(value);
      // Only titles that exist count as a source.
      return reply && { ...reply, sources: reply.sources.filter((title) => titles.has(title)) };
    },
  };
}

function draftJob(body: unknown): Job | undefined {
  const idea = readIdea(body);
  return (
    idea && {
      call: {
        messages: [
          { role: 'system', content: draftPrompt },
          { role: 'user', content: JSON.stringify(idea) },
        ],
        maxTokens: DRAFT_TOKENS,
        timeout: DRAFT_TIMEOUT_MS,
      },
      read: readDraft,
    }
  );
}

const JOBS: Readonly<Record<string, (body: unknown, secrets: Secrets) => Job | undefined>> = {
  '/ask': answerJob,
  '/prd': draftJob,
};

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
    const prepare = JOBS[new URL(request.url).pathname];
    if (!prepare) return refuse(404, 'path');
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

    let job: Job | undefined;
    try {
      job = prepare(await readBody(request), env);
    } catch {
      console.error('The FACTS secrets are not a JSON list of { title, text }');
      return refuse(503, 'setup');
    }
    if (!job) return refuse(400, 'body');

    const limits = env.LIMITS.getByName('all');
    const day = new Date().toISOString().slice(0, 10);
    const address = request.headers.get('cf-connecting-ip') ?? 'unknown';
    const visitor = await visitorName(address, day, env.API_KEY);
    const reserved = mostItCosts(job.call);
    const verdict = await limits.reserve(visitor, day, reserved, Number(env.DAILY_USD) * DOLLAR);
    if (verdict !== 'ok') return refuse(verdict === 'rate' ? 429 : 503, verdict);

    const { value, used, failure } = await callModel(job.call, env.API_KEY);
    // With no word on the cost, such as after a timeout, all of what was set aside counts as spent.
    if (used !== undefined) await limits.settle(day, reserved, used);
    const reply = failure ? undefined : job.read(value);
    if (!reply) {
      // The kind of failure only: never a question, an answer or an address.
      console.error(`model: ${failure ?? 'shape'}`);
      return refuse(502, 'model');
    }
    return Response.json(reply, { headers });
  },
};
