import { site } from '../../site.config.ts';
import { createEngine } from '../music/connection.ts';
import {
  startDeck,
  step,
  type Deck,
  type Input,
  type Output,
  type TimeMode,
} from '../music/deck.ts';
import { createDisplay, MODE_NAMES } from '../music/display.ts';
import { createFields } from '../music/fields.ts';
import { createMenuBar, type Heading } from '../music/menus.ts';
import { createPanes } from '../music/panes.ts';
import { embedUrl } from '../music/player.ts';
import { createKeys, createLoudness } from '../music/transport.ts';
import { sentence } from '../music/words.ts';
import type { WindowModule } from '../shell/app.ts';
import { el } from '../ui/element.ts';
import type { MenuEntry } from '../ui/menu.ts';
import { setAttribute, setText } from '../ui/update.ts';

const TICK_MS = 250;
const SETTLE_MS = 300;

/** The only place the window says where the songs play, and only once the visitor asks. */
const CREDIT =
  'The songs belong to their owners. They play in YouTube’s player, hidden in this window, which loads only when you press Play.';

/** Some devices set the loudness themselves and ignore a page that tries. Nothing is loaded to find out. */
function fixedLoudness(): boolean {
  const probe = new Audio();
  probe.volume = 0.5;
  return probe.volume !== 0.5;
}

interface Actions {
  readonly exit: () => void;
  readonly volume: () => void;
  readonly about: () => void;
}

/** The menus of the window, made as each one opens so that their marks show the deck as it is. */
function headings(deck: () => Deck, run: (input: Input) => void, actions: Actions): Heading[] {
  const modes = () =>
    (Object.keys(MODE_NAMES) as TimeMode[]).map((mode): MenuEntry => ({
      label: MODE_NAMES[mode],
      choice: 'radio',
      checked: deck().mode === mode,
      run: () => run({ kind: 'mode', to: mode }),
    }));
  return [
    { label: 'Disc', entries: () => [{ label: 'Exit', run: actions.exit }] },
    {
      label: 'View',
      entries: () => [...modes(), { label: 'Volume Control', divided: true, run: actions.volume }],
    },
    {
      label: 'Options',
      entries: () => [
        {
          label: 'Continuous Play',
          choice: 'check',
          checked: deck().repeat,
          run: () => run({ kind: 'repeat' }),
        },
      ],
    },
    { label: 'Help', entries: () => [{ label: `About ${site.music.title}`, run: actions.about }] },
  ];
}

/**
 * The CD player of 1998 for the songs in site.config.ts. The sound comes from a player that is built only when the
 * visitor presses Play, and the window shows only what that player reports. Nothing here moves with the sound.
 */
export const mount: WindowModule['mount'] = (body, { signal, close }) => {
  const { tracks, title } = site.music;
  const ids = tracks.map(({ youtube }) => youtube);
  let deck = startDeck(tracks.length);
  let ticking: ReturnType<typeof setInterval> | undefined;
  let settling: ReturnType<typeof setTimeout> | undefined;

  const run = (input: Input) => {
    const result = step(deck, input, performance.now());
    deck = result.deck;
    result.out.forEach(carry);
    paint();
  };
  const engine = createEngine(ids, signal, ({ video, ...news }) =>
    run({
      kind: 'news',
      news: { ...news, ...(video !== undefined && { video: ids.indexOf(video) }) },
    }),
  );
  const display = createDisplay(run);
  const keys = createKeys(run);
  const fields = createFields(tracks, title, run);
  const loudness = createLoudness({
    dispatch: run,
    read: () => ({ deck, now: performance.now() }),
    fixedLoudness: fixedLoudness(),
    signal,
  });
  fields.element.append(loudness.element);
  const panes = createPanes();
  const said = el('span', { class: 'music__said' });
  const status = el('p', { class: 'music__status', role: 'status' }, said);
  const about = el('div', { id: 'music-info', class: 'well prose music__about', hidden: true });
  const info = el(
    'button',
    {
      type: 'button',
      class: 'button music__info',
      'aria-expanded': 'false',
      'aria-controls': 'music-info',
    },
    'Info',
  );
  // Built on the first press, so that until then nothing in the window names the source.
  const showAbout = (shown: boolean) => {
    if (!about.childElementCount) about.append(el('p', {}, CREDIT));
    about.hidden = !shown;
    info.setAttribute('aria-expanded', String(shown));
    if (shown) about.scrollIntoView({ block: 'nearest' });
  };
  info.addEventListener('click', () => showAbout(about.hidden !== false));
  const menus = createMenuBar(
    headings(() => deck, run, {
      exit: close,
      volume: loudness.focus,
      about: () => {
        showAbout(true);
        info.focus();
      },
    }),
    signal,
  );

  function carry(output: Output) {
    if (output.kind === 'load') {
      engine.build(embedUrl(tracks, output.index, location.origin));
      ticking ??= setInterval(() => run({ kind: 'tick' }), TICK_MS);
    } else if (output.kind === 'remove') {
      engine.remove();
      clearInterval(ticking);
      ticking = undefined;
    } else if (output.kind === 'settle') {
      clearTimeout(settling);
      settling = setTimeout(() => run({ kind: 'settle' }), SETTLE_MS);
    } else engine.send(output.func, output.args);
  }

  function paint() {
    const now = performance.now();
    display.paint(deck, now);
    keys.paint(deck, now);
    fields.paint(deck);
    loudness.paint(deck, now);
    panes.paint(deck);
    const words = sentence(deck.said, tracks);
    setText(said, words);
    // What two lines cannot hold ends in an ellipsis, and is whole under the pointer.
    setAttribute(said, 'title', words);
  }

  signal.addEventListener('abort', () => {
    clearInterval(ticking);
    clearTimeout(settling);
  });

  body.classList.add('frame__body--flush', 'frame__body--status');
  body.append(
    el(
      'div',
      { class: 'music' },
      menus.element,
      el(
        'div',
        { class: 'music__deck' },
        el('div', { class: 'music__top' }, display.element, keys.element),
        fields.element,
        el('div', { class: 'music__bar' }, status, info),
        about,
      ),
      panes.element,
      engine.element,
    ),
  );
  paint();
  if (body.parentElement?.contains(document.activeElement)) keys.play.focus();
};
