import { expect, test } from 'vitest';
import {
  shown,
  startDeck,
  step,
  type Deck,
  type DeckNews,
  type Input,
  type Output,
} from '../../src/music/deck.ts';
import { position } from '../../src/music/time.ts';

/** Feeds inputs in turn, each at its own time, and keeps what came out. */
function feed(deck: Deck, ...inputs: (readonly [Input, number])[]) {
  const out: Output[] = [];
  for (const [input, now] of inputs) {
    const next = step(deck, input, now);
    deck = next.deck;
    out.push(...next.out);
  }
  return { deck, out };
}
const news = (said: DeckNews): Input => ({ kind: 'news', news: said });
const press = (
  kind: 'play' | 'pause' | 'stop' | 'next' | 'previous' | 'settle' | 'mute' | 'repeat' | 'tick',
): Input => ({ kind });
const sent = (out: readonly Output[]) =>
  out.flatMap((o) => (o.kind === 'send' ? [[o.func, ...o.args].join(' ')] : []));
const loads = (out: readonly Output[]) => out.flatMap((o) => (o.kind === 'load' ? [o.index] : []));

/** Four songs, the first one playing at 0:00 of 3:20, reported at 100 ms. */
const playing = () =>
  feed(
    startDeck(4),
    [press('play'), 0],
    [
      news({ ready: true, video: 0, state: 1, time: 0, length: 200, volume: 80, muted: false }),
      100,
    ],
  ).deck;

test('before anything plays, Next and Previous move only the song shown', () => {
  let { deck, out } = feed(startDeck(4), [press('next'), 0], [press('next'), 10]);
  expect(out).toEqual([]);
  expect([deck.loaded, deck.cue, shown(deck)]).toEqual([false, 2, 2]);
  ({ deck, out } = feed(startDeck(4), [press('previous'), 0]));
  expect([out, shown(deck)]).toEqual([[], 3]);
  expect(feed(startDeck(1), [press('next'), 0], [press('previous'), 0]).out).toEqual([]);
  expect(feed(startDeck(0), [press('play'), 0]).out).toEqual([]);
});

test('quick presses of Next add up, and one load follows when they settle', () => {
  const { deck, out } = feed(
    playing(),
    [press('next'), 1000],
    [press('next'), 1100],
    [press('next'), 1200],
  );
  expect(out).toEqual([{ kind: 'settle' }, { kind: 'settle' }, { kind: 'settle' }]);
  expect([deck.pending?.target, shown(deck)]).toEqual([3, 3]);
  const settled = feed(deck, [press('settle'), 1500]);
  expect(loads(settled.out)).toEqual([3]);
  expect([settled.deck.start, settled.deck.pending, settled.deck.playing]).toEqual([
    3,
    undefined,
    -1,
  ]);
  // Play while a choice is waiting loads it at once.
  const now = feed(playing(), [press('previous'), 1000], [press('play'), 1100]);
  expect(loads(now.out)).toEqual([3]);
});

test('Previous goes back to the start of the song after 3 seconds, and to the song before within them', () => {
  const late = feed(playing(), [news({ time: 10 }), 1000], [press('previous'), 1100]);
  expect(sent(late.out)).toEqual(['seekTo 0 true']);
  expect(late.deck.pending).toBeUndefined();
  const paused = feed(playing(), [news({ time: 10, state: 2 }), 1000], [press('previous'), 1100]);
  expect(sent(paused.out)).toEqual(['seekTo 0 true']);
  const early = feed(playing(), [news({ time: 2 }), 1000], [press('previous'), 1100]);
  expect(sent(early.out)).toEqual([]);
  expect(early.deck.pending).toEqual({ target: 3 });
});

test('Stop takes the player away and keeps the song it was on', () => {
  const { deck, out } = feed(
    playing(),
    [{ kind: 'choose', index: 2 }, 1000],
    [news({ video: 2, state: 1, time: 5 }), 1100],
    [press('stop'), 1200],
  );
  expect(out.at(-1)).toEqual({ kind: 'remove' });
  expect([deck.loaded, deck.cue, deck.playing, deck.time, deck.said]).toEqual([
    false,
    2,
    -1,
    undefined,
    { kind: 'stopped' },
  ]);
  expect(loads(feed(deck, [press('play'), 1300]).out)).toEqual([2]);
  expect(feed(deck, [press('stop'), 1300]).out).toEqual([]);
  // Without a player there is no volume and no sound to show.
  expect([deck.volume, deck.muted]).toEqual([undefined, undefined]);
});

