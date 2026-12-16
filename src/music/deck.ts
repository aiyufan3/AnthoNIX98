import type { PlayerNews } from './player.ts';
import { lengthOf, position } from './time.ts';
import type { Said } from './words.ts';

/**
 * The rules of the music window, with no page and no timers: what each press and each report from the player does.
 * Everything shown as fact comes from a report of the player, or from the window's own list and settings.
 */
export interface Deck {
  /** Songs on the tape. */
  readonly count: number;
  /** The song shown while there is no player. */
  readonly cue: number;
  /** A player exists. */
  readonly loaded: boolean;
  /** The song the player was built with: the round begins there. */
  readonly start: number;
  /** The song the player last named, or -1. */
  readonly inPlayer: number;
  /** The player named a song that is not on the tape. */
  readonly foreign: boolean;
  /** The song last reported playing, or -1. */
  readonly playing: number;
  /** The last reported state, -1 after a new song or an error, undefined without a player. */
  readonly state?: number;
  /** The player has said anything at all. */
  readonly heard: boolean;
  readonly time?: { readonly seconds: number; readonly at: number };
  /** Lengths the player reported, by song, kept while the window is open. */
  readonly lengths: ReadonlyMap<number, number>;
  readonly volume?: number;
  readonly muted?: boolean;
  /** The visitor's last choices, sent again to every new player. */
  readonly wantVolume?: number;
  readonly wantMuted?: boolean;
  /** Continuous Play: the round starts again when it ends. */
  readonly repeat: boolean;
  /** What the readout counts. */
  readonly mode: TimeMode;
  /** Songs the player refused in this window. */
  readonly refused: ReadonlySet<number>;
  /** A choice of Next, Previous or the Track list that waits for the presses to settle. */
  readonly pending?: { readonly target: number };
  /** A seek the player has not confirmed yet. */
  readonly seek?: { readonly to: number; readonly at: number };
  /** When to say that the song has not started, or that the player does not answer. */
  readonly startBy?: number;
  readonly answerBy?: number;
  readonly said: Said;
}

/** What the player said, with its song as a place on the tape. */
export type DeckNews = Omit<PlayerNews, 'video'> & { readonly video?: number };

/** The time played, the time left of the song, or the time left of the round. */
export type TimeMode = 'elapsed' | 'remaining' | 'disc';
const MODES: readonly TimeMode[] = ['elapsed', 'remaining', 'disc'];

/** A key, a setting, the end of the wait after a choice, or the clock. */
type Press = 'play' | 'pause' | 'stop' | 'next' | 'previous' | 'settle' | 'mute' | 'repeat';

export type Input =
  | { readonly kind: Press | 'tick' }
  /** The next time mode, or the one named. */
  | { readonly kind: 'mode'; readonly to?: TimeMode }
  /** A song chosen in the Track list. */
  | { readonly kind: 'select'; readonly index: number }
  /** Seconds to move from where the song is. */
  | { readonly kind: 'skip'; readonly by: number }
  | { readonly kind: 'volume'; readonly value: number }
  | { readonly kind: 'news'; readonly news: DeckNews };

export type Output =
  /** Takes away any player and builds one that starts at this song. */
  | { readonly kind: 'load'; readonly index: number }
  | { readonly kind: 'remove' }
  /** Starts the wait for quick presses to settle again. */
  | { readonly kind: 'settle' }
  | { readonly kind: 'send'; readonly func: string; readonly args: readonly Arg[] };

type Arg = number | boolean;

type Draft = { -readonly [K in keyof Deck]: Deck[K] };

const START_MS = 4000;
const ANSWER_MS = 8000;
const SEEK_MS = 2000;
/** A seek is confirmed by a report this close to where it went. */
const NEAR = 2;
/** What is known of a player that was just built or taken away: nothing, not even its volume or sound. */
const UNKNOWN = {
  inPlayer: -1,
  foreign: false,
  playing: -1,
  heard: false,
  time: undefined,
  volume: undefined,
  muted: undefined,
  pending: undefined,
  seek: undefined,
} as const;

