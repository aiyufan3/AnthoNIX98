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

/** Plays one song, then the ones after it, then the ones before it. */
export function embedUrl(tracks: readonly Track[], index: number, origin: string): string {
  const ids = tracks.map(({ youtube }) => youtube);
  const rest = [...ids.slice(index + 1), ...ids.slice(0, index)];
  const url = new URL(`/embed/${ids[index] ?? ''}`, PLAYER_ORIGIN);
  const settings: Record<string, string> = {
    autoplay: '1',
    playsinline: '1',
    rel: '0',
    enablejsapi: '1',
    origin,
  };
  if (rest.length) settings.playlist = rest.join(',');
  url.search = new URLSearchParams(settings).toString();
  return url.href;
}

export const watchUrl = (youtube: string) => `https://www.youtube.com/watch?v=${youtube}`;

export interface PlayerNews {
  /** The song now in the player, when it is one of ours. */
  readonly video?: string;
  /** -1 not started, 0 finished, 1 playing, 2 paused, 3 loading, 5 ready. */
  readonly state?: number;
  readonly error?: number;
}

/** What a message from the player says, or nothing when it is not one. */
export function readPlayerMessage(data: unknown, ids: readonly string[]): PlayerNews {
  if (typeof data !== 'string') return {};
  let message: { event?: unknown; info?: unknown };
  try {
    message = (JSON.parse(data) ?? {}) as typeof message;
  } catch {
    return {};
  }
  const { event, info } = message;
  const number = (value: unknown) => (typeof value === 'number' ? value : undefined);
  if (event === 'onError') return number(info) === undefined ? {} : { error: number(info) };
  if (event === 'onStateChange') return number(info) === undefined ? {} : { state: number(info) };
  if (event !== 'infoDelivery' || !info || typeof info !== 'object') return {};
  const { videoData, playerState } = info as {
    videoData?: { video_id?: unknown };
    playerState?: unknown;
  };
  const video = videoData?.video_id;
  return {
    ...(typeof video === 'string' && ids.includes(video) && { video }),
    ...(number(playerState) !== undefined && { state: number(playerState) }),
  };
}
