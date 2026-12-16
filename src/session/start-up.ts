import { el } from '../ui/element.ts';
import { anyPress, createScreen, reducedMotion, wait } from './screen.ts';

const LINE_MS = 130;
const RECOGNISED_MS = 900;

interface StartUpText {
  readonly wakeWord: string;
  readonly boot: (now: Date) => readonly string[];
  readonly recognised: string;
}

/**
 * The start-up text, then a wake word. Any press shows the rest of the text at once. The word is for fun: Enter or
 * the button wakes the desktop whatever was typed. Resolves after that press, so sound may play.
 */
export async function startUp(
  site: { readonly name: string; readonly description: string },
  text: StartUpText,
): Promise<void> {
  const life = new AbortController();
  const { element, text: output } = createScreen('Starting', life.signal);
  element.prepend(
    el('h1', { class: 'screen__title' }, site.name),
    el('p', { class: 'screen__note' }, site.description),
  );
  const lines = text.boot(new Date());

  const skip = new AbortController();
  void anyPress(skip.signal).then(() => skip.abort());
  if (reducedMotion()) skip.abort();
  for (const line of lines) {
    output.textContent += `${line}\n`;
    await wait(LINE_MS, skip.signal);
  }
  skip.abort();

  const input = el('input', {
    class: 'screen__input',
    type: 'text',
    'aria-label': 'Wake word',
    placeholder: text.wakeWord,
    autocapitalize: 'off',
    autocomplete: 'off',
    spellcheck: 'false',
    maxlength: 24,
  });
  const form = el(
    'form',
    { class: 'screen__form' },
    el('label', {}, 'Wake word: ', input),
    el('button', { type: 'submit', class: 'button' }, 'Wake'),
  );
  element.append(form);
  input.focus();
  // A press beside the field, or a key with the keyboard elsewhere, still goes to the field.
  element.addEventListener('click', (event) => {
    if (!(event.target as Element).closest('button')) input.focus();
  });
  document.addEventListener(
    'keydown',
    () => {
      if (form.isConnected && !form.contains(document.activeElement)) input.focus();
    },
    { signal: life.signal },
  );

  await new Promise<void>((resolve) =>
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      resolve();
    }),
  );
  if (input.value.trim().toLowerCase() === text.wakeWord) {
    form.replaceWith(el('p', { class: 'screen__note', role: 'status' }, text.recognised));
    const pressed = new AbortController();
    void anyPress(pressed.signal).then(() => pressed.abort());
    await wait(reducedMotion() ? 0 : RECOGNISED_MS, pressed.signal);
    pressed.abort();
  }
  life.abort();
}
