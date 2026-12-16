import { el } from './element.ts';

const PER_SECOND = 140;

/**
 * Shows text as if it were typed. The whole text takes its place at once, unseen, so nothing jumps, and a screen
 * reader gets it in one piece. A press on it, or reduced motion, shows it all. Resolves when it is all shown.
 */
export function typeOut(node: HTMLElement, signal: AbortSignal): Promise<void> {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return Promise.resolve();
  const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
  const texts: Text[] = [];
  while (walker.nextNode()) texts.push(walker.currentNode as Text);

  const parts = texts.map((text) => {
    const shown = new Text();
    const rest = el('span', { class: 'unseen' }, text.data);
    const whole = el('span', {}, shown, rest);
    text.replaceWith(whole);
    return { text, whole, shown, rest, letters: [...text.data] };
  });
  const total = parts.reduce((sum, { letters }) => sum + letters.length, 0);
  const spoken = el('span', { class: 'spoken' }, texts.map((text) => text.data).join('\n'));
  node.setAttribute('aria-hidden', 'true');
  node.before(spoken);

  return new Promise((resolve) => {
    const began = performance.now();
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      for (const { text, whole } of parts) whole.replaceWith(text);
      node.removeAttribute('aria-hidden');
      spoken.remove();
      resolve();
    };
    const step = (now: number) => {
      if (done) return;
      let left = Math.floor(((now - began) / 1000) * PER_SECOND);
      if (left >= total) return finish();
      for (const { shown, rest, letters } of parts) {
        const count = Math.max(0, Math.min(left, letters.length));
        shown.data = letters.slice(0, count).join('');
        rest.textContent = letters.slice(count).join('');
        left -= letters.length;
      }
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
    // Browsers stop animation frames in a hidden tab, so it finishes there by itself.
    const options = { once: true, signal };
    node.addEventListener('pointerdown', finish, options);
    document.addEventListener('visibilitychange', finish, options);
    signal.addEventListener('abort', finish, { once: true });
  });
}
