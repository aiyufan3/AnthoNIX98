import type { AssistantConfig, Fact } from './knowledge.ts';

/** Words that say nothing about what a question is about. */
const COMMON = new Set(
  'a about also an and any are as at be been but by can could did do does else ever for from get give go got had has have he hello her hers hey hi him his how i if in is it its just know let like may me mean more much my now of on one or our please really say see she should show so some tell thank thanks than that the their them then there these they thing this those to too us use want was we were what when where which who whom whose why will with would yes you your'.split(
    ' ',
  ),
);
const COMMON_CJK =
  /什么|怎么|为什么|哪里|哪些|多少|告诉|关于|请问|可以|介绍|一下|有没有|是不是|我|你|您|他|她|它|的|了|是|吗|呢|吧|谁|有|在|和|与|做|过|会|能|想|说|叫/gu;
const CJK = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/gu;

/** How much of a question a fact must cover to count as an answer to it. */
const ENOUGH = 0.5;
const TITLE = 2;
const KEYWORD = 1;

/** One form for "map" and "maps", "story" and "stories", "build" and "building". */
function stem(word: string): string {
  if (word.length < 4) return word.length === 3 ? word.replace(/s$/, '') : word;
  const base = word.replace(/(?:ing|ed|s)$/, '');
  return (base.length < 3 ? word : base)
    .replace(/([b-df-hj-np-tv-z])\1$/, '$1')
    .replace(/(?:ie|y)$/, 'i')
    .replace(/(?<=..)e$/, '');
}

const spoken = (text: string) =>
  text
    .toLowerCase()
    .replace(/['’](?:s|t|re|ll|ve|d|m)\b/g, '')
    .replace(CJK, ' ')
    .match(/[\p{L}\p{N}]+/gu) ?? [];

const stems = (text: string) => spoken(text).map(stem);

/** Whether two words differ by one slip: a letter missing, extra, wrong, or swapped with the next. */
function oneSlip(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1 || Math.min(a.length, b.length) < 5) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  const rest = (word: string, from: number) => word.slice(from);
  return (
    rest(a, i + 1) === rest(b, i + 1) ||
    rest(a, i + 1) === rest(b, i) ||
    rest(a, i) === rest(b, i + 1) ||
    (a[i] === b[i + 1] && a[i + 1] === b[i] && rest(a, i + 2) === rest(b, i + 2))
  );
}

export interface Found {
  /** The fact that answers it, if one does. */
  readonly fact?: Fact;
  /** True for "hello" or "what can you do?": words, but no subject. */
  readonly small?: boolean;
}

/**
 * The fact a question is about. Every word that could carry the subject counts, also the ones no fact knows, and a
 * fact must cover at least half of them, or more than half when it is not named: "Who won the 1998 World Cup?" is not a question about 1998. The person's own
 * name counts only when nothing else is asked, so "how old is Sam?" is about age, not about Sam in general.
 */
export function findFact(
  question: string,
  { facts, names }: Pick<AssistantConfig, 'facts' | 'names'>,
): Found {
  const heard = spoken(question);
  const called = new Set(names.flatMap(stems));
  const asked = [...new Set(heard.filter((word) => !COMMON.has(word)).map(stem))];
  const about = asked.filter((word) => !called.has(word));

  let rest = question.replace(COMMON_CJK, '');
  for (const name of names) rest = rest.replaceAll(name, '');
  const signs = rest.match(CJK)?.length ?? 0;
  const named = asked.length > about.length || names.some((name) => question.includes(name));

  if (!about.length && !signs) {
    if (named) return { fact: facts[0] };
    return { small: heard.length > 0 || CJK.test(question) };
  }

  let best: { fact: Fact; score: number } | undefined;
  for (const fact of facts) {
    const title = stems(fact.title).filter((word) => !called.has(word));
    const keywords = fact.keywords.flatMap(stems);
    const known = (words: string[], word: string) =>
      words.some((other) => other === word || oneSlip(other, word));
    let covered = 0;
    let byTitle = false;
    let missed = 0;
    for (const word of about) {
      if (known(title, word)) {
        covered += TITLE;
        byTitle = true;
      } else if (known(keywords, word)) covered += KEYWORD;
      else missed += 1;
    }
    const found = [fact.title, ...fact.keywords].filter((k) => k.match(CJK) && rest.includes(k));
    const matched = new Set(found.join('').match(CJK)).size;
    covered += matched;
    missed += Math.max(0, signs - matched) / 2;
    const share = covered / (covered + missed || 1);
    const inText = stems(fact.text).filter((word) => about.includes(word)).length;
    const score = covered + share + Math.min(inText, 5) / 100;
    // Half is enough when the fact is named. A keyword is a common word, so it has to outweigh the rest.
    // A repository can be called anything, "core" for one, so nothing else may be asked along with its name.
    const enough = fact.found
      ? byTitle && !missed
      : byTitle || matched
        ? share >= ENOUGH
        : share > ENOUGH;
    if (covered && enough && score > (best?.score ?? 0)) best = { fact, score };
  }
  return best ? { fact: best.fact } : {};
}
