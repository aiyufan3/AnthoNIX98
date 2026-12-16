/**
 * Takes the pictures for the README and for shared links from the built site, and lists them in assets.json. Old
 * entries stay, because earlier pictures are still in the history. Run it with: npm run pictures
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { chromium, type Page } from '@playwright/test';
import { preview } from 'vite';
import { site } from '../site.config.ts';
import { sha256, type Asset } from './lib/rules.ts';
import { PICTURE } from './lib/page-tags.ts';

const server = await preview({ preview: { port: 4390, host: '127.0.0.1' }, logLevel: 'error' });
const browser = await chromium.launch();

async function open(page: Page, id: string, x: number, y: number) {
  await page.locator(`[data-shortcut="${id}"]`).dblclick();
  const bar = page.locator(`[data-window="${id}"] .frame__title`);
  const at = await bar.boundingBox();
  if (!at) throw new Error(`${id} did not open`);
  await page.mouse.move(at.x + 40, at.y + 8);
  await page.mouse.down();
  await page.mouse.move(x + 40, y + 8, { steps: 4 });
  await page.mouse.up();
}

/** Asks the suggestion at this place, or the first. A site without any keeps an empty conversation. */
async function ask(page: Page, place: number) {
  const { suggestions } = site.assistant;
  const question = suggestions[place] ?? suggestions[0];
  if (!question) return;
  await page.getByRole('button', { name: question, exact: true }).click();
  await page.locator('.chat__answer').waitFor();
}

async function desktop(width: number, height: number) {
  const context = await browser.newContext({
    viewport: { width, height },
    reducedMotion: 'reduce',
  });
  const page = await context.newPage();
  await page.goto('http://127.0.0.1:4390/?wake');
  await page.locator('[data-window="about"] .frame__button').last().click();
  return page;
}

async function save(page: Page, path: string, about: string) {
  const picture = await page.screenshot({ path });
  const manifest = JSON.parse(readFileSync('assets.json', 'utf8')) as { assets: Asset[] };
  const hash = sha256(picture);
  if (!manifest.assets.some((asset) => asset.sha256 === hash))
    manifest.assets.push({
      path,
      sha256: hash,
      origin: about,
      license: 'All rights reserved, see README',
    });
  writeFileSync('assets.json', `${JSON.stringify(manifest, null, 2)}\n`);
  console.log(`${path}  ${Math.round(picture.length / 1024)} KB`);
}

try {
  mkdirSync('docs', { recursive: true });
  mkdirSync('public', { recursive: true });

  const readme = await desktop(1280, 760);
  await open(readme, 'terminal', 150, 60);
  await readme.keyboard.type('dir programs');
  await readme.keyboard.press('Enter');
  await open(readme, 'assistant', 560, 230);
  await ask(readme, 1);
  await readme.mouse.move(1200, 700);
  await save(readme, 'docs/screenshot.png', 'Screenshot of this project, by scripts/pictures.ts');

  const card = await desktop(PICTURE.width, PICTURE.height);
  await open(card, 'assistant', 730, 90);
  await ask(card, 0);
  // A window made for the picture alone, in letters that can be read on a small card.
  await card.evaluate(({ name, description }) => {
    const note = document.createElement('section');
    note.className = 'frame';
    note.toggleAttribute('data-active', true);
    Object.assign(note.style, { left: '130px', top: '150px', width: '570px', zIndex: '99' });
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
  await save(card, `public/${PICTURE.file}`, 'Screenshot of this project, by scripts/pictures.ts');
} finally {
  await browser.close();
  await server.close();
}
