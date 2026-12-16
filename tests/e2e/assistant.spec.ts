import { expect, test, type Page } from '@playwright/test';
import { site } from '../../site.config.ts';
import { frame, shortcut } from './helpers.ts';

const { assistant } = site;
const openWindow = async (page: Page, id: string) => {
  await shortcut(page, id).focus();
  await page.keyboard.press('Enter');
  await expect(frame(page, id)).toBeVisible();
};
const question = (page: Page) => page.getByRole('textbox', { name: 'Question' });
const log = (page: Page) => page.getByRole('log', { name: 'Conversation' });

test.beforeEach(async ({ page }) => {
  await page.goto('./?wake');
  await expect(frame(page, 'about')).toBeVisible();
});

test('answers from the facts, names its source and opens the window about it', async ({
  page,
}, info) => {
  await openWindow(page, 'assistant');
  await expect(question(page)).toBeFocused();
  await page.getByRole('button', { name: 'Tell me about Tidebook' }).click();
  await expect(log(page).locator('li')).toHaveCount(3);
  await expect(log(page)).toContainText('From the files: Tidebook');
  await question(page).fill('is the story true <b>really</b>?');
  await page.keyboard.press('Enter');
  await expect(log(page)).toContainText('The story is fiction.');
  await expect(log(page).locator('b')).toHaveCount(0);
  await expect(log(page).locator('.unseen')).toHaveCount(0);
  await page.screenshot({ path: `test-results/screens/${info.project.name}-assistant.png` });
  await log(page).getByRole('button', { name: 'Show me' }).click();
  await expect(frame(page, 'story')).toBeVisible();
});

test('says so when the answer is not in the files', async ({ page }) => {
  await openWindow(page, 'assistant');
  await question(page).fill('What is the capital of France?');
  await page.keyboard.press('Enter');
  await expect(log(page)).toContainText(assistant.unknown);
  await expect(log(page)).not.toContainText('From the files');
});

test('a screen reader gets an answer once, and a press shows it all', async ({ page }) => {
  await openWindow(page, 'assistant');
  await page.getByRole('button', { name: 'What does Anthony do?' }).click();
  const text = log(page).locator('.chat__answer .prose');
  await expect(text).toHaveAttribute('aria-hidden', 'true');
  await expect(log(page).locator('.spoken')).toContainText('makes maps');
  await text.click();
  await expect(text).not.toHaveAttribute('aria-hidden');
  await expect(log(page).locator('.spoken')).toHaveCount(0);
  await expect(text).toContainText('put in your own facts.');
});

test('closing the window while an answer is being typed leaves nothing behind', async ({
  page,
}) => {
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  await openWindow(page, 'assistant');
  await page.getByRole('button', { name: 'What does Anthony do?' }).click();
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
  await page.getByRole('button', { name: 'What does Anthony do?' }).click();
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  await page.getByRole('menuitem', { name: 'PRD Writer' }).click();
  const idea = frame(page, 'prd').getByLabel('Product idea');
  await idea.fill('Half an idea');
  await expect(log(page).locator('.unseen')).toHaveCount(0);
  await expect(idea).toHaveValue('Half an idea');
});
