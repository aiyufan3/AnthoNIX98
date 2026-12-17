import type { Deck } from './deck.ts';

const two = (value: number) => String(value).padStart(2, '0');

/** The song the deck shows: one that waits to be loaded, the one in the player, or the one cued. */
export const shown = (deck: Deck) =>
  deck.pending?.target ??
  (deck.inPlayer >= 0 ? deck.inPlayer : deck.loaded ? deck.start : deck.cue);

/** Minutes and seconds as the display shows them: "01:23", or "--:--" when not known. */
export const timeText = (seconds: number | undefined) =>
  seconds === undefined
    ? '--:--'
    : `${two(Math.floor(seconds / 60))}:${two(Math.floor(seconds % 60))}`;

const count = (value: number, unit: string) => `${value} ${unit}${value === 1 ? '' : 's'}`;

/** A time in words, for a screen reader: "1 minute 23 seconds". */
export function spokenTime(seconds: number): string {
  const whole = Math.floor(seconds);
  const minutes = Math.floor(whole / 60);
  const rest = whole % 60;
  if (!minutes) return count(rest, 'second');
  return rest ? `${count(minutes, 'minute')} ${count(rest, 'second')}` : count(minutes, 'minute');
}

/** The deck shows another song than the one in the player: it waits to be loaded. */
const waiting = (deck: Deck) => deck.pending !== undefined && deck.pending.target !== deck.inPlayer;

/** How long the song in the player is, once the player has said so, and while no other song is shown. */
export const lengthOf = (deck: Deck) =>
  deck.inPlayer >= 0 && !waiting(deck) ? deck.lengths.get(deck.inPlayer) : undefined;

/** Reports may be some time apart, so a playing song counts on, but never more than this past the last one. */
const COUNT_ON_MS = 1500;

/**
 * Where the song in the player is now, from its last report. Undefined when it has not said, and while another song
 * waits to be loaded: the deck shows that one, and the time of the old one is not its time.
 */
export function position(deck: Deck, now: number): number | undefined {
  const { time } = deck;
  if (!time || waiting(deck)) return undefined;
  const on = deck.state === 1 ? Math.min(Math.max(now - time.at, 0), COUNT_ON_MS) / 1000 : 0;
  const length = lengthOf(deck);
  return Math.max(0, Math.min(time.seconds + on, length ?? Infinity));
}

/**
 * What is left of the round from `at` in the song in the player: the rest of that song and every song after it until
 * the round ends. Undefined until the player has said how long each of them is.
 */
export function discLeft(deck: Deck, at: number): number | undefined {
  const length = lengthOf(deck);
  if (length === undefined) return undefined;
  const { start, count, inPlayer } = deck;
  let left = Math.max(0, length - at);
  for (let place = ((inPlayer - start + count) % count) + 1; place < count; place++) {
    const next = deck.lengths.get((start + place) % count);
    if (next === undefined) return undefined;
    left += next;
  }
  return left;
}

/** Every song on the tape together, once the player has said how long each one is. */
export function totalLength(deck: Deck): number | undefined {
  let total = 0;
  for (let index = 0; index < deck.count; index++) {
    const length = deck.lengths.get(index);
    if (length === undefined) return undefined;
    total += length;
  }
  return total;
}
