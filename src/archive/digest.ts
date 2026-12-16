/**
 * Finds what sets each text apart and which texts belong together, by the methods of 1990: word weights, and latent
 * semantic indexing. There is no model and no chance in it, so the same texts always give the same answer.
 */
import type { Link } from './archive.ts';

export interface Text {
  readonly title: string;
  readonly text: string;
}

const COMMON = new Set(
  'a about after all also an and any are as at be been before but by can could did do does each even every first for from get had has have he her here his how i if in into is it its just like made make makes many more most much my new no not now of on one only or other our out over own put she so some such than that the their them then there these they this those to too two under up us use used uses using very was way we were what when where which while who will with without you your yours'.split(
    ' ',
  ),
);
const TERMS = 5;
const NEAR = 0.5;
const PLACES = 1000;

const words = (text: string) =>
  (text.toLowerCase().match(/\p{Script=Han}{2}|[\p{Script=Latin}\p{N}]{3,}/gu) ?? []).filter(
    (word) => !COMMON.has(word) && !/^\d+$/.test(word),
  );

/** How much each word says about each text: often in it, and rarely in others. */
function weigh(texts: readonly Text[]): Map<string, number>[] {
  const counts = texts.map(({ title, text }) => {
    const count = new Map<string, number>();
    for (const word of words(`${title} ${text}`)) count.set(word, (count.get(word) ?? 0) + 1);
    return count;
  });
  const spread = new Map<string, number>();
  for (const count of counts)
    for (const word of count.keys()) spread.set(word, (spread.get(word) ?? 0) + 1);
  return counts.map(
    (count) =>
      new Map(
        [...count].map(([word, n]) => [
          word,
          (1 + Math.log(n)) * Math.log(1 + texts.length / (spread.get(word) ?? 1)),
        ]),
      ),
  );
}

/** For each text, the few words that set it apart. */
export const termsOf = (texts: readonly Text[]): string[][] =>
  weigh(texts).map((weights) =>
    [...weights]
      .sort(([a, x], [b, y]) => y - x || (a < b ? -1 : 1))
      .slice(0, TERMS)
      .map(([word]) => word),
  );

/** The axes and lengths of a symmetric table, longest first, by turning it until only its diagonal is left. */
function axes(table: readonly (readonly number[])[]): { value: number; vector: number[] }[] {
  const size = table.length;
  const a = table.map((row) => [...row]);
  const v = a.map((_, i) => a.map((__, j) => (i === j ? 1 : 0)));
  const at = (m: number[][], i: number, j: number) => m[i]?.[j] ?? 0;
  const set = (m: number[][], i: number, j: number, value: number) => {
    const row = m[i];
    if (row) row[j] = value;
  };
  for (let sweep = 0; sweep < 60; sweep++) {
    let off = 0;
    for (let p = 0; p < size; p++) {
      for (let q = p + 1; q < size; q++) {
        const apq = at(a, p, q);
        off += apq * apq;
        if (Math.abs(apq) < 1e-12) continue;
        const theta = (at(a, q, q) - at(a, p, p)) / (2 * apq);
        const t = (theta < 0 ? -1 : 1) / (Math.abs(theta) + Math.sqrt(theta * theta + 1));
        const c = 1 / Math.sqrt(t * t + 1);
        const s = t * c;
        for (let k = 0; k < size; k++) {
          const [kp, kq] = [at(a, k, p), at(a, k, q)];
          set(a, k, p, c * kp - s * kq);
          set(a, k, q, s * kp + c * kq);
        }
        for (let k = 0; k < size; k++) {
          const [pk, qk] = [at(a, p, k), at(a, q, k)];
          set(a, p, k, c * pk - s * qk);
          set(a, q, k, s * pk + c * qk);
          const [vp, vq] = [at(v, k, p), at(v, k, q)];
          set(v, k, p, c * vp - s * vq);
          set(v, k, q, s * vp + c * vq);
        }
      }
    }
    if (off < 1e-18) break;
  }
  return a
    .map((_, i) => ({ value: at(a, i, i), vector: v.map((row) => row[i] ?? 0) }))
    .sort((x, y) => y.value - x.value);
}

/** For each text, the one it belongs with most, when there is one near enough. */
export function linksBetween(texts: readonly Text[]): Link[] {
  if (texts.length < 3) return [];
  const weights = weigh(texts).map((row) => {
    const length = Math.hypot(...row.values()) || 1;
    return new Map([...row].map(([word, weight]) => [word, weight / length]));
  });
  const shared = weights.map((a) =>
    weights.map((b) =>
      [...a].reduce((sum, [word, weight]) => sum + weight * (b.get(word) ?? 0), 0),
    ),
  );
  const kept = axes(shared)
    .filter(({ value }) => value > 1e-9)
    .slice(0, Math.max(2, Math.ceil(texts.length / 2)));
  const places = texts.map((_, i) =>
    kept.map(({ value, vector }) => (vector[i] ?? 0) * Math.sqrt(value)),
  );
  const near = (a: readonly number[], b: readonly number[]) =>
    a.reduce((sum, x, i) => sum + x * (b[i] ?? 0), 0) / (Math.hypot(...a) * Math.hypot(...b) || 1);

  const links = new Map<string, Link>();
  texts.forEach(({ title }, i) => {
    let best: { j: number; strength: number } | undefined;
    for (let j = 0; j < texts.length; j++) {
      // Nearness in fewer dimensions means nothing without at least one word in common.
      if (j === i || (shared[i]?.[j] ?? 0) <= 0) continue;
      const strength = Math.round(near(places[i] ?? [], places[j] ?? []) * PLACES) / PLACES;
      if (strength >= NEAR && strength > (best?.strength ?? 0)) best = { j, strength };
    }
    const other = best && texts[best.j]?.title;
    if (!best || other === undefined) return;
    const between: [string, string] = i < best.j ? [title, other] : [other, title];
    links.set(between.join('\n'), { between, strength: Math.min(1, best.strength) });
  });
  return [...links.values()].sort(
    (a, b) => b.strength - a.strength || (a.between.join() < b.between.join() ? -1 : 1),
  );
}
