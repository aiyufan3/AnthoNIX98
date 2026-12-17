import type { Arg, DeckNews, Draft } from './deck.ts';
import { shown } from './time.ts';
import type { Said } from './words.ts';

const SEEK_MS = 2000;
/** A seek is confirmed by a report this close to where it went. */
const NEAR = 2;

/** What a report may lead to: a command to the player, a new player, or none. */
export interface Answers {
  readonly send: (func: string, ...args: Arg[]) => void;
  readonly load: (index: number) => void;
  readonly unload: (cue: number, said: Said) => void;
}

/** The last song of the round that began at `start`. */
const lastOfRound = (deck: Draft) => (deck.start - 1 + deck.count) % deck.count;

/** The clock: what is said when the player does not start or does not answer, and a seek that took too long. */
export function tick(d: Draft, now: number) {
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
export function hear(d: Draft, news: DeckNews, now: number, { send, load, unload }: Answers) {
  if (!d.loaded) return;
  const first = !d.heard;
  if (first) {
    d.heard = true;
    d.answerBy = undefined;
    if (d.wantVolume !== undefined) send('setVolume', d.wantVolume);
    if (d.wantMuted !== undefined) send(d.wantMuted ? 'mute' : 'unMute');
    else if (news.muted === true) d.said = { kind: 'sound-off' };
  }
  if (news.foreign) {
    Object.assign(d, { inPlayer: -1, foreign: true, state: -1, time: undefined, seek: undefined });
  } else if (news.video !== undefined && (news.video !== d.inPlayer || d.foreign)) {
    // A new name alone shows that song, but never as playing: only a report that it plays lights it and greys Play.
    Object.assign(d, { inPlayer: news.video, foreign: false, state: -1 });
    Object.assign(d, { time: undefined, seek: undefined });
  }
  if (news.volume !== undefined) {
    d.volume = news.volume;
    // The player says the volumes in the order they were sent: this one answers the oldest it matches, and those before.
    const answered = d.sentVolumes?.indexOf(news.volume) ?? -1;
    if (answered >= 0) d.sentVolumes = d.sentVolumes!.slice(answered + 1);
  }
  // The volume sent again to a new player waits to be said back like any other, after the player's own first word.
  if (first && d.wantVolume !== undefined) d.sentVolumes = [d.wantVolume];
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
