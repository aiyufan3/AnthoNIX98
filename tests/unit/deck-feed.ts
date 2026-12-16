import {
  startDeck,
  step,
  type Deck,
  type DeckNews,
  type Input,
  type Output,
} from '../../src/music/deck.ts';

/** Feeds inputs in turn, each at its own time, and keeps what came out. */
export function feed(deck: Deck, ...inputs: (readonly [Input, number])[]) {
  const out: Output[] = [];
  for (const [input, now] of inputs) {
    const next = step(deck, input, now);
    deck = next.deck;
    out.push(...next.out);
  }
  return { deck, out };
}
export const news = (said: DeckNews): Input => ({ kind: 'news', news: said });
export const press = (
  kind: 'play' | 'pause' | 'stop' | 'next' | 'previous' | 'settle' | 'mute' | 'repeat' | 'tick',
): Input => ({ kind });
export const sent = (out: readonly Output[]) =>
  out.flatMap((o) => (o.kind === 'send' ? [[o.func, ...o.args].join(' ')] : []));
export const loads = (out: readonly Output[]) =>
  out.flatMap((o) => (o.kind === 'load' ? [o.index] : []));

/** Four songs, the first one playing at 0:00 of 3:20, reported at 100 ms. */
export const playing = () =>
  feed(
    startDeck(4),
    [press('play'), 0],
    [
      news({ ready: true, video: 0, state: 1, time: 0, length: 200, volume: 80, muted: false }),
      100,
    ],
  ).deck;
