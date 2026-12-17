import { MEDIA } from '../icons/glyphs.ts';
import { pixelDrawing } from '../icons/pixel.ts';
import { el } from '../ui/element.ts';
import { createTrackbar } from '../ui/trackbar.ts';
import { setAttribute } from '../ui/update.ts';
import type { Deck, Input } from './deck.ts';
import { lengthOf, position } from './time.ts';

/** How far Skip Backwards and Skip Forwards move. */
const SKIP_SECONDS = 10;
const VOLUME_MS = 150;
/** How long the Volume thumb stays where the visitor put it when the player does not report that volume. */
const ASKED_MS = 1000;

interface Options {
  readonly dispatch: (input: Input) => void;
  /** The deck as it is now, and the time. */
  readonly read: () => { deck: Deck; now: number };
  /** The device sets its own loudness, so a volume slider would do nothing. */
  readonly fixedLoudness: boolean;
  readonly signal: AbortSignal;
}

type Sign = keyof typeof MEDIA;

const off = (node: Element) => node.getAttribute('aria-disabled') === 'true';
const disable = (node: Element, when: boolean) => setAttribute(node, 'aria-disabled', String(when));

/** The keys in two rows, as on a CD player of 1998: Play, Pause and Stop over the keys that move. */
export function createKeys(dispatch: (input: Input) => void) {
  const key = (label: string, sign: Sign, input: Input, extra: Record<string, string> = {}) => {
    const button = el(
      'button',
      { type: 'button', class: 'button music__key', 'aria-label': label, title: label, ...extra },
      pixelDrawing(MEDIA[sign], 'music__sign'),
    );
    // An unavailable key keeps the keyboard, and a press on it does nothing.
    button.addEventListener('click', () => off(button) || dispatch(input));
    return button;
  };
  const play = key('Play', 'play', { kind: 'play' }, { 'data-focus': '' });
  play.classList.add('music__key--wide');
  const pause = key('Pause', 'pause', { kind: 'pause' });
  const stop = key('Stop', 'stop', { kind: 'stop' });
  const previous = key('Previous Track', 'previous', { kind: 'previous' });
  const back = key('Skip Backwards (10 seconds)', 'back', { kind: 'skip', by: -SKIP_SECONDS });
  const forward = key('Skip Forwards (10 seconds)', 'forward', { kind: 'skip', by: SKIP_SECONDS });
  const next = key('Next Track', 'next', { kind: 'next' });

  const paint = (deck: Deck, now: number) => {
    // Greyed only while the player says it plays, as the deck of 1998 did.
    disable(play, !deck.count || (deck.loaded && deck.state === 1 && !deck.pending));
    disable(pause, !deck.loaded || !deck.heard);
    disable(stop, !deck.loaded);
    disable(previous, !deck.count || (deck.count === 1 && !deck.loaded));
    // A skip needs a time and a length the player reported: it never steps from a guess.
    const known = lengthOf(deck) !== undefined && (deck.seek ?? position(deck, now)) !== undefined;
    disable(back, !known);
    disable(forward, !known);
    disable(next, deck.count < 2);
  };
  const element = el(
    'div',
    { class: 'music__keys' },
    el('div', { class: 'music__row' }, play, pause, stop),
    el('div', { class: 'music__row' }, previous, back, forward, next),
  );
  return { element, play, paint };
}

/**
 * Volume and Mute. Volume is sent at most every 150 ms while it moves, and always at the end. Mute is a check box that
 * the player's word checks, never the press.
 */
export function createLoudness({ dispatch, read, fixedLoudness, signal }: Options) {
  const box = el('input', { type: 'checkbox', id: 'music-mute' });
  // The press asks the player; the box shows what the player says, when it says it.
  box.addEventListener('click', (event) => {
    event.preventDefault();
    if (!off(box)) dispatch({ kind: 'mute' });
  });
  const mute = el('label', { class: 'choice music__mute' }, box, el('span', {}, 'Mute'));

  // The thumb stays where the visitor put it until the player has said back every volume sent, so that the next key
  // steps on from there: a slow player's report of an earlier step never moves it back, even when it happens to be the
  // volume asked for now.
  const loudness = fixedLoudness
    ? undefined
    : createTrackbar('Volume', { min: 0, max: 100, step: 5 });
  let dragging = false;
  let last = -Infinity;
  let sentValue: number | undefined;
  let later: ReturnType<typeof setTimeout> | undefined;
  /** When the visitor last asked for a volume that the player has not reported yet. */
  let asked: number | undefined;
  const sendVolume = (value: number) => {
    clearTimeout(later);
    later = undefined;
    last = performance.now();
    sentValue = value;
    asked = last;
    dispatch({ kind: 'volume', value });
  };
  if (loudness) {
    const slider = loudness.element;
    slider.id = 'music-volume';
    slider.classList.add('music__volume');
    slider.addEventListener('pointerdown', () => (dragging = true));
    slider.addEventListener('input', () => {
      if (off(slider)) return;
      // Moving: the thumb stays under the visitor's hand until it is let go.
      dragging = true;
      const wait = last + VOLUME_MS - performance.now();
      clearTimeout(later);
      if (wait <= 0) sendVolume(slider.valueAsNumber);
      else later = setTimeout(() => sendVolume(slider.valueAsNumber), wait);
    });
    slider.addEventListener('change', () => {
      // A send put off for later goes now, even when it asks for the volume sent last: the player may have changed since.
      const waiting = later !== undefined;
      if (!off(slider) && (waiting || slider.valueAsNumber !== sentValue))
        sendVolume(slider.valueAsNumber);
      dragging = false;
      const { deck, now } = read();
      paint(deck, now);
    });
  }
  // Let go anywhere: the change event of the slider comes first.
  for (const type of ['pointerup', 'pointercancel'])
    addEventListener(type, () => setTimeout(() => (dragging = false)), { signal });
  signal.addEventListener('abort', () => clearTimeout(later));

  const paint = (deck: Deck, now: number) => {
    disable(box, deck.muted === undefined);
    const muted = deck.muted === true;
    if (box.checked !== muted) box.checked = muted;
    if (!loudness) return;
    disable(loudness.element, deck.volume === undefined);
    const answered = !deck.sentVolumes?.length;
    if (asked !== undefined && (answered || now >= asked + ASKED_MS)) asked = undefined;
    if (deck.volume === undefined) return loudness.show(0, 100, 'Not known yet');
    // Under the visitor's hand, or asked for and not reported yet: said as asked, never as the player's own.
    const wanted = loudness.element.valueAsNumber;
    if (dragging || asked !== undefined)
      return loudness.show(wanted, 100, `Going to ${wanted} percent`);
    loudness.show(deck.volume, 100, `${muted ? 'Muted, ' : ''}${deck.volume} percent`);
  };

  // A row of the fields: its words under theirs, and the slider and the box beside them.
  const element = el(
    'div',
    { class: 'music__loud' },
    loudness
      ? el('label', { class: 'music__label', for: 'music-volume' }, 'Volume:')
      : el('span', {}),
    el('span', { class: 'music__level' }, ...(loudness ? [loudness.element] : []), mute),
  );
  /** Where View, Volume Control puts the keyboard. */
  const focus = () => (loudness?.element ?? box).focus();
  return { element, paint, focus };
}
