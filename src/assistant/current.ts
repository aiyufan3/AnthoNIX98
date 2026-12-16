import { site } from '../../site.config.ts';
import type { Archive } from '../archive/archive.ts';
import type { AssistantConfig } from './config.ts';

/** The assistant as configured. A build can name another proxy with VITE_ASSISTANT_PROXY. */
export const assistant: AssistantConfig = {
  ...site.assistant,
  proxy: import.meta.env.VITE_ASSISTANT_PROXY || site.assistant.proxy,
};

const sentence = (text: string) => (/[.!?。！？]$/.test(text) ? text : `${text}.`);

/** The assistant with a fact for each repository in the archive that it has no fact about yet. */
export function withArchive({ repositories }: Archive): AssistantConfig {
  const own = new Set(assistant.facts.map(({ title }) => title.toLowerCase()));
  const found = repositories
    .filter(({ name }) => !own.has(name.toLowerCase()))
    .map(({ name, description, language, changed }) => ({
      title: name,
      keywords: [],
      found: true,
      text: [
        sentence(description || 'A public repository with no description'),
        language && `Mostly ${language}.`,
        `Last changed on ${changed}.`,
      ]
        .filter(Boolean)
        .join(' '),
      window: 'archive',
    }));
  return { ...assistant, facts: [...assistant.facts, ...found] };
}