export const startDeck = (count: number): Deck => ({
  count,
  cue: 0,
  loaded: false,
  start: 0,
  inPlayer: -1,
  foreign: false,
  playing: -1,
  heard: false,
  lengths: new Map(),
  repeat: false,
  mode: 'elapsed',
  refused: new Set(),
  said: { kind: count ? 'ready' : 'empty' },
});

/** The song the display shows. */
export const shown = (deck: Deck) =>
  deck.pending?.target ??
  (deck.inPlayer >= 0 ? deck.inPlayer : deck.loaded ? deck.start : deck.cue);

/** The last song of the round that began at `start`. */
const lastOfRound = (deck: Deck) => (deck.start - 1 + deck.count) % deck.count;

const wrap = (deck: Deck, index: number) => (index + deck.count) % deck.count;

export function step(deck: Deck, input: Input, now: number): { deck: Deck; out: Output[] } {
  const d: Draft = { ...deck };
  const out: Output[] = [];
  const send = (func: string, ...args: Arg[]) => out.push({ kind: 'send', func, args });

  const load = (index: number) => {
    out.push({ kind: 'load', index });
    Object.assign(d, UNKNOWN, { loaded: true, start: index, state: -1 });
    Object.assign(d, { startBy: now + START_MS, answerBy: now + ANSWER_MS });
    d.said = { kind: 'loading', index };
  };
  /** No player any more: nothing it said is known now. */
  const unload = (cue: number, said: Said) => {
    out.push({ kind: 'remove' });
    Object.assign(d, UNKNOWN, { loaded: false, cue, state: undefined, said });
    Object.assign(d, { startBy: undefined, answerBy: undefined });
  };
  const seek = (to: number) => {
    send('seekTo', to, true);
    d.seek = { to, at: now };
  };
  const move = (by: number) => {
    const at = position(d, now);
    if (by < 0 && d.loaded && at !== undefined && at > 3 && (d.state === 1 || d.state === 2))
      return seek(0);
    if (d.count < 2) return;
    if (!d.loaded) d.cue = wrap(d, d.cue + by);
    else {
      d.pending = { target: wrap(d, shown(d) + by) };
      out.push({ kind: 'settle' });
    }
  };

  switch (input.kind) {
    case 'play':
      if (!d.count) break;
      if (d.pending) load(d.pending.target);
      else if (!d.loaded) load(d.cue);
      else if (d.heard && [2, 5, -1, 0].includes(d.state ?? NaN)) {
        send('playVideo');
        d.startBy = now + START_MS;
      }
      break;
    case 'pause':
      if (d.loaded && d.heard) send('pauseVideo');
      break;
    case 'stop':
      if (d.loaded) unload(shown(d), { kind: 'stopped' });
      break;
    case 'next':
    case 'previous':
      move(input.kind === 'next' ? 1 : -1);
      break;
    case 'settle':
      if (d.pending) load(d.pending.target);
      break;
    case 'select':
      // Stopped, a choice only cues the song: nothing loads until Play.
      if (!d.loaded) d.cue = input.index;
      // Back on the song the player is on: nothing waits any more.
      else if (input.index === d.inPlayer && (d.state === 1 || d.state === 2))
        d.pending = undefined;
      else {
        d.pending = { target: input.index };
        out.push({ kind: 'settle' });
      }
      break;
    case 'skip': {
      const length = lengthOf(d);
      // From a seek still on its way, or from where the player said it is: never from a guess.
      const from = d.seek?.to ?? position(d, now);
      if (d.loaded && length !== undefined && from !== undefined)
        seek(Math.max(0, Math.min(from + input.by, length)));
      break;
    }
    case 'volume':
      d.wantVolume = input.value;
      if (d.loaded && d.heard) send('setVolume', input.value);
      if (d.muted === true && input.value > 0) {
        if (d.loaded && d.heard) send('unMute');
        d.wantMuted = false;
      }
      break;
    case 'mute':
      if (d.loaded && d.heard && d.muted !== undefined) {
        send(d.muted ? 'unMute' : 'mute');
        d.wantMuted = !d.muted;
      }
      break;
    case 'repeat':
      d.repeat = !d.repeat;
      break;
    case 'mode':
      d.mode = input.to ?? MODES[(MODES.indexOf(d.mode) + 1) % MODES.length]!;
      break;
    case 'tick':
      tick(d, now);
      break;
    case 'news':
      hear(d, input.news, now, send, load, unload);
      break;
  }
  return { deck: d, out };
}

