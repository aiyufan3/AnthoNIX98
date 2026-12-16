import { site } from '../../site.config.ts';
import type { AssistantConfig } from './config.ts';

/** The assistant as configured. A build can name another proxy with VITE_ASSISTANT_PROXY. */
export const assistant: AssistantConfig = {
  ...site.assistant,
  proxy: import.meta.env.VITE_ASSISTANT_PROXY || site.assistant.proxy,
};
