import { ARROW } from '../icons/glyphs.ts';
import { pixelDrawing } from '../icons/pixel.ts';
import { el } from '../ui/element.ts';
import { setText } from '../ui/update.ts';
import { shown, type Deck, type Input } from './deck.ts';

interface Song {
  readonly title: string;
  readonly artist: string;
}

const two = (value: number) => String(value).padStart(2, '0');

/**
 * Artist, Title and Track, as on a CD player of 1998. Artist is the shown song's, Title is the tape's own, and Track
 * is a list of the songs. Stopped, a choice there only cues the song; playing, it waits for the keys to settle.
 */
export function createFields(
  songs: readonly Song[],
  title: string,
  dispatch: (input: Input) => void,
) {
  const label = (id: string, text: string) => el('label', { class: 'music__label', for: id }, text);
  const artist = el('input', { id: 'music-artist', class: 'music__field', readonly: true });
  const tape = el('input', {
    id: 'music-title',
    class: 'music__field',
    readonly: true,
    value: title,
  });
  const options = songs.map((song, index) => el('option', { value: index }, song.title));
  const list = el('select', { id: 'music-track', class: 'music__field' }, ...options);
  list.addEventListener('change', () => dispatch({ kind: 'select', index: Number(list.value) }));
  // The song's number over the closed list, for the eye: the list says the song by its name. Then the key of its
  // arrow, raised as in 1998: drawn over the list, which takes the press under it.
  const badge = el('span', { class: 'music__badge', 'aria-hidden': 'true' });
  const drop = el(
    'span',
    { class: 'music__drop', 'aria-hidden': 'true' },
    pixelDrawing(ARROW, 'music__arrow'),
  );

  const element = el(
    'div',
    { class: 'music__fields' },
    label('music-artist', 'Artist:'),
    artist,
    label('music-title', 'Title:'),
    tape,
    label('music-track', 'Track:'),
    el('span', { class: 'music__pick' }, list, badge, drop),
  );

  const paint = (deck: Deck) => {
    const index = shown(deck);
    // Something that is not on the tape is none of its songs.
    const song = deck.foreign ? undefined : songs[index];
    if (artist.value !== (song?.artist ?? '')) artist.value = song?.artist ?? '';
    const at = song ? index : -1;
    if (list.selectedIndex !== at) list.selectedIndex = at;
    setText(badge, song ? `<${two(index + 1)}>` : '');
    options.forEach((option, place) => {
      const name = songs[place]?.title ?? '';
      setText(option, deck.refused.has(place) ? `${name} (cannot play here)` : name);
    });
  };
  return { element, paint };
}
