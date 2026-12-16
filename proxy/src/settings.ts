/**
 * The model and its limits, fixed here. Nothing a visitor sends can change them. Prices are in US dollars for a
 * million tokens, at the dearest rate the provider charges, so the daily limit errs on the safe side. Check them when
 * you change the model: https://api-docs.deepseek.com/quick_start/pricing
 */
export const MODEL = {
  url: 'https://api.deepseek.com/chat/completions',
  name: 'deepseek-flash',
  dollarsIn: 0.3,
  dollarsOut: 1.2,
  extra: { thinking: { type: 'disabled' } },
} as const;

export const ANSWER_TOKENS = 500;
export const DRAFT_TOKENS = 1200;
export const TEMPERATURE = 0.4;

/** Shorter than the site waits, so the site always hears back. */
export const ANSWER_TIMEOUT_MS = 18_000;
export const DRAFT_TIMEOUT_MS = 35_000;

export const REQUESTS_PER_MINUTE = 6;
export const MAX_BODY_BYTES = 64_000;
