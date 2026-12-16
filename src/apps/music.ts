import { site } from '../../site.config.ts';
import { embedUrl, PLAYER_ORIGIN, readPlayerMessage, watchUrl } from '../music/player.ts';
import type { WindowModule } from '../shell/app.ts';
import { el } from '../ui/element.ts';

/**
 * A list of songs that play in YouTube's own player. Nothing from YouTube loads before a song is pressed, and the sound
 * never leaves that player, so there is nothing here that pretends to dance along to it.
 */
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

  const tell = (command: string) =>
    player?.contentWindow?.postMessage(
      JSON.stringify({ event: 'command', func: command, args: [] }),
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
    loaded.addEventListener('load', () =>
      loaded.contentWindow?.postMessage(
        JSON.stringify({ event: 'listening', id: 'music', channel: 'widget' }),
        PLAYER_ORIGIN,
      ),
    );
    screen.replaceChildren(loaded);
    mark(index);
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
      if (news.video) mark(ids.indexOf(news.video));
      const title = tracks[current]?.title ?? '';
      if (news.error !== undefined)
        status.textContent = `YouTube will not play “${title}” here. Open it on YouTube instead.`;
      else if (news.state === 1) status.textContent = `Playing: ${title}`;
      else if (news.state === 2) status.textContent = 'Paused';
      else if (news.state === 0) status.textContent = 'The tape has ended.';
    },
    { signal },
  );

  // A player nobody can see must not go on playing: YouTube asks for that, and so would anyone in the room.
  const watcher = new ResizeObserver(([entry]) => {
    if (entry && entry.contentRect.width === 0) tell('pauseVideo');
  });
  watcher.observe(screen);
  signal.addEventListener('abort', () => {
    watcher.disconnect();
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
