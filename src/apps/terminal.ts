import { site } from '../../site.config.ts';
import { windows } from '../../windows.config.ts';
import { answerLocally } from '../assistant/answer.ts';
import type { WindowModule } from '../shell/app.ts';
import { drive } from '../terminal/files.ts';
import { createSession } from '../terminal/session.ts';
import { el } from '../ui/element.ts';

const MAX_OUTPUT = 20_000;

export const mount: WindowModule['mount'] = (body, { open, close }) => {
  const session = createSession(
    drive(windows.map(({ id }) => id)),
    `${site.name} [Version 0.98]`,
    () => new Date(),
    (question) => {
      const { text, sources } = answerLocally(question, [], site.assistant);
      return sources.length
        ? `${text}

From the files: ${sources.join(', ')}`
        : text;
    },
  );
  const output = el('pre', { class: 'terminal__output', role: 'log', 'aria-label': 'Output' });
  const prompt = el('span', {}, session.prompt());
  const input = el('input', {
    class: 'terminal__input',
    type: 'text',
    'data-focus': true,
    'aria-label': 'Command',
    autocapitalize: 'off',
    autocomplete: 'off',
    spellcheck: 'false',
  });
  const screen = el(
    'div',
    { class: 'terminal' },
    output,
    el('label', { class: 'terminal__line' }, prompt, input),
  );
  const history: string[] = [];
  let recalled = 0;

  const print = (text: string) => {
    output.textContent = `${output.textContent}${text}\n`.slice(-MAX_OUTPUT);
  };
  const submit = () => {
    const line = input.value;
    const result = session.run(line);
    if (line.trim()) history.push(line);
    recalled = history.length;
    input.value = '';
    if (result.clear) output.textContent = '';
    else print(`${prompt.textContent}${line}`);
    if (result.text !== undefined) print(`${result.text}\n`);
    prompt.textContent = session.prompt();
    screen.scrollTop = screen.scrollHeight;
    if (result.close) close();
    else if (result.open) open(result.open);
  };

  input.addEventListener('keydown', (event) => {
    if (event.isComposing) return;
    if (event.key === 'Enter') submit();
    else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      event.preventDefault();
      recalled = Math.max(
        0,
        Math.min(history.length, recalled + (event.key === 'ArrowUp' ? -1 : 1)),
      );
      input.value = history[recalled] ?? '';
    } else if (event.key === 'Tab' && !event.shiftKey) {
      const finished = session.complete(input.value);
      // With nothing to finish, Tab leaves the field as usual.
      if (finished === input.value) return;
      event.preventDefault();
      input.value = finished;
    }
  });
  // A click on the screen types there, unless it was selecting text to copy.
  screen.addEventListener('click', () => {
    if (!getSelection()?.toString()) input.focus();
  });

  print(`${site.name} [Version 0.98]\nType HELP for the commands.\n`);
  body.classList.add('frame__body--flush');
  body.append(screen);
  if (body.parentElement?.contains(document.activeElement)) input.focus();
};
