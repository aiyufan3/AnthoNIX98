import type { ProxyConfig } from './src/settings.ts';

/**
 * Which model the assistant asks, and how much. A visitor cannot change any of it. Any provider with a chat completions
 * interface like OpenAI's works. The key and your own prompt are secrets, never written here: see docs/proxy.md.
 *
 * The daily limit and the sites that may ask are in wrangler.jsonc.
 */
export const config: ProxyConfig = {
  provider: {
    url: 'https://api.deepseek.com/chat/completions',
    model: 'deepseek-flash',
    // US dollars for a million tokens, at the dearest rate the provider charges, so the daily limit errs on the safe
    // side. Check them when you change the model: https://api-docs.deepseek.com/quick_start/pricing
    dollarsIn: 0.3,
    dollarsOut: 1.2,
    // Anything else this provider wants in the request.
    extra: { thinking: { type: 'disabled' } },
  },
  /** The longest answer, in tokens. */
  answerLength: 500,
  temperature: 0.4,
  /** For each visitor. */
  requestsPerMinute: 6,
};
