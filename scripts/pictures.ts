/**
 * Takes the pictures for the README and for shared links from the built site, and lists them in assets.json. Old
 * entries stay, because earlier pictures are still in the history. Run it with: npm run pictures
 */
import { mkdirSync } from 'node:fs';
import { chromium, type Page } from '@playwright/test';
import { preview } from 'vite';
import { site } from '../site.config.ts';
import { windows } from '../windows.config.ts';
import { listAsset } from './lib/assets.ts';
import { PICTURE } from './lib/page-tags.ts';

const server = await preview({ preview: { port: 4390, host: '127.0.0.1' }, logLevel: 'error' });
const browser = await chromium.launch();

/** Opens a window at a place, and says whether this site has it. */
async function open(page: Page, id: string, x: number, y: number): Promise<boolean> {
  if (!windows.some((window) => window.id === id)) return false;
  await page.locator(`[data-shortcut="${id}"]`).dblclick();
  const bar = page.locator(`[data-window="${id}"] .frame__title`);
  const at = await bar.boundingBox();
  if (!at) throw new Error(`${id} did not open`);
  await page.mouse.move(at.x + 40, at.y + 8);
  await page.mouse.down();
  await page.mouse.move(x + 40, y + 8, { steps: 4 });
  await page.mouse.up();
  return true;
}

/** Asks the suggestion at this place, or the first. A site without any keeps an empty conversation. */
async function ask(page: Page, place: number) {
  const { suggestions } = site.assistant;
  const question = suggestions[place] ?? suggestions[0];
  if (!question) return;
  await page.getByRole('button', { name: question, exact: true }).click();
  await page.locator('.chat__answer').waitFor();
}

/** A phone is touch, and twice as sharp, so its picture can be shown small and still be read. */
async function desktop(width: number, height: number, phone = false) {
  const context = await browser.newContext({
    viewport: { width, height },
    reducedMotion: 'reduce',
    ...(phone && { hasTouch: true, isMobile: true, deviceScaleFactor: 2 }),
  });
  // Nothing in a picture plays, so nothing may reach YouTube or Google.
  await context.route(
    (url) => /youtube|ytimg|googlevideo|google/.test(url.hostname),
    (route) => route.abort(),
  );
  const page = await context.newPage();
  await page.goto('http://127.0.0.1:4390/?wake');
  const mistake = page.locator('.broken');
  await page.locator('[data-shortcut]').first().or(mistake).waitFor();
  if (await mistake.count()) throw new Error(`The site cannot start. ${await mistake.innerText()}`);
  // Whatever opens by itself is in the way.
  const close = page.locator('.frame').getByRole('button', { name: 'Close', exact: true });
  while (await close.count()) await close.last().click();
  return page;
}

async function save(page: Page, path: string) {
  const picture = await page.screenshot({ path });
  listAsset(
    path,
    'Screenshot of this project, by scripts/pictures.ts',
    'MIT, apart from the name and any artwork of your own in it',
  );
  console.log(`${path}  ${Math.round(picture.length / 1024)} KB`);
}

try {
  mkdirSync('docs', { recursive: true });
  mkdirSync('public', { recursive: true });

  const readme = await desktop(1280, 760);
  // The music window as it opens, clear of the others: nothing is loaded from YouTube until Play is pressed.
  await open(readme, 'music', 806, 24);
  if (await open(readme, 'terminal', 110, 40)) {
    await readme.keyboard.type('dir programs');
    await readme.keyboard.press('Enter');
  }
  // Over the empty corner of the terminal only.
  if (await open(readme, 'assistant', 320, 270)) await ask(readme, 1);
  await readme.mouse.move(1200, 700);
  await save(readme, 'docs/screenshot.png');

  const card = await desktop(PICTURE.width, PICTURE.height);
  // The music window shows its readout, its keys and its fields above the note.
  await open(card, 'music', 300, 12);
  if (await open(card, 'assistant', 770, 90)) await ask(card, 0);
  // A window made for the picture alone, in letters that can be read on a small card.
  await card.evaluate(({ name, description }) => {
    const note = document.createElement('section');
    note.className = 'frame';
    note.toggleAttribute('data-active', true);
    Object.assign(note.style, { left: '110px', top: '250px', width: '570px', zIndex: '99' });
    const bar = document.createElement('header');
    bar.className = 'frame__bar';
    const title = document.createElement('h2');
    title.className = 'frame__title';
    title.textContent = 'README.TXT';
    bar.append(title);
    const body = document.createElement('div');
    body.className = 'frame__body';
    const big = document.createElement('div');
    big.textContent = name;
    big.style.cssText = 'font-size: 72px; font-weight: bold; line-height: 1.1; margin-bottom: 14px';
    const small = document.createElement('div');
    small.textContent = description;
    small.style.cssText = 'font-size: 26px; line-height: 1.35';
    body.append(big, small);
    note.append(bar, body);
    document.querySelector('.area')?.append(note);
  }, site);
  await card.mouse.move(1270, 560);
  await save(card, `public/${PICTURE.file}`);

  // On a phone the windows are the desktop's own: the music window floats over the icons, as it opens.
  const phone = await desktop(390, 844, true);
  if (windows.some((window) => window.id === 'music')) {
    await phone.locator('[data-shortcut="music"]').tap();
    await phone.locator('[data-window="music"] .music__readout').waitFor();
  }
  await save(phone, 'docs/phone.png');
} finally {
  await browser.close();
  await server.close();
}
