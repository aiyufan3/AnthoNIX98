import { el } from './element.ts';

const SHOWN_MS = 1500;

/** A button that copies text, and says whether it did. */
export function copyButton(label: string, text: () => string): HTMLButtonElement {
  const button = el('button', { type: 'button', class: 'button' }, label);
  button.addEventListener('click', async () => {
    const copied = await navigator.clipboard?.writeText(text()).then(
      () => true,
      () => false,
    );
    button.textContent = copied ? 'Copied' : 'Could not copy';
    setTimeout(() => (button.textContent = label), SHOWN_MS);
  });
  return button;
}
