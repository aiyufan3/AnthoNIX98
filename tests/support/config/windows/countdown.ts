import { defineWindow, el } from '../../../../src/public.ts';

export const countdown = defineWindow({
  id: 'countdown',
  title: 'Countdown',
  icon: 'clock',
  size: { width: 320, height: 200 },
  mount(body, { signal, close }) {
    const left = el('p', { role: 'timer' });
    const show = () => {
      const newYear = new Date(new Date().getFullYear() + 1, 0, 1);
      const hours = Math.ceil((newYear.getTime() - Date.now()) / 3_600_000);
      left.textContent = `${hours} hours until the new year.`;
    };
    show();
    const timer = setInterval(show, 1000);
    signal.addEventListener('abort', () => clearInterval(timer));

    const done = el('button', { type: 'button', class: 'button' }, 'Close');
    done.addEventListener('click', close);
    body.append(el('div', { class: 'prose' }, el('h2', {}, 'Countdown'), left, done));
  },
});
