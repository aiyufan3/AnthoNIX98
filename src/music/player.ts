import type { MusicConfig, Track } from '../config.ts';

/** YouTube's own player, on the address that sets no cookies until a video plays. */
export const PLAYER_ORIGIN = 'https://www.youtube-nocookie.com';

const VIDEO = /^[\w-]{11}$/;

/** Stops the desktop with a plain message when the tape in site.config.ts cannot work. */
export function checkMusic({ title, tracks }: MusicConfig): void {
  if (!title.trim()) throw new Error('The music window needs a title.');
  const seen = new Set<string>();
  for (const { youtube, title: song } of tracks) {
    if (!VIDEO.test(youtube))
      throw new Error(
        `"${youtube}" for "${song}" is not a YouTube video id: the 11 letters after watch?v= in its address.`,
      );
    if (seen.has(youtube)) throw new Error(`"${song}" is on the tape twice.`);
    seen.add(youtube);
  }
}

/**
 * Plays one song, then the ones after it, then the ones before it. YouTube's own controls and full screen are off: the
 * window has its own keys.
 */
export function embedUrl(tracks: readonly Track[], index: number, origin: string): string {
  const ids = tracks.map(({ youtube }) => youtube);
  const rest = [...ids.slice(index + 1), ...ids.slice(0, index)];
  const url = new URL(`/embed/${ids[index] ?? ''}`, PLAYER_ORIGIN);
  const settings: Record<string, string> = {
    autoplay: '1',
    playsinline: '1',
    rel: '0',
    enablejsapi: '1',
    controls: '0',
    fs: '0',
    origin,
  };
  if (rest.length) settings.playlist = rest.join(',');
  url.search = new URLSearchParams(settings).toString();
  return url.href;
}

/** A command for the player. Numbers and true or false stay what they are. */
export const commandText = (func: string, args: readonly (number | boolean | string)[]) =>
  JSON.stringify({ event: 'command', func, args, id: 'music', channel: 'widget' });

export interface PlayerNews {
  /** The player has spoken: it is there and listening. */
  readonly ready?: true;
  /** The song now in the player, when it is one of ours. */
  readonly video?: string;
  /** The player named a song that is not on the tape. */
  readonly foreign?: true;
  /** -1 not started, 0 finished, 1 playing, 2 paused, 3 loading, 5 ready. */
  readonly state?: number;
  /** Seconds played. */
  readonly time?: number;
  /** Seconds in the whole song. */
  readonly length?: number;
  /** 0 to 100. */
  readonly volume?: number;
  readonly muted?: boolean;
  readonly error?: number;
}

const STATES = new Set([-1, 0, 1, 2, 3, 5]);
const finite = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);
const state = (value: unknown) => (finite(value) && STATES.has(value) ? value : undefined);

/** What the player reports about itself. Its titles and addresses are never read: the tape says what each song is. */
function readInfo(info: Record<string, unknown>, ids: readonly string[]): PlayerNews {
  const { videoData, playerState, currentTime, duration, volume, muted } = info;
  const video =
    videoData && typeof videoData === 'object'
      ? (videoData as { video_id?: unknown }).video_id
      : undefined;
  const known = typeof video === 'string' && ids.includes(video);
  return {
    ready: true,
    ...(known && { video }),
    ...(typeof video === 'string' && video && !known && { foreign: true as const }),
    ...(state(playerState) !== undefined && { state: state(playerState) }),
    ...(finite(currentTime) && currentTime >= 0 && { time: currentTime }),
    ...(finite(duration) && duration > 0 && { length: duration }),
    ...(finite(volume) && volume >= 0 && volume <= 100 && { volume }),
    ...(typeof muted === 'boolean' && { muted }),
  };
}

interface Message {
  readonly event?: unknown;
  readonly info?: unknown;
}

/** The message as an object, or undefined when it is not a JSON object. */
function parse(data: unknown): Message | undefined {
  if (typeof data !== 'string') return undefined;
  try {
    const message: unknown = JSON.parse(data);
    return message && typeof message === 'object' && !Array.isArray(message)
      ? (message as Message)
      : undefined;
  } catch {
    return undefined;
  }
}

/** Only a JSON object counts as an answer of the player: anything else is not read at all. */
export const isPlayerMessage = (data: unknown): data is string => parse(data) !== undefined;

/** What a message from the player says, or nothing when it is not one. */
export function readPlayerMessage(data: unknown, ids: readonly string[]): PlayerNews {
  const message = parse(data);
  if (!message) return {};
  const { event, info } = message;
  if (event === 'onReady') return { ready: true };
  if (event === 'onError') return finite(info) ? { error: info } : {};
  if (event === 'onStateChange') return state(info) === undefined ? {} : { state: state(info) };
  if (event !== 'infoDelivery' && event !== 'initialDelivery') return {};
  if (!info || typeof info !== 'object' || Array.isArray(info)) return {};
  return readInfo(info as Record<string, unknown>, ids);
}
