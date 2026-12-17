import { el } from '../ui/element.ts';
import { setAttribute, setText } from '../ui/update.ts';
import { shown, type Deck, type Input, type TimeMode } from './deck.ts';
import { discLeft, lengthOf, position, spokenTime, timeText, totalLength } from './time.ts';

/** The names of the time modes, as the View menu and the readout give them. */
export const MODE_NAMES: Readonly<Record<TimeMode, string>> = {
  elapsed: 'Track Time Elapsed',
  remaining: 'Track Time Remaining',
  disc: 'Disc Time Remaining',
};

/** Part of the readout, and whether the player reported it. What it did not is shown softer. */
interface Shown {
  readonly text: string;
  readonly lit: boolean;
}

const two = (value: number) => String(value).padStart(2, '0');

/** "[02]": the song shown, lit once the player says it plays it or holds it paused. */
function numberFor(deck: Deck): Shown {
  if (deck.foreign) return { text: '[--]', lit: false };
  const index = shown(deck);
  const text = `[${two(deck.count ? index + 1 : 0)}]`;
  if (!deck.loaded) return { text, lit: true };
  return { text, lit: deck.inPlayer === index && (deck.state === 1 || deck.state === 2) };
}

const unknown: Shown = { text: '--:--', lit: false };

/**
 * Stopped, nothing has played yet: 00:00 played, as a deck that is stopped shows it, and the whole of the song or of the
 * round left, once a player has said how long they are.
 */
function stoppedFor(deck: Deck): Shown {
  if (deck.mode === 'elapsed') return { text: '00:00', lit: true };
  const left = deck.mode === 'remaining' ? deck.lengths.get(shown(deck)) : totalLength(deck);
  return left === undefined ? unknown : { text: `-${timeText(left)}`, lit: true };
}

/**
 * The time in the mode chosen, from the player's reports only. A seek on its way shows where it goes until the player
 * says it is there.
 */
function clockFor(deck: Deck, now: number): Shown {
  if (!deck.loaded) return stoppedFor(deck);
  const length = lengthOf(deck);
  const going = length === undefined ? undefined : deck.seek?.to;
  const at = going ?? position(deck, now);
  if (at === undefined) return unknown;
  if (deck.mode === 'elapsed') return { text: timeText(at), lit: going === undefined };
  const left =
    deck.mode === 'disc'
      ? discLeft(deck, at)
      : length === undefined
        ? undefined
        : Math.max(0, length - at);
  return left === undefined ? unknown : { text: `-${timeText(left)}`, lit: going === undefined };
}

function spokenFor(deck: Deck, now: number): string {
  if (!deck.count) return 'No songs';
  if (deck.foreign) return 'Not on this tape';
  const song = `Song ${shown(deck) + 1} of ${deck.count}`;
  if (!deck.loaded) return `${song}, stopped`;
  const length = lengthOf(deck);
  if (length !== undefined && deck.seek) return `${song}, going to ${spokenTime(deck.seek.to)}`;
  const at = position(deck, now);
  if (at === undefined) return `${song}, time not known yet`;
  return length === undefined
    ? `${song}, ${spokenTime(at)}`
    : `${song}, ${spokenTime(at)} of ${spokenTime(length)}`;
}

/**
 * The readout: "[02] 01:18", green on black, and nothing else. A press steps to the next time mode. A screen reader
 * hears the time in words from a timer that does not speak by itself.
 */
export function createDisplay(dispatch: (input: Input) => void) {
  const number = el('span', { class: 'music__number' });
  const digits = el('span', { class: 'music__digits' });
  const time = el(
    'button',
    { type: 'button', class: 'music__time' },
    el('span', { class: 'music__text' }, number, ' ', digits),
  );
  time.addEventListener('click', () => dispatch({ kind: 'mode' }));
  const timer = el('span', { class: 'spoken', role: 'timer' });
  const element = el(
    'div',
    { class: 'music__readout', role: 'group', 'aria-label': 'Display' },
    time,
    timer,
  );

  const show = (node: HTMLElement, { text, lit }: Shown) => {
    setText(node, text);
    setAttribute(node, 'data-soft', !lit && '');
  };
  const paint = (deck: Deck, now: number) => {
    const name = MODE_NAMES[deck.mode];
    setAttribute(time, 'aria-label', name);
    setAttribute(time, 'title', name);
    setAttribute(time, 'data-paused', deck.loaded && deck.state === 2 && '');
    show(number, numberFor(deck));
    show(digits, clockFor(deck, now));
    setText(timer, spokenFor(deck, now));
  };
  return { element, paint };
}
