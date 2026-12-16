import { el } from './element.ts';

/** A segmented progress bar, 0 to 100. */
export function createGauge(label: string) {
  const fill = el('div', { class: 'gauge__fill' });
  const element = el(
    'div',
    {
      class: 'gauge',
      role: 'progressbar',
      'aria-label': label,
      'aria-valuemin': 0,
      'aria-valuemax': 100,
    },
    fill,
  );
  const set = (value: number) => {
    const shown = Math.round(Math.max(0, Math.min(100, value)));
    element.setAttribute('aria-valuenow', String(shown));
    element.style.setProperty('--gauge-value', String(shown));
  };
  set(0);
  return { element, set };
}
