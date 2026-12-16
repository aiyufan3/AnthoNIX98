import { el } from '../ui/element.ts';

/** A full-screen black text screen over everything else. */
export function createScreen(label: string, signal: AbortSignal) {
  const text = el('pre', { class: 'screen__text' });
  const element = el('section', { class: 'screen', 'aria-label': label }, text);
  document.body.append(element);
  signal.addEventListener('abort', () => element.remove());
  return { element, text };
}

/** Resolves on the first key press, click or tap anywhere, or when aborted. */
export function anyPress(signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    const done = new AbortController();
    const finish = () => {
      done.abort();
      resolve();
    };
    const options = { signal: AbortSignal.any([signal, done.signal]) };
    document.addEventListener(
      'keydown',
      (event) => {
        // Modifier keys alone, and browser shortcuts, are not a press.
        if (event.ctrlKey || event.metaKey || event.altKey || event.key === 'Shift') return;
        event.preventDefault();
        finish();
      },
      options,
    );
    document.addEventListener('click', finish, options);
    signal.addEventListener('abort', finish, { once: true });
  });
}

export const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Waits, unless aborted first. */
export const wait = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve) => {
    if (signal.aborted) return resolve();
    const timer = setTimeout(resolve, ms);
    signal.addEventListener('abort', () => (clearTimeout(timer), resolve()), { once: true });
  });
