import { sources as configured } from '../../ai.config.ts';
import { site } from '../../site.config.ts';
import type { Archive } from '../archive/archive.ts';
import type { AnswerSource } from './answer.ts';
import type { AssistantConfig } from './knowledge.ts';

/** The assistant as site.config.ts describes it. */
export const assistant: AssistantConfig = site.assistant;

/** The answer sources ai.config.ts names, in order. */
export const sources: readonly AnswerSource[] = configured;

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