function tick(d: Draft, now: number) {
  if (!d.loaded) return;
  // Said only of a player that answers: one that does not gets its own sentence later.
  if (d.startBy !== undefined && d.startBy <= now && d.heard && (d.state === -1 || d.state === 5)) {
    d.said = { kind: 'not-started' };
    d.startBy = undefined;
  }
  if (d.answerBy !== undefined && d.answerBy <= now && !d.heard) {
    d.said = { kind: 'no-answer' };
    d.answerBy = undefined;
  }
  if (d.seek && d.seek.at + SEEK_MS <= now) d.seek = undefined;
}

/** A trusted message from the player. */
function hear(
  d: Draft,
  news: DeckNews,
  now: number,
  send: (func: string, ...args: Arg[]) => void,
  load: (index: number) => void,
  unload: (cue: number, said: Said) => void,
) {
  if (!d.loaded) return;
  if (!d.heard) {
    d.heard = true;
    d.answerBy = undefined;
    if (d.wantVolume !== undefined) send('setVolume', d.wantVolume);
    if (d.wantMuted !== undefined) send(d.wantMuted ? 'mute' : 'unMute');
    else if (news.muted === true) d.said = { kind: 'sound-off' };
  }
  if (news.foreign) {
    Object.assign(d, { inPlayer: -1, foreign: true, state: -1, time: undefined, seek: undefined });
  } else if (news.video !== undefined && (news.video !== d.inPlayer || d.foreign)) {
    // A new name alone never moves the list: only a report that it plays does.
    Object.assign(d, { inPlayer: news.video, foreign: false, state: -1 });
    Object.assign(d, { time: undefined, seek: undefined });
  }
  if (news.volume !== undefined) d.volume = news.volume;
  if (news.muted !== undefined) d.muted = news.muted;
  if (news.error !== undefined) {
    d.state = -1;
    const index = d.inPlayer >= 0 ? d.inPlayer : d.start;
    d.refused = new Set(d.refused).add(index);
    d.said = { kind: 'refused', index, code: news.error };
    d.startBy = undefined;
  }
  if (news.state !== undefined) {
    // The time counts on from when the player says it plays, not from the report before it stopped.
    if (news.state === 1 && d.state !== 1 && d.time) d.time = { seconds: d.time.seconds, at: now };
    d.state = news.state;
    if (news.state === 1 && d.inPlayer >= 0) {
      const changed = d.playing !== d.inPlayer;
      d.playing = d.inPlayer;
      d.startBy = undefined;
      // A song that plays after all is no longer marked as one that cannot play here.
      if (d.refused.has(d.playing)) {
        const refused = new Set(d.refused);
        refused.delete(d.playing);
        d.refused = refused;
      }
      const quiet = d.said.kind === 'sound-off' && d.muted === true;
      const said = d.said.kind === 'playing' && d.said.index === d.playing;
      if (!quiet && (changed || !said)) d.said = { kind: 'playing', index: d.playing };
    } else if (news.state === 1 && d.foreign) {
      d.playing = -1;
      d.said = { kind: 'foreign' };
    } else if (news.state === 2) d.said = { kind: 'paused' };
    else if (news.state === 0 && d.inPlayer >= 0 && d.inPlayer === lastOfRound(d)) {
      if (d.repeat) load(d.start);
      else unload(d.start, { kind: 'ended' });
      return;
    }
  }
  if (d.said.kind === 'sound-off' && d.muted === false) {
    if (d.state === 2) d.said = { kind: 'paused' };
    else if (d.state === 1 && d.inPlayer >= 0) d.said = { kind: 'playing', index: d.inPlayer };
    else d.said = { kind: 'loading', index: shown(d) };
  }
  if (news.time !== undefined && d.inPlayer >= 0) {
    d.time = { seconds: news.time, at: now };
    if (d.seek && Math.abs(news.time - d.seek.to) <= NEAR) d.seek = undefined;
  }
  if (news.length !== undefined && d.inPlayer >= 0)
    d.lengths = new Map(d.lengths).set(d.inPlayer, news.length);
}
