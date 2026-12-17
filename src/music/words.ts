/** Everything the status bar of the music window says. None of it names where the songs come from. */
export type Said =
  | {
      readonly kind:
        | 'ready'
        | 'empty'
        | 'paused'
        | 'stopped'
        | 'ended'
        | 'not-started'
        | 'no-answer'
        | 'sound-off'
        | 'foreign';
    }
  | { readonly kind: 'loading' | 'playing'; readonly index: number }
  | { readonly kind: 'refused'; readonly index: number; readonly code: number };

interface Song {
  readonly title: string;
  readonly artist: string;
}

const FIXED = {
  ready: 'Ready',
  empty: 'No songs here yet.',
  paused: 'Paused',
  stopped: 'Stopped',
  ended: 'The tape has ended.',
  'not-started': 'Not started yet. Press Play again.',
  'no-answer': 'No answer from the player.',
  'sound-off': 'The sound is off. Uncheck Mute to turn it on.',
  foreign: 'Playing something that is not on this tape.',
} as const;

/** Why a song cannot play, by the documented error codes. Any other code gets no reason. */
function reason(code: number): string {
  if (code === 100) return ' (no longer available)';
  if (code === 101 || code === 150) return ' (not allowed on other sites)';
  return '';
}

export function sentence(said: Said, songs: readonly Song[]): string {
  if (!('index' in said)) return FIXED[said.kind];
  const song = songs[said.index] ?? { title: '', artist: '' };
  // The reason before the title, so that a long title is what two lines leave out, never why.
  if (said.kind === 'refused') return `Cannot play here${reason(said.code)}: “${song.title}”`;
  if (said.kind === 'loading') return `Loading ${song.title}…`;
  return `Playing: ${song.title}, ${song.artist}`;
}
