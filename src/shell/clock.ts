import { el } from '../ui/element.ts';

/** The time, changed as each minute begins. */
export function createClock(signal: AbortSignal): HTMLElement {
  const clock = el('time', { class: 'bar__clock', 'aria-label': 'Clock' });
  let timer: ReturnType<typeof setTimeout>;
  const tick = () => {
    const now = new Date();
    clock.textContent = now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    timer = setTimeout(tick, 60_000 - (now.getTime() % 60_000));
  };
  tick();
  signal.addEventListener('abort', () => clearTimeout(timer));
  return clock;
}
