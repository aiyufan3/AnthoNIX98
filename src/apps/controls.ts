import type { WindowModule } from '../shell/app.ts';
import { el } from '../ui/element.ts';
import { createGauge } from '../ui/gauge.ts';

const group = (title: string, ...children: Node[]) =>
  el('fieldset', { class: 'group' }, el('legend', {}, title), ...children);

const choice = (type: 'checkbox' | 'radio', label: string, checked = false) =>
  el('label', { class: 'choice' }, el('input', { type, name: `sample-${type}`, checked }), label);

/** Every shared control in one place, to look at and to copy from. */
export const mount: WindowModule['mount'] = (body) => {
  const gauge = createGauge('Sample progress');
  let value = 40;
  gauge.set(value);
  const step = el('button', { type: 'button', class: 'button' }, 'Advance');
  step.addEventListener('click', () => gauge.set((value = value >= 100 ? 0 : value + 20)));
  const pressed = el(
    'button',
    { type: 'button', class: 'button', 'aria-pressed': 'true' },
    'Pressed',
  );
  pressed.addEventListener('click', () =>
    pressed.setAttribute('aria-pressed', String(pressed.getAttribute('aria-pressed') !== 'true')),
  );

  body.append(
    group(
      'Buttons',
      el(
        'div',
        { class: 'row' },
        step,
        pressed,
        el('button', { type: 'button', class: 'button', disabled: true }, 'Disabled'),
      ),
      gauge.element,
    ),
    group(
      'Fields',
      el('label', { class: 'field' }, 'Text', el('input', { type: 'text', value: 'README.TXT' })),
      el(
        'label',
        { class: 'field' },
        'List',
        el('select', {}, el('option', {}, '256 colours'), el('option', {}, '16 colours')),
      ),
    ),
    group(
      'Choices',
      choice('checkbox', 'Show the clock', true),
      choice('radio', 'Tile', true),
      choice('radio', 'Centre'),
    ),
    el('div', { class: 'well prose' }, el('small', {}, 'A sunken panel for longer text.')),
  );
};
