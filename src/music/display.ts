import { COLON, digitPixels } from '../icons/digits.ts';
import { MEDIA } from '../icons/glyphs.ts';
import { ICONS, pixelDrawing } from '../icons/pixel.ts';
import { el } from '../ui/element.ts';
import { shown, type Deck, type Input } from './deck.ts';
import { lengthOf, position, spokenTime, timeText } from './time.ts';

interface Song {
  readonly title: string;
  readonly artist: string;
}

/** Writes only what changed, so that nothing is read out or redrawn for nothing. */
export const setText = (node: Node, text: string) => {
  if (node.textContent !== text) node.textContent = text;
};
/** Sets or removes an attribute when it differs, and says whether it did. */
export const setAttribute = (node: Element, name: string, value: string | false) => {
  if (node.getAttribute(name) === (value === false ? null : value)) return false;
  if (value === false) node.removeAttribute(name);
  else node.setAttribute(name, value);
  return true;
};

const two = (value: number) => String(value).padStart(2, '0');

/** Each drawing is made once and copied for every cell that shows it. */
const drawings = new Map<string, SVGSVGElement>();
const drawing = (char: string) => {
  let made = drawings.get(char);
  if (!made) {
    made =
      char === ':'
        ? pixelDrawing(COLON, 'music__colon')
        : pixelDrawing(digitPixels(char), 'music__digit');
    drawings.set(char, made);
  }
  return made.cloneNode(true);
};

/** What the digits show: the time played, or the time left, from the player's reports only. */
function digitsFor(deck: Deck, now: number): string {
  if (!deck.loaded) return '00:00';
  const at = position(deck, now);
  if (!deck.remaining) return timeText(at);
  const length = lengthOf(deck);
  if (at === undefined || length === undefined) return '--:--';
  return `-${timeText(Math.max(0, length - at))}`;
}

function spokenFor(deck: Deck, now: number): string {
  if (!deck.count) return 'No songs';
  const song = `Song ${shown(deck) + 1} of ${deck.count}`;
  if (!deck.loaded) return `${song}, stopped`;
  const at = position(deck, now);
  const length = lengthOf(deck);
  if (at === undefined) return `${song}, time not known yet`;
  return length === undefined
    ? `${song}, ${spokenTime(at)}`
    : `${song}, ${spokenTime(at)} of ${spokenTime(length)}`;
}

/** The amber display: the time, the song shown, and two lamps. */
export function createDisplay(songs: readonly Song[], dispatch: (input: Input) => void) {
  const state = el('span', { class: 'music__glyph' });
  const digits = el('span', { class: 'music__digits' });
  const time = el(
    'button',
    {
      type: 'button',
      class: 'music__time',
      'aria-pressed': 'false',
      'aria-label': 'Time left',
      title: 'Time left',
    },
    state,
    digits,
  );
  time.addEventListener('click', () => dispatch({ kind: 'remaining' }));
  const track = el('span', {});
  const length = el('span', {});
  const title = el('p', { class: 'music__now-title' });
  const artist = el('p', { class: 'music__now-artist' });
  const repeat = el('span', { class: 'music__lamp' }, 'REPEAT');
  const mute = el('span', { class: 'music__lamp' }, 'MUTE');
  const timer = el('span', { class: 'spoken', role: 'timer' });
  const element = el(
    'div',
    { class: 'music__display', role: 'group', 'aria-label': 'Display' },
    el(
      'div',
      { class: 'music__top' },
      time,
      el('div', { class: 'music__facts', 'aria-hidden': 'true' }, track, length),
    ),
    title,
    el(
      'div',
      { class: 'music__bottom' },
      artist,
      el('div', { class: 'music__lamps', 'aria-hidden': 'true' }, repeat, mute),
    ),
    timer,
    pixelDrawing(ICONS.cassette, 'music__cassette'),
  );

  let glyph = '';
  const paint = (deck: Deck, now: number) => {
    const index = shown(deck);
    const song = songs[index];
    const reported = deck.loaded && !deck.pending && (deck.state === 1 || deck.state === 2);
    const next = !deck.loaded ? 'stop' : reported && deck.state === 2 ? 'pause' : 'play';
    if (next !== glyph) {
      glyph = next;
      state.replaceChildren(pixelDrawing(MEDIA[next], 'music__state'));
    }
    // Lit only for what the player reported: loading, buffering or a choice still waiting are dim.
    setAttribute(state, 'data-dim', deck.loaded && !reported && '');
    setAttribute(time, 'data-paused', deck.loaded && deck.state === 2 && '');
    setAttribute(time, 'aria-pressed', String(deck.remaining));
    const text = digitsFor(deck, now);
    if (digits.dataset.text !== text) {
      digits.dataset.text = text;
      digits.replaceChildren(...[...text].map(drawing));
    }
    setText(track, `TRACK ${two(deck.count ? index + 1 : 0)}/${two(deck.count)}`);
    const known = deck.lengths.get(index);
    setText(length, `LENGTH ${timeText(known)}`);
    setText(title, song?.title ?? '');
    setText(artist, song?.artist ?? '');
    setAttribute(repeat, 'data-lit', deck.repeat && '');
    setAttribute(mute, 'data-lit', deck.muted === true && '');
    setText(timer, spokenFor(deck, now));
  };
  return { element, time, paint };
}
