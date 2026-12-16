import { site } from '../../site.config.ts';
import { createEngine } from '../music/connection.ts';
import { startDeck, step, type Input, type Output } from '../music/deck.ts';
import { createDisplay } from '../music/display.ts';
import { embedUrl } from '../music/player.ts';
import { createSongs } from '../music/songs.ts';
import { createTransport } from '../music/transport.ts';
import { sentence } from '../music/words.ts';
import type { WindowModule } from '../shell/app.ts';
import { el } from '../ui/element.ts';
import { setText } from '../ui/update.ts';

const TICK_MS = 250;
const SETTLE_MS = 300;

/** The only place the window says where the songs play, and only once the visitor asks. */
const CREDIT =
  'The songs belong to their owners. They play in YouTube’s player, hidden in this window, which loads only when you press Play or a song.';

/** Some devices set the loudness themselves and ignore a page that tries. Nothing is loaded to find out. */
function fixedLoudness(): boolean {
  const probe = new Audio();
  probe.volume = 0.5;
  return probe.volume !== 0.5;
}

/**
 * A 1998 tape deck for the songs in site.config.ts. The sound comes from a player that is built only when the visitor
 * presses Play or a song, and the deck shows only what that player reports. Nothing here moves with the sound.
 */
export const mount: WindowModule['mount'] = (body, { signal }) => {
  const { tracks } = site.music;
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
  const display = createDisplay(tracks, run);
  const transport = createTransport({
    dispatch: run,
    read: () => ({ deck, now: performance.now() }),
    fixedLoudness: fixedLoudness(),
    signal,
  });
  const songs = createSongs(tracks, run);
  const status = el('p', { class: 'music__status', role: 'status' });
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
  info.addEventListener('click', () => {
    if (!about.childElementCount) about.append(el('p', {}, CREDIT));
    about.hidden = !about.hidden;
    info.setAttribute('aria-expanded', String(!about.hidden));
    if (!about.hidden) about.scrollIntoView({ block: 'nearest' });
  });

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
    transport.paint(deck, now);
    songs.paint(deck);
    setText(status, sentence(deck.said, tracks));
  }

  signal.addEventListener('abort', () => {
    clearInterval(ticking);
    clearTimeout(settling);
  });

  body.append(
    el(
      'div',
      { class: 'music' },
      el(
        'div',
        { class: 'music__deck' },
        display.element,
        transport.seek,
        transport.keys,
        songs.element,
        el('div', { class: 'music__bar' }, status, info),
        about,
      ),
      engine.element,
    ),
  );
  paint();
  if (body.parentElement?.contains(document.activeElement)) transport.play.focus();
};
