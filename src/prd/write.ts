import { draftFrom, readDraft, type Draft, type Idea } from './draft.ts';

const TIMEOUT_MS = 40_000;

export interface Written {
  readonly draft: Draft;
  readonly by: 'model' | 'rules';
  /** True when a model was asked and did not answer. */
  readonly fellBack: boolean;
}

/** A draft from the proxy when there is one and it answers well, or else by rule. */
export async function writeDraft(
  idea: Idea,
  proxy: string,
  signal: AbortSignal,
  ask: typeof fetch = fetch,
): Promise<Written> {
  if (proxy) {
    try {
      const response = await ask(new URL('prd', `${proxy.replace(/\/$/, '')}/`), {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(idea),
        signal: AbortSignal.any([signal, AbortSignal.timeout(TIMEOUT_MS)]),
      });
      const draft = response.ok ? readDraft(await response.json()) : undefined;
      if (draft) return { draft, by: 'model', fellBack: false };
    } catch {
      // The rules below need no network.
    }
  }
  return { draft: draftFrom(idea), by: 'rules', fellBack: proxy !== '' };
}