test('a new player, or none, keeps nothing the old one said about its volume and sound', () => {
  const muted = feed(playing(), [news({ muted: true }), 1000]).deck;
  const next = feed(muted, [press('next'), 1100], [press('settle'), 1400]).deck;
  expect([next.loaded, next.volume, next.muted]).toEqual([true, undefined, undefined]);
  // Mute is unavailable until the new player has said whether the sound is on.
  const pressed = feed(next, [press('mute'), 1500]);
  expect([pressed.out, pressed.deck.wantMuted]).toEqual([[], undefined]);
  // The tape that ends takes the player away too.
  const ended = feed(muted, [news({ video: 3, state: 1 }), 1100], [news({ state: 0 }), 1200]).deck;
  expect([ended.loaded, ended.volume, ended.muted]).toEqual([false, undefined, undefined]);
});

test('the end of the round starts it again with Repeat, and stops without it', () => {
  // The round starts at the second song, so it ends with the first.
  const round = feed(
    startDeck(4),
    [{ kind: 'choose', index: 1 }, 0],
    [news({ video: 1, state: 1 }), 100],
    [news({ video: 2, state: 0 }), 200],
  );
  expect(round.out.filter((o) => o.kind !== 'load')).toEqual([]);
  const last = feed(round.deck, [news({ video: 0, state: 1 }), 300], [news({ state: 0 }), 400]);
  expect(last.out).toEqual([{ kind: 'remove' }]);
  expect([last.deck.loaded, last.deck.cue, last.deck.playing, last.deck.said]).toEqual([
    false,
    1,
    -1,
    { kind: 'ended' },
  ]);
  const again = feed(
    round.deck,
    [press('repeat'), 250],
    [news({ video: 0, state: 1 }), 300],
    [news({ state: 0 }), 400],
  );
  expect(loads(again.out)).toEqual([1]);
});

test('a song that cannot play is marked, and the list waits for one that does', () => {
  let { deck } = feed(playing(), [news({ error: 150 }), 1000]);
  expect([deck.playing, deck.state, [...deck.refused]]).toEqual([0, -1, [0]]);
  expect(deck.said).toEqual({ kind: 'refused', index: 0, code: 150 });
  ({ deck } = feed(deck, [news({ video: 1, state: -1 }), 1100]));
  expect(deck.playing).toBe(0);
  ({ deck } = feed(deck, [news({ video: 1, state: 1 }), 1200]));
  expect([deck.playing, deck.said]).toEqual([1, { kind: 'playing', index: 1 }]);
  // A song that plays after all is no longer marked.
  ({ deck } = feed(
    deck,
    [{ kind: 'choose', index: 0 }, 1300],
    [news({ video: 0, state: 1 }), 1400],
  ));
  expect([deck.playing, [...deck.refused]]).toEqual([0, []]);
});

test('a player that answers but does not start, or never answers, is said so once', () => {
  let { deck } = feed(
    startDeck(4),
    [press('play'), 0],
    [news({ ready: true, video: 0, state: 5 }), 100],
  );
  ({ deck } = feed(deck, [press('tick'), 3900]));
  expect(deck.said).toEqual({ kind: 'loading', index: 0 });
  ({ deck } = feed(deck, [press('tick'), 4000]));
  expect(deck.said).toEqual({ kind: 'not-started' });
  const again = feed(deck, [press('play'), 4100]);
  expect(sent(again.out)).toEqual(['playVideo']);
  expect(again.deck.startBy).toBe(8100);

  let silent = feed(startDeck(4), [press('play'), 0], [press('tick'), 4000]).deck;
  expect(silent.said).toEqual({ kind: 'loading', index: 0 });
  expect(feed(silent, [press('play'), 4100]).out).toEqual([]);
  silent = feed(silent, [press('tick'), 8000]).deck;
  expect(silent.said).toEqual({ kind: 'no-answer' });
  expect(silent.answerBy).toBeUndefined();
});

test('the loudness the visitor chose is sent again to every new player', () => {
  let { deck, out } = feed(playing(), [{ kind: 'volume', value: 40 }, 1000], [press('mute'), 1100]);
  expect(sent(out)).toEqual(['setVolume 40', 'mute']);
  // Mute follows what the player reports, never the press.
  expect(deck.muted).toBe(false);
  ({ deck, out } = feed(deck, [press('next'), 1200], [press('settle'), 1500]));
  expect(loads(out)).toEqual([1]);
  // Nothing is sent before the new player has said a word.
  expect(sent(feed(deck, [{ kind: 'volume', value: 30 }, 1550]).out)).toEqual([]);
  out = feed(deck, [
    news({ ready: true, video: 1, state: 1, volume: 100, muted: false }),
    1600,
  ]).out;
  expect(sent(out)).toEqual(['setVolume 40', 'mute']);
  // The new player has not said yet whether its sound is on.
  expect(deck.muted).toBeUndefined();
});

