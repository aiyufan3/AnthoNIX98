import { expect, test } from '@playwright/test';
import { box, control, frame } from './helpers.ts';
import {
  digits,
  display,
  field,
  key,
  music,
  number,
  openMusic,
  panes,
  received,
  slider,
  start,
  status,
  title,
} from './music-helpers.ts';

test('a paused time blinks for at most 5 seconds, and not at all with less motion', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openMusic(page);
  await start(page);
  await key(page, 'Pause').click();
  await expect(status(page)).toHaveText('Paused');
  const moving = () => digits(page).evaluate((node) => node.getAnimations().length);
  expect(await moving()).toBe(0);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await key(page, 'Play').click();
  await expect(status(page)).not.toHaveText('Paused');
  await key(page, 'Pause').click();
  await expect(status(page)).toHaveText('Paused');
  expect(await moving()).toBe(1);
  await expect.poll(moving, { timeout: 5500, intervals: [100] }).toBe(0);
});

test('a quick drag of Volume sends at most one volume every 150 ms, and always the last', async ({
  page,
}) => {
  await openMusic(page);
  await start(page);
  const volume = slider(page, 'Volume');
  await expect(volume).toHaveValue('80');
  await volume.evaluate((node) => {
    const moves = { count: 0 };
    Object.assign(window, { moves });
    node.addEventListener('input', () => (moves.count += 1));
  });
  const { x, y, width, height } = await box(volume);
  const at = (value: number) => x + 6 + ((width - 12) * value) / 100;
  const began = Date.now();
  await page.mouse.move(at(80), y + height / 2);
  await page.mouse.down();
  await page.mouse.move(at(20), y + height / 2, { steps: 12 });
  await page.mouse.up();
  const took = Date.now() - began;
  const volumes = async () =>
    (await received(page)).filter(({ func }) => func === 'setVolume').map(({ args }) => args[0]);
  const final = Number(await volume.inputValue());
  expect(final).toBeLessThan(40);
  await expect.poll(async () => (await volumes()).at(-1)).toBe(final);
  const moves = await page.evaluate(
    () => (window as unknown as { moves: { count: number } }).moves,
  );
  const sent = (await volumes()).length;
  expect(moves.count).toBeGreaterThan(4);
  expect(sent).toBeLessThan(moves.count);
  expect(sent).toBeLessThanOrEqual(2 + Math.floor(took / 150));
});

test('the window opens at about 320 by 300, a menu bar over a black readout beside the keys', async ({
  page,
}) => {
  await openMusic(page);
  const window = await box(frame(page, 'music'));
  expect(Math.round(window.width)).toBe(320);
  expect(window.height).toBeGreaterThanOrEqual(290);
  expect(window.height).toBeLessThanOrEqual(330);
  const [bar, readout, play, pause, previous] = await Promise.all(
    [
      music(page).getByRole('menubar'),
      music(page).locator('.music__readout'),
      key(page, 'Play'),
      key(page, 'Pause'),
      key(page, 'Previous Track'),
    ].map(box),
  );
  expect(readout!.y).toBeGreaterThan(bar!.y + bar!.height - 1);
  // Play is as wide as three keys, and the second row starts under it.
  expect(play!.width).toBeGreaterThanOrEqual(pause!.width * 2.5);
  expect(Math.round(previous!.x)).toBe(Math.round(play!.x));
  expect(previous!.y).toBeGreaterThan(play!.y + play!.height);
  // The readout is as tall as the two rows of keys.
  expect(Math.abs(readout!.height - (previous!.y + previous!.height - play!.y))).toBeLessThan(2);
});

test('the readout is green on black in a plain sans-serif, lit for reports and softer for what is not', async ({
  page,
}) => {
  await openMusic(page, { hold: true });
  const look = (part: ReturnType<typeof digits>) =>
    part.evaluate((node) => {
      const style = getComputedStyle(node);
      const back = getComputedStyle(node.closest('.music__readout')!).backgroundColor;
      return [style.color, back, style.fontFamily, style.fontSize];
    });
  const lit = ['rgb(0, 255, 0)', 'rgb(0, 0, 0)', 'Arial, Helvetica, sans-serif', '24px'];
  const soft = ['rgb(0, 192, 0)', ...lit.slice(1)];
  expect(await look(number(page))).toEqual(lit);
  expect(await look(digits(page))).toEqual(lit);
  // One group, which a screen reader hears as one: the readout and its time in words.
  await expect(display(page).getByRole('timer')).toHaveText('Song 1 of 4, stopped');
  // Loading, and the player has said only where it is: the time is its word, the song not yet.
  await key(page, 'Play').click();
  await expect(status(page)).toHaveText(/^Loading/);
  await expect(number(page)).toHaveAttribute('data-soft', '');
  expect(await look(number(page))).toEqual(soft);
  await expect(digits(page)).not.toHaveAttribute('data-soft');
  expect(await look(digits(page))).toEqual(lit);
  await expect(field(page, 'Title')).toHaveValue(title);
  await expect(panes(page)).toHaveCount(2);
});

test('a large window keeps the deck at the top, stretches the fields and doubles the readout', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  await openMusic(page);
  await start(page);
  const size = () => digits(page).evaluate((node) => node.getBoundingClientRect().height);
  const small = await size();
  await control(music(page), 'Maximise').click();
  await expect
    .poll(async () => (await box(music(page).locator('.music__deck'))).width)
    .toBeGreaterThan(990);
  await expect.poll(size).toBeGreaterThan(small * 1.8);
  const [deck, readout, keys, artist, status, bar] = await Promise.all(
    [
      '.music__deck',
      '.music__readout',
      '.music__keys',
      '#music-artist',
      '.music__panes',
      '.frame__body',
    ].map((part) => box(frame(page, 'music').locator(part))),
  );
  expect(readout!.y - deck!.y).toBeLessThan(12);
  expect(keys!.x).toBeGreaterThan(readout!.x + readout!.width - 1);
  expect(artist!.width).toBeGreaterThan(deck!.width - 120);
  // The status bar stays at the foot of the window.
  expect(Math.abs(status!.y + status!.height - (bar!.y + bar!.height))).toBeLessThan(2);
  for (const part of ['.frame__body', '.music__deck']) {
    const spare = await frame(page, 'music')
      .locator(part)
      .evaluate((node) => node.clientHeight - node.scrollHeight);
    expect(spare, part).toBeGreaterThanOrEqual(0);
  }
});
