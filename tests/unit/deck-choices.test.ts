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

test('back on the song the player has, the wait ends and nothing loads, whatever it is doing', () => {
  // Next, then Previous back to the song that plays before the choice settles.
  const back = feed(
    playing(),
    [news({ time: 120, state: 1 }), 900],
    [press('next'), 1000],
    [press('previous'), 1050],
  );
  expect(back.deck.pending).toBeUndefined();
  expect(loads(feed(back.deck, [press('settle'), 1350]).out)).toEqual([]);
  expect(feed(back.deck, [press('play'), 1100]).out).toEqual([]);
  // A skip in the wait is not lost to a load of the same song.
  const skipped = feed(back.deck, [{ kind: 'skip', by: 10 }, 1100], [press('settle'), 1350]);
  expect(skipped.deck.seek?.to).toBeCloseTo(130.2);
  expect(loads(skipped.out)).toEqual([]);
  // Buffering, cued or not started yet: the player has the song all the same.
  for (const state of [3, 5, -1]) {
    const chosen = feed(
      playing(),
      [news({ state }), 900],
      [{ kind: 'select', index: 2 }, 1000],
      [{ kind: 'select', index: 0 }, 1050],
    );
    expect(chosen.deck.pending, `state ${state}`).toBeUndefined();
    expect(loads(feed(chosen.deck, [press('settle'), 1350]).out), `state ${state}`).toEqual([]);
  }
  // A song that failed, or that has ended, is loaded again.
  for (const said of [{ error: 150 }, { state: 0 }]) {
    const again = feed(
      playing(),
      [news(said), 900],
      [{ kind: 'select', index: 0 }, 1000],
      [press('settle'), 1300],
    );
    expect(loads(again.out), JSON.stringify(said)).toEqual([0]);
  }
});

test('a late report of an earlier volume answers only that one, never the volume sent last', () => {
  const volume = (value: number) => ({ kind: 'volume', value }) as const;
  // Down, up and down again before the player says anything back.
  let { deck } = feed(playing(), [volume(75), 200], [volume(80), 300], [volume(75), 400]);
  expect(deck.sentVolumes).toEqual([75, 80, 75]);
  // The first 75 is the answer to the first send, though it equals the last.
  deck = feed(deck, [news({ volume: 75 }), 600]).deck;
  expect([deck.volume, deck.sentVolumes]).toEqual([75, [80, 75]]);
  deck = feed(deck, [news({ volume: 80 }), 700], [news({ volume: 75 }), 800]).deck;
  expect([deck.volume, deck.sentVolumes]).toEqual([75, []]);
  // A volume nobody asked for answers nothing, and a player that says only the last one answers all.
  deck = feed(deck, [volume(60), 900], [volume(65), 950], [news({ volume: 40 }), 1000]).deck;
  expect(deck.sentVolumes).toEqual([60, 65]);
  expect(feed(deck, [news({ volume: 65 }), 1100]).deck.sentVolumes).toEqual([]);
  // A new player owes nothing until it answers; then it owes the volume sent to it again, even when its own first
  // word is that same volume.
  const fresh = feed(deck, [press('next'), 1200], [press('settle'), 1500]).deck;
  expect(fresh.sentVolumes).toBe(undefined);
  const heard = feed(fresh, [news({ ready: true, video: 1, volume: 65 }), 1600]);
  expect(sent(heard.out)).toContain('setVolume 65');
  expect(heard.deck.sentVolumes).toEqual([65]);
  expect(feed(heard.deck, [news({ volume: 65 }), 2000]).deck.sentVolumes).toEqual([]);
});