test('a player that starts without sound says so until the sound is on', () => {
  let { deck } = feed(
    startDeck(2),
    [press('play'), 0],
    [news({ ready: true, video: 0, state: 1, muted: true }), 100],
  );
  expect(deck.said).toEqual({ kind: 'sound-off' });
  ({ deck } = feed(deck, [news({ state: 1, time: 1 }), 200]));
  expect(deck.said).toEqual({ kind: 'sound-off' });
  const on = feed(deck, [press('mute'), 300], [news({ muted: false }), 400]);
  expect(sent(on.out)).toEqual(['unMute']);
  expect(on.deck.said).toEqual({ kind: 'playing', index: 0 });
  // Raising the volume while muted turns the sound on too.
  expect(sent(feed(deck, [{ kind: 'volume', value: 50 }, 300]).out)).toEqual([
    'setVolume 50',
    'unMute',
  ]);
});

test('Play, Pause and the rows ask only for what changes something', () => {
  const deck = playing();
  expect(feed(deck, [press('play'), 1000]).out).toEqual([]);
  expect(feed(deck, [{ kind: 'choose', index: 0 }, 1000]).out).toEqual([]);
  expect(sent(feed(deck, [press('pause'), 1000]).out)).toEqual(['pauseVideo']);
  const paused = feed(deck, [news({ state: 2 }), 1000]).deck;
  expect(paused.said).toEqual({ kind: 'paused' });
  expect(sent(feed(paused, [{ kind: 'choose', index: 0 }, 1100]).out)).toEqual(['playVideo']);
  expect(sent(feed(paused, [press('play'), 1100]).out)).toEqual(['playVideo']);
  expect(loads(feed(paused, [{ kind: 'choose', index: 2 }, 1100]).out)).toEqual([2]);
  expect(feed(startDeck(3), [press('pause'), 0]).out).toEqual([]);
});

test('the time counts on for at most 1.5 seconds past a report, and never past the end', () => {
  const deck = feed(playing(), [news({ time: 10 }), 1000]).deck;
  expect(position(deck, 1000)).toBe(10);
  expect(position(deck, 2000)).toBe(11);
  expect(position(deck, 9000)).toBe(11.5);
  const paused = feed(deck, [news({ state: 2 }), 1000]).deck;
  expect(position(paused, 9000)).toBe(10);
  const end = feed(playing(), [news({ time: 199.5 }), 1000]).deck;
  expect(position(end, 3000)).toBe(200);
  expect(position(startDeck(2), 0)).toBeUndefined();
});

test('after a pause the time counts on from when the player says it plays again', () => {
  const paused = feed(playing(), [news({ time: 30, state: 2 }), 1000]).deck;
  const again = feed(paused, [news({ state: 1 }), 61_000]).deck;
  expect(position(again, 61_000)).toBe(30);
  expect(position(again, 62_000)).toBe(31);
});

test('while another song waits to be loaded, no time is known and Previous moves the choice', () => {
  const at10 = feed(playing(), [news({ time: 10 }), 1000]).deck;
  const waiting = feed(at10, [press('next'), 1100]).deck;
  expect([shown(waiting), position(waiting, 1100)]).toEqual([1, undefined]);
  const back = feed(waiting, [press('previous'), 1200]);
  expect([sent(back.out), back.deck.pending]).toEqual([[], { target: 0 }]);
  // Back on the song in the player, its time is known again.
  expect(position(back.deck, 1200)).toBe(10.2);
  expect(feed(waiting, [{ kind: 'seek', to: 50 }, 1200]).out).toEqual([]);
});

test('a seek shows where it goes until the player gets there, or for 2 seconds', () => {
  const asked = feed(playing(), [{ kind: 'seek', to: 113 }, 1000]);
  let { deck } = asked;
  expect(sent(asked.out)).toEqual(['seekTo 113 true']);
  expect(deck.seek).toEqual({ to: 113, at: 1000 });
  expect(feed(deck, [news({ time: 112 }), 1200]).deck.seek).toBeUndefined();
  expect(feed(deck, [news({ time: 10 }), 1200]).deck.seek).toEqual({ to: 113, at: 1000 });
  ({ deck } = feed(deck, [press('tick'), 3000]));
  expect(deck.seek).toBeUndefined();
  // Without a known length there is nowhere to go.
  expect(feed(startDeck(2), [press('play'), 0], [{ kind: 'seek', to: 5 }, 10]).out).toEqual([
    { kind: 'load', index: 0 },
  ]);
});

test('a song that is not on the tape marks nothing', () => {
  const { deck } = feed(playing(), [
    news({ foreign: true, state: 1, time: 30, length: 100 }),
    1000,
  ]);
  expect([deck.playing, deck.inPlayer, deck.foreign, deck.time]).toEqual([-1, -1, true, undefined]);
  expect(deck.said).toEqual({ kind: 'foreign' });
  const fresh = feed(
    startDeck(2),
    [press('play'), 0],
    [news({ foreign: true, state: 1 }), 100],
  ).deck;
  expect([fresh.playing, shown(fresh), position(fresh, 200)]).toEqual([-1, 0, undefined]);
});
