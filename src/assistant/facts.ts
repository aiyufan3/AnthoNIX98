import type { Fact } from './config.ts';

const COMMON = new Set(
  'a an and are as at be been by can could did does for from give had has have he her him his how i in is it its let me my of on or our please she should so some tell that the their them there these they this to us was we were what when where which will with would you your'.split(
    ' ',
  ),
);

/** Enough to match "maps" with "map" and "building" with "build". */
const stem = (word: string) =>
  word.length > 4 ? word.replace(/(?:ing|ed|es|s)$/, '') : word.replace(/(?<=\w{2})s$/, '');

const words = (text: string) =>
  (text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).filter((word) => !COMMON.has(word)).map(stem);

/** Languages written without spaces are matched by the keyword appearing anywhere. */
const UNSPACED = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]/u;

const NAMED = 3;

/**
 * The facts a question is about, best first. A keyword or a word of the title counts most, and rarer ones count more.
 * Words of the text only help to rank: on their own they are not enough to call a fact an answer.
 */
export function findFacts(question: string, facts: readonly Fact[]): Fact[] {
  const asked = new Set(words(question));
  const names = facts.map((fact) => new Set(words([fact.title, ...fact.keywords].join(' '))));
  const rarity = (word: string) =>
    Math.log(1 + facts.length / names.filter((named) => named.has(word)).length);

  return facts
    .map((fact, i) => {
      const named = [...asked].filter((word) => names[i]?.has(word));
      const unspaced = fact.keywords.filter((k) => UNSPACED.test(k) && question.includes(k));
      const inText = words(fact.text).filter((word) => asked.has(word)).length;
      const strength = named.reduce((sum, word) => sum + rarity(word), 0) + unspaced.length;
      return { fact, strength, score: strength * NAMED + Math.min(inText, 3) };
    })
    .filter(({ strength }) => strength > 0)
    .sort((a, b) => b.score - a.score)
    .map(({ fact }) => fact);
}
