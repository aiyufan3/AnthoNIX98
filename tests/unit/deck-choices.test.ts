import { expect, test } from 'vitest';
import { shown, startDeck, type Deck } from '../../src/music/deck.ts';
import { discLeft, position, totalLength } from '../../src/music/time.ts';
import { feed, loads, news, playing, press, sent } from './deck-feed.ts';

test('a Track choice while stopped only cues the song, and nothing loads until Play', () => {
  const { deck, out } = feed(
    startDeck(4),
    [{ kind: 'select', index: 2 }, 0],
    [press('settle'), 300],
  );
  expect(out).toEqual([]);
  expect([deck.loaded, deck.cue, shown(deck), deck.said]).toEqual([false, 2, 2, { kind: 'ready' }]);
  expect(loads(feed(deck, [press('play'), 400]).out)).toEqual([2]);
});

test('quick Track choices while playing settle into one load', () => {
  const quick = feed(
    playing(),
    [{ kind: 'select', index: 1 }, 1000],
    [{ kind: 'select', index: 2 }, 1050],
    [{ kind: 'select', index: 3 }, 1100],
  );
  expect(quick.out).toEqual([{ kind: 'settle' }, { kind: 'settle' }, { kind: 'settle' }]);
  expect([shown(quick.deck), quick.deck.playing, position(quick.deck, 1100)]).toEqual([
    3,
    0,
    undefined,
  ]);
  const settled = feed(quick.deck, [press('settle'), 1400]);
  expect(loads(settled.out)).toEqual([3]);
  expect(settled.deck.pending).toBeUndefined();
});

test('Skip moves 10 seconds from the reported time, or on from a seek on its way, within the song', () => {
  const at83 = feed(playing(), [news({ time: 83, length: 291, state: 2 }), 1000]).deck;
  const twice = feed(at83, [{ kind: 'skip', by: 10 }, 1100], [{ kind: 'skip', by: 10 }, 1200]);
  expect(sent(twice.out)).toEqual(['seekTo 93 true', 'seekTo 103 true']);
  expect(sent(feed(at83, [{ kind: 'skip', by: -100 }, 1100]).out)).toEqual(['seekTo 0 true']);
  expect(sent(feed(at83, [{ kind: 'skip', by: 300 }, 1100]).out)).toEqual(['seekTo 291 true']);
  // A new name forgets the time, so there is nothing to skip from.
  const forgot = feed(at83, [news({ video: 1 }), 1100], [news({ video: 0 }), 1200]).deck;
  expect(feed(forgot, [{ kind: 'skip', by: 10 }, 1300]).out).toEqual([]);
  // Nor without a reported length.
  const noLength = feed(
    startDeck(2),
    [press('play'), 0],
    [news({ ready: true, video: 0, state: 2, time: 5 }), 100],
  ).deck;
  expect(feed(noLength, [{ kind: 'skip', by: 10 }, 200]).out).toEqual([]);
  expect(feed(startDeck(2), [{ kind: 'skip', by: 10 }, 0]).out).toEqual([]);
});

test('the readout steps through the three time modes, and one can be chosen', () => {
  let deck = startDeck(2);
  expect(deck.mode).toBe('elapsed');
  const modes: string[] = [];
  for (let i = 0; i < 3; i++) {
    const next = feed(deck, [{ kind: 'mode' }, 0]);
    expect(next.out).toEqual([]);
    deck = next.deck;
    modes.push(deck.mode);
  }
  expect(modes).toEqual(['remaining', 'disc', 'elapsed']);
  expect(feed(deck, [{ kind: 'mode', to: 'disc' }, 0]).deck.mode).toBe('disc');
  expect(feed(deck, [{ kind: 'mode', to: 'elapsed' }, 0]).deck.mode).toBe('elapsed');
});

test('Disc Time Remaining and Total Play are known only once every length they need is', () => {
  // The round begins at the second of four songs.
  const begun = feed(
    startDeck(4),
    [{ kind: 'select', index: 1 }, 0],
    [press('play'), 10],
    [news({ ready: true, video: 1, state: 2, time: 60, length: 200 }), 100],
  ).deck;
  expect([discLeft(begun, 60), totalLength(begun)]).toEqual([undefined, undefined]);
  // The player names the songs after it and says how long they are, and comes back.
  const told = (deck: Deck, ...songs: (readonly [number, number])[]) =>
    feed(deck, ...songs.map(([video, length]) => [news({ video, length }), 200] as const), [
      news({ video: 1, time: 60, state: 2 }),
      300,
    ]).deck;
  const most = told(begun, [2, 100], [3, 150]);
  expect([discLeft(most, 60), totalLength(most)]).toEqual([undefined, undefined]);
  const all = told(most, [0, 120]);
  expect(discLeft(all, 60)).toBe(140 + 100 + 150 + 120);
  expect(totalLength(all)).toBe(200 + 100 + 150 + 120);
  // The first song is the last of this round: only its own time is left.
  const last = feed(all, [news({ video: 0, time: 20, state: 2 }), 400]).deck;
  expect(discLeft(last, 20)).toBe(100);
  expect(totalLength(startDeck(0))).toBe(0);
});
