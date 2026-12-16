import { site } from '../../site.config.ts';
import { embedUrl, PLAYER_ORIGIN, readPlayerMessage, watchUrl } from '../music/player.ts';
import type { WindowModule } from '../shell/app.ts';
import { el } from '../ui/element.ts';

/**
 * A list of songs that play in YouTube's own player. Nothing from YouTube loads before a song is pressed, and the sound
 * never leaves that player, so there is nothing here that pretends to dance along to it.
 */
/** Where the player is looked at: a grid of 5 by 5, edges included, so a small window over part of it counts. */
const STEPS = [0.02, 0.26, 0.5, 0.74, 0.98];
const SPOTS = STEPS.flatMap((x) => STEPS.map((y) => [x, y] as const));
const COVER_CHECK_MS = 400;

export const mount: WindowModule['mount'] = (body, { signal }) => {
  const { tracks } = site.music;
  const ids = tracks.map(({ youtube }) => youtube);
  const screen = el(
    'div',
    { class: 'music__screen' },
    el(
      'p',
      {},
      tracks.length
        ? 'Press a song to play it. It plays on YouTube, and nothing from YouTube loads before you press.'
        : 'No songs here yet.',
    ),
  );
  const status = el('p', { class: 'music__status', role: 'status' });
  const watch = el('a', { target: '_blank', rel: 'noopener', hidden: true }, 'Open on YouTube');
  let player: HTMLIFrameElement | undefined;
  let current = -1;

  let state = -1;
  /** The song in the player, which is not always the one playing. */
  let inPlayer = '';
  let hidden = false;

  const tell = (command: string, ...args: string[]) =>
    player?.contentWindow?.postMessage(
      JSON.stringify({ event: 'command', func: command, args }),
      PLAYER_ORIGIN,
    );

  const mark = (index: number) => {
    current = index;
    buttons.forEach((button, i) => button.setAttribute('aria-current', String(i === index)));
    const track = tracks[index];
    if (!track) return;
    watch.href = watchUrl(track.youtube);
    watch.hidden = false;
  };

  const play = (index: number) => {
    const track = tracks[index];
    if (!track) return;
    player = el('iframe', {
      class: 'music__player',
      src: embedUrl(tracks, index, location.origin),
      title: `YouTube player: ${track.title}`,
      allow: 'autoplay; encrypted-media; picture-in-picture; fullscreen',
      allowfullscreen: true,
      // YouTube refuses a player that does not say which site it is on.
      referrerpolicy: 'strict-origin-when-cross-origin',
    });
    const loaded = player;
    loaded.addEventListener('load', () => {
      loaded.contentWindow?.postMessage(
        JSON.stringify({ event: 'listening', id: 'music', channel: 'widget' }),
        PLAYER_ORIGIN,
      );
      // The player reports errors and changes only to a page that asks for them.
      tell('addEventListener', 'onError');
      tell('addEventListener', 'onStateChange');
    });
    screen.replaceChildren(loaded);
    screen.scrollIntoView({ block: 'nearest' });
    state = -1;
    inPlayer = '';
    mark(index);
    watchCover();
    status.textContent = `Loading ${track.title}…`;
  };

  const buttons = tracks.map((track, index) => {
    const button = el(
      'button',
      { type: 'button', class: 'music__track', 'aria-current': 'false' },
      el('span', {}, track.title),
      el('span', { class: 'music__artist' }, track.artist),
    );
    button.addEventListener('click', () => play(index));
    return button;
  });

  addEventListener(
    'message',
    (event) => {
      if (!player || event.origin !== PLAYER_ORIGIN || event.source !== player.contentWindow)
        return;
      const news = readPlayerMessage(event.data, ids);
      // A new song, or an error, means nothing is known to be playing until the player says so again.
      if ((news.video && news.video !== inPlayer) || news.error !== undefined) state = -1;
      if (news.video) inPlayer = news.video;
      if (news.state !== undefined) state = news.state;
      // A song that cannot play is skipped by the player, so the list follows only what really plays.
      if (state === 1 && inPlayer) mark(ids.indexOf(inPlayer));
      const title = tracks[current]?.title ?? '';
      if (news.error !== undefined)
        status.textContent = `YouTube will not play “${title}” here. Open it on YouTube instead.`;
      else if (news.state === 1) status.textContent = `Playing: ${title}`;
      else if (news.state === 2) status.textContent = 'Paused';
      else if (news.state === 0) status.textContent = 'The tape has ended.';
    },
    { signal },
  );

  // YouTube's player must be in sight while it plays: under another window, minimised or off the screen, it pauses.
  // Only the part that can be seen is looked at: scrolled out of view, or beyond the edge of the screen, is not covered.
  const covered = () => {
    const area = player?.getBoundingClientRect();
    if (!player?.isConnected || !area?.width || !area.height) return true;
    const view = body.getBoundingClientRect();
    const left = Math.max(area.left, view.left, 0);
    const top = Math.max(area.top, view.top, 0);
    const right = Math.min(area.right, view.right, innerWidth);
    const bottom = Math.min(area.bottom, view.bottom, innerHeight);
    if (right - left < 1 || bottom - top < 1) return false;
    return SPOTS.some(
      ([x, y]) =>
        document.elementFromPoint(left + (right - left) * x, top + (bottom - top) * y) !== player,
    );
  };
  let timer: ReturnType<typeof setInterval> | undefined;
  const watchCover = () => {
    timer ??= setInterval(() => {
      const now = covered();
      // Also when it starts while out of sight, as it may when it was still loading.
      if (now && (!hidden || state === 1 || state === 3)) tell('pauseVideo');
      hidden = now;
    }, COVER_CHECK_MS);
  };
  signal.addEventListener('abort', () => {
    clearInterval(timer);
    player?.remove();
  });

  body.append(
    el(
      'div',
      { class: 'music' },
      screen,
      status,
      el('ol', { class: 'music__list' }, ...buttons.map((button) => el('li', {}, button))),
      el(
        'p',
        { class: 'music__note' },
        el('small', {}, 'The songs belong to their owners and play from YouTube. '),
        watch,
      ),
    ),
  );
};
