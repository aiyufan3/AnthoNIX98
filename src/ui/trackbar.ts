import { el } from './element.ts';

interface Range {
  readonly min: number;
  readonly max: number;
  readonly step: number;
}

/** A slider with a name. `show` moves it without firing its events, and says in words where it is. */
export function createTrackbar(label: string, { min, max, step }: Range) {
  const element = el('input', {
    type: 'range',
    class: 'trackbar',
    'aria-label': label,
    min,
    max,
    step,
    value: min,
  });
  const show = (value: number, top: number, text: string) => {
    if (element.max !== String(top)) element.max = String(top);
    if (element.valueAsNumber !== value) element.value = String(value);
    if (element.getAttribute('aria-valuetext') !== text)
      element.setAttribute('aria-valuetext', text);
  };
  return { element, show };
}
