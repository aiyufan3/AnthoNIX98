/**
 * The AI layer: what the assistant knows and how it answers. The rest of the site uses it only through this file, and
 * it knows nothing of the page and opens no connection of its own. Answers come from the conversation and the facts
 * in site.config.ts, or from the answer sources that ai.config.ts names.
 */
export { answer, answerLocally, type Answer, type AnswerSource } from './answer.ts';
export { createConversation, type Entry } from './conversation.ts';
export type { AssistantConfig, Fact } from './knowledge.ts';
export { assistant, sources, withArchive } from './site.ts';
export { MAX_QUESTION, type Reply, type Turn } from './turns.ts';
