import { el } from '../ui/element.ts';
import { anyPress, createScreen, reducedMotion, wait } from './screen.ts';

export type Choice = 'off' | 'restart' | undefined;

/** Asks what to do. Escape and Cancel answer nothing. */
export function askShutDown(name: string): Promise<Choice> {
  const option = (value: string, label: string, checked = false) =>
    el(
      'label',
      { class: 'choice' },
      el('input', { type: 'radio', name: 'end', value, checked }),
      label,
    );
  const cancel = el('button', { type: 'button', class: 'button' }, 'Cancel');
  const form = el(
    'form',
    {},
    el('h2', { id: 'shut-down-title', class: 'dialog__title' }, `Shut Down ${name}`),
    option('off', 'Shut down', true),
    option('restart', 'Restart'),
    el(
      'div',
      { class: 'row dialog__buttons' },
      el('button', { type: 'submit', class: 'button' }, 'OK'),
      cancel,
    ),
  );
  const dialog = el('dialog', { class: 'dialog', 'aria-labelledby': 'shut-down-title' }, form);
  document.body.append(dialog);
  dialog.showModal();
  return new Promise((resolve) => {
    // Answered within the press itself, so no later key gets in between.
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      resolve(new FormData(form).get('end') as Choice);
      dialog.close();
    });
    cancel.addEventListener('click', () => dialog.close());
    dialog.addEventListener('close', () => {
      dialog.remove();
      resolve(undefined);
    });
  });
}

/** The picture collapses to a line and a dot. `gone` runs while nothing can be seen. */
export async function switchOff(gone: () => void): Promise<void> {
  const life = new AbortController();
  const { element } = createScreen('Shutting down', life.signal);
  element.append(el('div', { class: 'screen__beam' }));
  await wait(reducedMotion() ? 0 : 650, life.signal);
  gone();
  life.abort();
}

/** Stays until someone presses anything. */
export async function sleep(message: string): Promise<void> {
  const life = new AbortController();
  const { element, text } = createScreen('Asleep', life.signal);
  element.classList.add('screen--asleep');
  text.textContent = `${message}\n\nPress any key to wake it.`;
  text.setAttribute('role', 'status');
  await anyPress(life.signal);
  life.abort();
}
