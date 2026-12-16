export interface Provider {
  readonly url: string;
  readonly model: string;
  readonly dollarsIn: number;
  readonly dollarsOut: number;
  readonly extra: Readonly<Record<string, unknown>>;
}

export interface ProxyConfig {
  readonly provider: Provider;
  readonly answerLength: number;
  readonly temperature: number;
  readonly requestsPerMinute: number;
}

/** Shorter than the site waits, so the site always hears back. */
export const ANSWER_TIMEOUT_MS = 18_000;
export const MAX_BODY_BYTES = 64_000;
