import type { Turn } from './protocol.ts';

const ASKS_BACK = [
  /\bwhat\s+(?:did|do|was it)\s+i\s+(?:just\s+)?ask/,
  /\bwhat(?:'s|s| is| was)?\s+(?:my|the)\s+(?:last|previous|first)\s+question\b/,
  /\bwhat\s+question\s+(?:did\s+)?i\s+(?:just\s+)?ask/,
  /(?:刚才|刚刚|上一个|之前).{0,6}问/,
];

/** Answers "what did I just ask?" from the conversation itself. Undefined for any other question. */
export function recallQuestion(question: string, before: readonly Turn[]): string | undefined {
  const asked = question.toLowerCase().replace(/\s+/g, ' ');
  if (!ASKS_BACK.some((pattern) => pattern.test(asked))) return undefined;
  const questions = before.filter(({ role }) => role === 'user');
  const found = /\bfirst\b/.test(asked) ? questions[0] : questions.at(-1);
  return found ? `You asked: “${found.text}”` : 'This is your first question.';
}
