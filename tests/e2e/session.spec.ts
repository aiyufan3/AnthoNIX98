import { expect, test, type Page } from '@playwright/test';
import { site } from '../../site.config.ts';
import { story } from '../../story.config.ts';
import { frame } from './helpers.ts';

const word = (page: Page) => page.getByRole('textbox', { name: 'Wake word' });
const start = (page: Page) => page.getByRole('button', { name: 'Start', exact: true });

async function shutDown(page: Page, choice: 'Shut down' | 'Restart') {
  await start(page).click();
  await page.getByRole('menuitem', { name: 'Shut Down…' }).click();
  await page.getByRole('radio', { name: choice }).check();
  await page.getByRole('button', { name: 'OK' }).click();
}

test.beforeEach(async ({ page }) => {
  // Counts how often the page asks for sound.
  await page.addInitScript(() => {
    const Real = window.AudioContext;
    Object.assign(window, { sounds: 0 });
    window.AudioContext = class extends Real {
      constructor() {
        super();
        (window as unknown as { sounds: number }).sounds++;
      }
    };
  });
});
const sounds = (page: Page) =>
  page.evaluate(() => (window as unknown as { sounds: number }).sounds);

test('anyone can skip the start-up text and wake the desktop without the word', async ({
  page,
}, info) => {
  await page.goto('./');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(site.name);
  await page.keyboard.press('Space');
  await expect(word(page)).toBeFocused({ timeout: 700 });
  await expect(page.getByLabel('Starting')).toContainText('INCIDENT.118');
  await page.screenshot({ path: `test-results/screens/${info.project.name}-start-up.png` });
  expect(await sounds(page)).toBe(0);
  await page.keyboard.press('Enter');
  await expect(frame(page, 'about')).toBeVisible();
  expect(await sounds(page)).toBe(1);
});

test('the wake word is recognised', async ({ page }) => {
  await page.goto('./');
  await page.keyboard.press('Space');
  await word(page).fill(` ${story.wakeWord.toUpperCase()} `);
  await page.getByRole('button', { name: 'Wake' }).click();
  await expect(page.getByRole('status')).toHaveText(story.recognised);
  await expect(frame(page, 'about')).toBeVisible();
});

test('a link with ?wake opens the desktop at once', async ({ page }) => {
  await page.goto('./?wake');
  await expect(frame(page, 'about')).toBeVisible();
  await expect(word(page)).toHaveCount(0);
  expect(await sounds(page)).toBe(0);
});

test('shutting down covers the whole page, and any press starts again', async ({ page }, info) => {
  await page.goto('./?wake');
  await shutDown(page, 'Shut down');
  const asleep = page.getByLabel('Asleep');
  await expect(asleep).toContainText(story.asleep);
  expect(await asleep.boundingBox()).toEqual({ x: 0, y: 0, ...page.viewportSize() });
  await expect(page.locator('.bar')).toHaveCount(0);
  await page.screenshot({ path: `test-results/screens/${info.project.name}-asleep.png` });
  await page.mouse.click(100, 100);
  await expect(word(page)).toBeVisible();
});

test('the Start menu and a fresh desktop are there after every restart', async ({ page }) => {
  await page.goto('./?wake');
  for (let round = 0; round < 3; round++) {
    await shutDown(page, 'Restart');
    await expect(page.getByLabel('Starting')).toBeVisible();
    await page.keyboard.press('Space');
    await word(page).press('Enter');
    await expect(frame(page, 'about')).toBeVisible();
    await expect(page.locator('.bar')).toHaveCount(1);
    await start(page).click();
    await expect(page.getByRole('menuitem', { name: 'Terminal' })).toBeVisible();
    await page.keyboard.press('Escape');
  }
});

test('cancelling leaves every window where it was', async ({ page }) => {
  await page.goto('./?wake');
  for (const leave of ['Cancel', 'Escape']) {
    await start(page).click();
    await page.getByRole('menuitem', { name: 'Shut Down…' }).click();
    const dialog = page.getByRole('dialog', { name: `Shut Down ${site.name}` });
    await expect(dialog).toBeVisible();
    if (leave === 'Escape') await page.keyboard.press('Escape');
    else await dialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(dialog).toHaveCount(0);
    await expect(frame(page, 'about')).toBeVisible();
  }
});

test('with reduced motion the text is all there at once', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./');
  await expect(word(page)).toBeVisible({ timeout: 700 });
  await word(page).press('Enter');
  await expect(frame(page, 'about')).toBeVisible();
});

test('the story says it is fiction', async ({ page }, info) => {
  await page.goto('./?wake');
  await start(page).click();
  await page.getByRole('menuitem', { name: 'Story' }).click();
  await expect(frame(page, 'story')).toContainText(story.label);
  await page.screenshot({ path: `test-results/screens/${info.project.name}-story.png` });
});
