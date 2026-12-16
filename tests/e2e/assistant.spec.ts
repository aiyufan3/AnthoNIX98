import { expect, test, type Page } from '@playwright/test';
import { site } from '../../site.config.ts';
import { answerLocally } from '../../src/assistant/answer.ts';
import { readBlocks } from '../../src/assistant/blocks.ts';
import { frame, shortcut } from './helpers.ts';

const { assistant } = site;
const [suggestion = ''] = assistant.suggestions;
const expected = answerLocally(suggestion, [], assistant);
const block = readBlocks(expected.text)[0];
const opening = block && 'text' in block ? block.text : '';
const openWindow = async (page: Page, id: string) => {
  await shortcut(page, id).focus();
  await page.keyboard.press('Enter');
  await expect(frame(page, id)).toBeVisible();
};
const question = (page: Page) => page.getByRole('textbox', { name: 'Question' });
const log = (page: Page) => page.getByRole('log', { name: 'Conversation' });

test.beforeEach(async ({ page }) => {
  // A proxy named in site.config.ts is never really asked.
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, (route) => route.abort());
  await page.goto('./?wake');
  await expect(frame(page, 'about')).toBeVisible();
});

test('answers from the facts, names its source and never renders markup', async ({
  page,
}, info) => {
  await openWindow(page, 'assistant');
  await expect(question(page)).toBeFocused();
  await page.getByRole('button', { name: suggestion, exact: true }).click();
  await expect(log(page)).toContainText(opening);
  await expect(log(page)).toContainText(`From the files: ${expected.sources[0]}`);
  await question(page).fill(`${suggestion} <b>zzqx</b>`);
  await page.keyboard.press('Enter');
  await expect(log(page).locator('.chat__answer')).toHaveCount(2);
  await expect(log(page).locator('b')).toHaveCount(0);
  await expect(log(page).locator('.unseen')).toHaveCount(0);
  await page.screenshot({ path: `test-results/screens/${info.project.name}-assistant.png` });
});

test('offers the window a fact names', async ({ page }) => {
  const fact = assistant.facts.find(({ window, title }) => window && window !== 'about' && title);
  if (!fact?.window) return;
  await openWindow(page, 'assistant');
  await question(page).fill(fact.title);
  await page.keyboard.press('Enter');
  await log(page).getByRole('button', { name: 'Show me' }).click();
  await expect(frame(page, fact.window)).toBeVisible();
});

test('says so when the answer is not in the files', async ({ page }) => {
  await openWindow(page, 'assistant');
  await question(page).fill('zzqx vvrk?');
  await page.keyboard.press('Enter');
  await expect(log(page)).toContainText(assistant.unknown);
  await expect(log(page)).not.toContainText('From the files');
});

test('a screen reader gets an answer once, and a press shows it all', async ({ page }) => {
  await openWindow(page, 'assistant');
  await page.getByRole('button', { name: suggestion, exact: true }).click();
  const text = log(page).locator('.chat__answer .prose');
  await expect(text).toHaveAttribute('aria-hidden', 'true');
  await expect(log(page).locator('.spoken')).toContainText(opening);
  await text.click();
  // At once: left alone, the typing would take longer than this.
  await expect(text).not.toHaveAttribute('aria-hidden', /.*/, { timeout: 250 });
  await expect(log(page).locator('.spoken')).toHaveCount(0);
  await expect(text).toContainText(opening);
});

test('closing the window while an answer is being typed leaves nothing behind', async ({
  page,
}) => {
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  await openWindow(page, 'assistant');
  await page.getByRole('button', { name: suggestion, exact: true }).click();
  await frame(page, 'assistant').getByRole('button', { name: 'Close' }).click();
  await openWindow(page, 'assistant');
  await expect(log(page).locator('.chat__question')).toHaveCount(0);
  expect(problems).toEqual([]);
});

test('a draft keeps what was typed, quotes and all', async ({ page }, info) => {
  await openWindow(page, 'prd');
  const prd = frame(page, 'prd');
  const user = 'crews who say "cast off" <now>';
  await prd.getByRole('button', { name: 'Write the draft' }).click();
  await expect(prd.getByLabel('Product idea')).toBeFocused();
  await expect(prd.getByText('at least 10 characters')).toBeVisible();
  await prd.getByLabel('Product idea').fill('An app that helps crews plan and track the tides');
  await prd.getByLabel('Target user').fill(user);
  await prd.getByLabel('Limits').fill('6 weeks');
  await prd.getByRole('button', { name: 'Write the draft' }).click();
  await expect(prd.getByRole('heading', { name: 'Rollout' })).toBeVisible();
  await expect(prd).toContainText('cast off');
  await page.screenshot({ path: `test-results/screens/${info.project.name}-prd.png` });
  await prd.getByRole('button', { name: 'Change the idea' }).click();
  await expect(prd.getByLabel('Target user')).toHaveValue(user);
});

test('using the assistant never touches a half-written idea', async ({ page }) => {
  await openWindow(page, 'assistant');
  await page.getByRole('button', { name: suggestion, exact: true }).click();
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  await page.getByRole('menuitem', { name: 'PRD Writer' }).click();
  const idea = frame(page, 'prd').getByLabel('Product idea');
  await idea.fill('Half an idea');
  await expect(log(page).locator('.unseen')).toHaveCount(0);
  await expect(idea).toHaveValue('Half an idea');
});

test('with reduced motion an answer is there at once', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openWindow(page, 'assistant');
  await page.getByRole('button', { name: suggestion, exact: true }).click();
  await expect(log(page).locator('.chat__answer')).toBeVisible();
  await expect(log(page).locator('.unseen, .spoken')).toHaveCount(0, { timeout: 100 });
});

test('Copy says whether it worked', async ({ page }) => {
  await page.evaluate(() => {
    let fail = false;
    const writeText = async (text: string) => {
      if (fail) throw new Error('refused');
      fail = true;
      Object.assign(window, { copied: text });
    };
    Object.defineProperty(navigator, 'clipboard', { value: { writeText } });
  });
  await openWindow(page, 'assistant');
  await page.getByRole('button', { name: suggestion, exact: true }).click();
  const copy = log(page).locator('.row button').first();
  await copy.click();
  await expect(copy).toHaveText('Copied');
  expect(await page.evaluate(() => (window as unknown as { copied: string }).copied)).toBe(
    expected.text,
  );
  await expect(copy).toHaveText('Copy');
  await copy.click();
  await expect(copy).toHaveText('Could not copy');
});
