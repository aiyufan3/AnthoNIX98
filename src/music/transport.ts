import { MEDIA } from '../icons/glyphs.ts';
import { pixelDrawing } from '../icons/pixel.ts';
import { el } from '../ui/element.ts';
import { createTrackbar } from '../ui/trackbar.ts';
import type { Deck, Input } from './deck.ts';
import { setAttribute } from './display.ts';
import { lengthOf, position, spokenTime } from './time.ts';

/** Position keys: arrows move 5 seconds, Page Up and Page Down 30. */
const STEPS: Readonly<Record<string, number>> = {
  ArrowLeft: -5,
  ArrowDown: -5,
  ArrowRight: 5,
  ArrowUp: 5,
  PageDown: -30,
  PageUp: 30,
};
const VOLUME_MS = 150;

interface Options {
  readonly dispatch: (input: Input) => void;
  /** The deck as it is now, and the time. */
  readonly read: () => { deck: Deck; now: number };
  /** The device sets its own loudness, so a volume slider would do nothing. */
  readonly fixedLoudness: boolean;
  readonly signal: AbortSignal;
}

type Sign = keyof typeof MEDIA;

/** The Position trackbar, the transport keys, Repeat, Mute and Volume. */
export function createTransport({ dispatch, read, fixedLoudness, signal }: Options) {
  const off = (node: Element) => node.getAttribute('aria-disabled') === 'true';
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
  const previous = key('Previous song', 'previous', { kind: 'previous' });
  const play = key('Play', 'play', { kind: 'play' }, { 'data-focus': '' });
  const pause = key('Pause', 'pause', { kind: 'pause' });
  const stop = key('Stop', 'stop', { kind: 'stop' });
  const next = key('Next song', 'next', { kind: 'next' });
  const repeat = key('Repeat', 'repeat', { kind: 'repeat' }, { 'aria-pressed': 'false' });
  const mute = key('Mute', 'sound', { kind: 'mute' }, { 'aria-pressed': 'false' });

  // Position: nothing is sent while the thumb is dragged, and one seek when it is let go.
  const seeker = createTrackbar('Position', { min: 0, max: 1, step: 1 });
  const bar = seeker.element;
  let held = false;
  let shownValue = 0;
  let painted = '';
  bar.addEventListener('pointerdown', () => (held = true));
  bar.addEventListener('keydown', (event) => {
    const by = STEPS[event.key];
    if (by === undefined && event.key !== 'Home' && event.key !== 'End') return;
    event.preventDefault();
    const { deck, now } = read();
    const length = lengthOf(deck);
    if (off(bar) || length === undefined) return;
    const at = position(deck, now) ?? 0;
    const to = by !== undefined ? at + by : event.key === 'Home' ? 0 : length;
    dispatch({ kind: 'seek', to: Math.max(0, Math.min(to, length)) });
  });
  bar.addEventListener('change', () => {
    if (off(bar)) return;
    if (held) return dispatch({ kind: 'seek', to: bar.valueAsNumber });
    // A swipe of a screen reader: move by as much as it moved the thumb, from where the song is now.
    const { deck, now } = read();
    const at = position(deck, now) ?? 0;
    dispatch({ kind: 'seek', to: at + bar.valueAsNumber - shownValue });
  });
  bar.addEventListener('focus', () => {
    painted = '';
    const { deck, now } = read();
    paintPosition(deck, now);
  });

  // Volume: sent at most every 150 ms while it moves, and always at the end.
  const loudness = fixedLoudness
    ? undefined
    : createTrackbar('Volume', { min: 0, max: 100, step: 5 });
  let dragging = false;
  let last = -Infinity;
  let sentValue: number | undefined;
  let later: ReturnType<typeof setTimeout> | undefined;
  const sendVolume = (value: number) => {
    clearTimeout(later);
    last = performance.now();
    sentValue = value;
    dispatch({ kind: 'volume', value });
  };
  if (loudness) {
    const slider = loudness.element;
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
      if (!off(slider) && slider.valueAsNumber !== sentValue) sendVolume(slider.valueAsNumber);
      dragging = false;
      const { deck, now } = read();
      paint(deck, now);
    });
  }
  // Let go anywhere: the change event of the slider comes first.
  for (const type of ['pointerup', 'pointercancel'])
    addEventListener(type, () => setTimeout(() => (held = dragging = false)), { signal });
  signal.addEventListener('abort', () => clearTimeout(later));

  function paintPosition(deck: Deck, now: number) {
    const length = lengthOf(deck);
    setAttribute(bar, 'aria-disabled', String(length === undefined));
    if (held) return;
    const top = length === undefined ? 1 : Math.max(1, Math.floor(length));
    const at = position(deck, now);
    let value = 0;
    let text: string;
    if (!deck.loaded) text = 'No song loaded';
    else if (length === undefined) text = 'Length not known yet';
    else if (deck.seek) {
      value = deck.seek.to;
      text = `Going to ${spokenTime(deck.seek.to)}`;
    } else if (at === undefined) text = 'Time not known yet';
    else {
      value = Math.floor(at);
      text = `${spokenTime(at)} of ${spokenTime(length)}`;
    }
    // Under the keyboard the value holds still, so that a screen reader is not talked over every second.
    const state = `${top}|${deck.loaded}|${deck.seek?.to}|${at === undefined}`;
    if (bar.matches(':focus-visible') && state === painted) return;
    painted = state;
    seeker.show(value, top, text);
    shownValue = value;
  }

  const paint = (deck: Deck, now: number) => {
    paintPosition(deck, now);
    const disable = (node: Element, when: boolean) =>
      setAttribute(node, 'aria-disabled', String(when));
    disable(previous, !deck.count || (deck.count === 1 && !deck.loaded));
    disable(play, !deck.count);
    disable(pause, !deck.loaded || !deck.heard);
    disable(stop, !deck.loaded);
    disable(next, deck.count < 2);
    disable(repeat, !deck.count);
    setAttribute(repeat, 'aria-pressed', String(deck.repeat));
    disable(mute, deck.muted === undefined);
    const muted = deck.muted === true;
    if (setAttribute(mute, 'aria-pressed', String(muted)))
      mute.replaceChildren(pixelDrawing(MEDIA[muted ? 'muted' : 'sound'], 'music__sign'));
    if (!loudness) return;
    disable(loudness.element, deck.volume === undefined);
    if (dragging) return;
    const volume = deck.volume ?? 0;
    loudness.show(
      volume,
      100,
      deck.volume === undefined ? 'Not known yet' : `${muted ? 'Muted, ' : ''}${volume} percent`,
    );
  };

  const keys = el(
    'div',
    { class: 'music__keys' },
    previous,
    play,
    pause,
    stop,
    next,
    el('span', { class: 'music__rule', 'aria-hidden': 'true' }),
    repeat,
    el('div', { class: 'music__loud' }, mute, ...(loudness ? [loudness.element] : [])),
  );
  return { seek: el('div', { class: 'music__seek' }, bar), keys, play, stop, paint };
}
