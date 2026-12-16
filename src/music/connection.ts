import { el } from '../ui/element.ts';
import {
  commandText,
  isPlayerMessage,
  PLAYER_ORIGIN,
  readPlayerMessage,
  type PlayerNews,
} from './player.ts';

const LISTEN_MS = 250;
const LISTEN_TIMES = 20;

/**
 * The player that makes the sound. It is built only when the visitor presses Play or a song, and taken away on Stop
 * and when the window closes. It stays rendered and inside the screen, under the deck, which covers it: browsers may
 * stop a frame that is hidden in any other way. Only messages from its own address and its own frame are read.
 */
export function createEngine(
  ids: readonly string[],
  signal: AbortSignal,
  hear: (news: PlayerNews) => void,
) {
  const element = el('div', { class: 'music__engine', 'aria-hidden': 'true' });
  let player: HTMLIFrameElement | undefined;
  let listening: ReturnType<typeof setInterval> | undefined;
  let heard = false;

  const post = (frame: HTMLIFrameElement, text: string) =>
    frame.contentWindow?.postMessage(text, PLAYER_ORIGIN);
  const send = (func: string, args: readonly (number | boolean | string)[] = []) => {
    if (player) post(player, commandText(func, args));
  };
  // The player reports errors and changes only to a page that asks for them.
  const ask = () => {
    send('addEventListener', ['onStateChange']);
    send('addEventListener', ['onError']);
  };
  const quiet = () => {
    clearInterval(listening);
    listening = undefined;
  };
  const remove = () => {
    quiet();
    player?.remove();
    player = undefined;
  };

  const build = (url: string) => {
    remove();
    heard = false;
    const frame = el('iframe', {
      class: 'music__player',
      src: url,
      title: 'Sound',
      tabindex: '-1',
      allow: 'autoplay; encrypted-media',
      // The player refuses a page that does not say which site it is on.
      referrerpolicy: 'strict-origin-when-cross-origin',
    });
    frame.addEventListener(
      'load',
      () => {
        if (frame !== player) return;
        // Said until the player answers, because it may not be listening yet when the page has loaded.
        const listen = () =>
          post(frame, JSON.stringify({ event: 'listening', id: 'music', channel: 'widget' }));
        let times = 1;
        listen();
        listening = setInterval(() => {
          if (++times > LISTEN_TIMES || heard) quiet();
          else listen();
        }, LISTEN_MS);
        ask();
      },
      { once: true },
    );
    player = frame;
    element.replaceChildren(frame);
  };

  addEventListener(
    'message',
    (event) => {
      if (!player || event.origin !== PLAYER_ORIGIN || event.source !== player.contentWindow)
        return;
      // Anything that is not JSON is not an answer: it neither stops the calls nor counts as one.
      if (!isPlayerMessage(event.data)) return;
      if (!heard) {
        heard = true;
        quiet();
        ask();
      }
      hear(readPlayerMessage(event.data, ids));
    },
    { signal },
  );
  signal.addEventListener('abort', remove);

  return { element, build, remove, send };
}
