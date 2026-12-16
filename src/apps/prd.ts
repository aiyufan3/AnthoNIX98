import { assistant } from '../assistant/current.ts';
import { asMarkdown, LIMITS, problemsWith, SECTIONS, type Idea } from '../prd/draft.ts';
import { writeDraft, type Written } from '../prd/write.ts';
import type { AppModule } from '../shell/app.ts';
import { copyButton } from '../ui/copy.ts';
import { el } from '../ui/element.ts';

const FIELDS: readonly (readonly [keyof Idea, string, string])[] = [
  ['idea', 'Product idea', 'What is it, and what does it let people do?'],
  ['user', 'Target user', 'Who is it for?'],
  ['context', 'Context (optional)', 'Why now? What is there already?'],
  ['limits', 'Limits (optional)', 'Time, money or technology, such as "6 weeks"'],
];

export const mount: AppModule['mount'] = (body, { signal }) => {
  const errors = new Map<keyof Idea, HTMLElement>();
  const inputs = new Map<keyof Idea, HTMLInputElement | HTMLTextAreaElement>();
  const form = el('form', { class: 'prd', novalidate: true });
  for (const [key, label, hint] of FIELDS) {
    const attributes = {
      id: `prd-${key}`,
      placeholder: hint,
      maxlength: LIMITS[key],
      'aria-describedby': `prd-${key}-error`,
    };
    const input =
      key === 'idea'
        ? el('textarea', { ...attributes, rows: 3 })
        : el('input', { ...attributes, type: 'text' });
    const error = el('span', { id: `prd-${key}-error`, class: 'field__error', role: 'alert' });
    input.addEventListener('input', () => (error.textContent = ''));
    inputs.set(key, input);
    errors.set(key, error);
    form.append(el('div', { class: 'field' }, el('label', { for: input.id }, label), input, error));
  }
  const submit = el('button', { type: 'submit', class: 'button' }, 'Write the draft');
  form.append(el('div', { class: 'row' }, submit));

  // The form is only hidden behind the draft, so nothing typed is ever lost.
  const result = el('div', { hidden: true, tabindex: '-1' });
  const show = ({ draft, by, fellBack }: Written) => {
    const back = el('button', { type: 'button', class: 'button' }, 'Change the idea');
    back.addEventListener('click', () => {
      result.hidden = true;
      form.hidden = false;
      inputs.get('idea')?.focus();
    });
    result.replaceChildren(
      el(
        'article',
        { class: 'well prose' },
        el('h2', {}, draft.name),
        el(
          'p',
          {},
          el(
            'small',
            {},
            by === 'model'
              ? 'Drafted by a model. Check it before you share it.'
              : `${fellBack ? 'The model could not be reached. ' : ''}Drafted by simple rules. A starting point, not a plan.`,
          ),
        ),
        ...SECTIONS.flatMap(([key, title]) => {
          const value = draft[key];
          const content =
            typeof value === 'string'
              ? el('p', {}, value)
              : el('ul', {}, ...value.map((line) => el('li', {}, line)));
          return [el('h3', {}, title), content];
        }),
      ),
      el(
        'div',
        { class: 'row prd__buttons' },
        back,
        copyButton('Copy as Markdown', () => asMarkdown(draft)),
      ),
    );
    form.hidden = true;
    result.hidden = false;
    result.focus();
    body.scrollTop = 0;
  };

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (submit.disabled) return;
    const value = (key: keyof Idea) => inputs.get(key)?.value ?? '';
    const idea: Idea = {
      idea: value('idea'),
      user: value('user'),
      context: value('context'),
      limits: value('limits'),
    };
    const problems = problemsWith(idea);
    for (const [key, error] of errors) error.textContent = problems[key] ?? '';
    const wrong = (Object.keys(problems) as (keyof Idea)[])[0];
    if (wrong) return inputs.get(wrong)?.focus();
    submit.disabled = true;
    submit.textContent = 'Writing…';
    const written = await writeDraft(idea, assistant.proxy, signal);
    submit.disabled = false;
    submit.textContent = 'Write the draft';
    if (!signal.aborted) show(written);
  });

  body.append(form, result);
};
