import { MEDIA } from '../icons/glyphs.ts';
import { pixelDrawing } from '../icons/pixel.ts';
import { el } from '../ui/element.ts';
import { setAttribute } from '../ui/update.ts';
import type { Deck, Input } from './deck.ts';
import { shortTime } from './time.ts';

interface Song {
  readonly title: string;
  readonly artist: string;
}

/**
 * The songs as a list view with columns. It is one stop for Tab: the arrow keys, Home and End move between the rows,
 * and Enter or Space plays one. Only the song the player reports playing is marked.
 */
export function createSongs(songs: readonly Song[], dispatch: (input: Input) => void) {
  const rows = songs.map((song, index) => {
    const number = el('span', { class: 'music__number', 'aria-hidden': 'true' }, String(index + 1));
    const length = el('span', { class: 'music__length' });
    const button = el(
      'button',
      {
        type: 'button',
        class: 'music__track',
        'aria-current': 'false',
        tabindex: index ? '-1' : '0',
      },
      number,
      el('span', { class: 'music__name', title: song.title }, song.title),
      el('span', { class: 'music__artist' }, song.artist),
      length,
    );
    button.addEventListener('click', () => {
      // Not every browser gives a pressed button the keyboard, so the Tab stop is set here too.
      stopAt(index);
      dispatch({ kind: 'choose', index });
    });
    return { button, number, length, mark: '', end: undefined as string | undefined };
  });
  const list = el(
    'ol',
    { class: 'music__list', 'aria-label': 'Songs' },
    ...rows.map(({ button }) => el('li', {}, button)),
  );
  const head = el(
    'div',
    { class: 'music__head', 'aria-hidden': 'true' },
    ...['#', 'Title', 'Artist', 'Length'].map((name) => el('span', {}, name)),
  );
  const element = el(
    'div',
    { class: 'music__songs' },
    el('div', { class: 'music__table' }, head, list),
  );

  /** The row Tab goes to. */
  function stopAt(index: number) {
    rows.forEach(({ button }, at) => setAttribute(button, 'tabindex', at === index ? '0' : '-1'));
  }
  // Wherever the keyboard or a press lands in the list, Tab comes back there.
  list.addEventListener('focusin', (event) => {
    const at = rows.findIndex(({ button }) => button === event.target);
    if (at >= 0) stopAt(at);
  });
  list.addEventListener('keydown', (event) => {
    const at = rows.findIndex(({ button }) => button === document.activeElement);
    const to = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: rows.length - 1 }[event.key];
    if (at < 0 || to === undefined) return;
    event.preventDefault();
    rows[Math.max(0, Math.min(to, rows.length - 1))]?.button.focus();
  });

  /** Brings a row into view inside the list only: the window around it never scrolls. */
  const reveal = (button: HTMLElement) => {
    const box = element.getBoundingClientRect();
    const row = button.getBoundingClientRect();
    const top = box.top + head.getBoundingClientRect().height;
    if (row.top < top) element.scrollTop -= top - row.top;
    else if (row.bottom > box.bottom) element.scrollTop += row.bottom - box.bottom;
  };

  let playing = -1;
  const paint = (deck: Deck) => {
    rows.forEach((row, index) => {
      const current = index === deck.playing;
      setAttribute(row.button, 'aria-current', String(current));
      const mark = current ? (deck.state === 2 ? 'pause' : 'play') : '';
      if (mark !== row.mark) {
        row.mark = mark;
        row.number.replaceChildren(
          mark ? pixelDrawing(MEDIA[mark], 'music__sign') : String(index + 1),
        );
      }
      const length = deck.lengths.get(index);
      const end = deck.refused.has(index) ? 'n/a' : length === undefined ? '' : shortTime(length);
      if (end === row.end) return;
      row.end = end;
      // An unknown length is a mark for the eye only.
      row.length.replaceChildren(end || el('span', { 'aria-hidden': 'true' }, '-:--'));
      // The name is read as "Xtal, Aphex Twin 4:51": the columns alone would run together.
      const { title, artist } = songs[index] ?? { title: '', artist: '' };
      const said = end === 'n/a' ? ', cannot play here' : end ? ` ${end}` : '';
      row.button.setAttribute('aria-label', `${title}, ${artist}${said}`);
    });
    if (deck.playing === playing) return;
    playing = deck.playing;
    const row = rows[playing];
    if (!row) return;
    // The Tab stop and the view follow the song only while the keyboard is elsewhere: focus is never pulled, and the
    // row that has it is never scrolled out of sight.
    if (list.contains(document.activeElement)) return;
    stopAt(playing);
    reveal(row.button);
  };
  return { element, paint };
}
