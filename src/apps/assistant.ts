import {
  answer,
  assistant,
  createConversation,
  MAX_QUESTION,
  sources,
  withArchive,
  type Answer,
  type Entry,
} from '../ai/index.ts';
import { loadArchive } from '../archive/archive.ts';
import type { WindowContext, WindowModule } from '../shell/app.ts';
import { renderBlocks } from '../ui/blocks.ts';
import { copyButton } from '../ui/copy.ts';
import { el } from '../ui/element.ts';
import { windows as shown } from '../../windows.config.ts';
import { typeOut } from '../ui/typing.ts';

/** Where an answer came from, in a line under it. */
function sourceLine({ from, sources: facts, source, missed = [] }: Answer): string {
  const parts = [];
  if (from === 'source' && !facts.length) parts.push(`${source}, not backed by the files`);
  else if (from === 'source') parts.push(`${source}, from the files: ${facts.join(', ')}`);
  else if (facts.length) parts.push(`From the files: ${facts.join(', ')}`);
  if (missed.length) parts.push(`${missed.join(', ')} could not be reached`);
  return parts.join('. ');
}

export const mount: WindowModule['mount'] = (body, { open, signal }: WindowContext) => {
  // What the weekly job found joins the facts.
  const config = loadArchive(signal).then(withArchive);
  const log = el('div', { class: 'chat__log', role: 'log', 'aria-label': 'Conversation' });
  const input = el('input', {
    type: 'text',
    'aria-label': 'Question',
    maxlength: MAX_QUESTION,
    autocomplete: 'off',
    'data-focus': true,
  });
  const send = el('button', { type: 'submit', class: 'button' }, 'Ask');
  const form = el('form', { class: 'chat__form field' }, input, send);
  const suggestions = el('div', { class: 'row chat__suggestions' });

  let facts = assistant.facts;
  void config.then((found) => (facts = found.facts));
  const known = new Set(shown.map(({ id }) => id));
  const buttonsFor = (given: Answer) => {
    const about = facts.filter(({ title }) => given.sources.includes(title));
    const windows = new Set(
      about.flatMap(({ window }) => (window && known.has(window) ? window : [])),
    );
    return [
      copyButton('Copy', () => given.text),
      ...[...windows].map((id) => {
        const button = el('button', { type: 'button', class: 'button' }, 'Show me');
        button.addEventListener('click', () => open(id));
        return button;
      }),
    ];
  };

  const answerNode = (given: Answer) => {
    const text = el('div', { class: 'prose' }, ...renderBlocks(given.text));
    const line = sourceLine(given);
    const node = el(
      'div',
      { class: 'well chat__answer' },
      text,
      ...(line ? [el('p', { class: 'chat__source' }, line)] : []),
      el('div', { class: 'row' }, ...buttonsFor(given)),
    );
    return { node, text };
  };

  // Each entry is drawn once and its answer once, so a new one never disturbs what is already there.
  const drawn: { waiting?: HTMLElement }[] = [];
  const draw = (entry: Entry, i: number) => {
    let row = drawn[i];
    if (!row) {
      row = { waiting: el('p', { class: 'chat__waiting' }, 'Looking…') };
      drawn[i] = row;
      log.append(el('p', { class: 'chat__question' }, entry.question), row.waiting ?? '');
      log.scrollTop = log.scrollHeight;
    }
    if (!entry.answer || !row.waiting) return;
    const { node, text } = answerNode(entry.answer);
    row.waiting.replaceWith(node);
    delete row.waiting;
    node.scrollIntoView({ block: 'nearest' });
    void typeOut(text, signal);
  };

  const conversation = createConversation(
    async (question, before) => answer(question, before, await config, signal, sources),
    () => {
      if (signal.aborted) return;
      conversation.entries().forEach(draw);
      send.disabled = conversation.busy();
      for (const button of suggestions.querySelectorAll('button')) button.disabled = send.disabled;
    },
  );

  for (const question of assistant.suggestions) {
    const button = el('button', { type: 'button', class: 'button' }, question);
    button.addEventListener('click', () => {
      void conversation.ask(question);
      input.focus();
    });
    suggestions.append(button);
  }
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const question = input.value;
    // What was typed while an answer is on its way stays in the field.
    if (conversation.busy() || !question.trim()) return;
    input.value = '';
    void conversation.ask(question);
  });

  log.append(el('p', { class: 'chat__greeting' }, assistant.greeting));
  body.classList.add('frame__body--flush');
  body.append(el('div', { class: 'chat' }, log, suggestions, form));
  if (body.parentElement?.contains(document.activeElement)) input.focus();
};
