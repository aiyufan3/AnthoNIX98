import type { AnswerSource } from './src/public.ts';

/**
 * Where the assistant may look beyond the facts in site.config.ts, in this order. Empty, as here, means every answer
 * comes from those facts: no network, no server and nothing to pay. A source runs in the visitor's browser, so give it
 * the address of a server of your own and never a key. See "The AI layer" in README.md.
 */
export const sources: readonly AnswerSource[] = [];
