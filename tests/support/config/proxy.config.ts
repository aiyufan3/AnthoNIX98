import type { ProxyConfig } from '../../../proxy/src/settings.ts';

/** What the proxy tests run on, so they hold whatever provider and prices a copy has. */
export const config: ProxyConfig = {
  provider: {
    url: 'https://model.example/v1/chat/completions',
    model: 'example-model',
    dollarsIn: 0.3,
    dollarsOut: 1.2,
    // Only the first is a setting of its own. The others must not reach the provider.
    extra: { seed: 7, model: 'dearest-model', max_tokens: 99_999, messages: [], stream: true },
  },
  answerLength: 500,
  temperature: 0.4,
  requestsPerMinute: 6,
};
