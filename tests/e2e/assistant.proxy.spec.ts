import { expect, test, type Page, type Route } from '@playwright/test';
import { site } from '../../site.config.ts';
import { answerLocally } from '../../src/assistant/answer.ts';
import { draftFrom } from '../../src/prd/draft.ts';
import { proxyUrl } from '../../playwright.config.ts';
import { completion, startProxy } from '../support/worker.ts';
import { frame, shortcut } from './helpers.ts';

const { assistant } = site;
const [suggestion = ''] = assistant.suggestions;
const [source] = answerLocally(suggestion, [], assistant).sources;
const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
const question = (page: Page) => page.getByRole('textbox', { name: 'Question' });
const log = (page: Page) => page.getByRole('log', { name: 'Conversation' });
const askFor = async (page: Page, text: string) => {
  await question(page).fill(text);
  await page.keyboard.press('Enter');
};

async function open(page: Page, id: string, answer: (route: Route) => unknown) {
  await page.route(`${proxyUrl}/**`, (route) =>
    route.request().method() === 'OPTIONS' ? route.fulfill({ headers }) : answer(route),
  );
  await page.goto('./?wake');
  await expect(frame(page, 'about')).toBeVisible();
  await shortcut(page, id).focus();
  await page.keyboard.press('Enter');
  await expect(frame(page, id)).toBeVisible();
}
const reply = (text: string, sources: string[] = []) => ({ headers, json: { text, sources } });

test('shows what a model said, and marks what the files do not back', async ({ page }) => {
  await open(page, 'assistant', (route) => {
    const { turns } = route.request().postDataJSON() as { turns: { text: string }[] };
    const backed = turns.at(-1)?.text === 'one';
    return route.fulfill(
      backed ? reply('Backed <i>x</i>', [source ?? '']) : reply('[link](javascript:alert(1))'),
    );
  });
  await askFor(page, 'one');
  await expect(log(page)).toContainText('Backed <i>x</i>');
  await expect(log(page)).toContainText(`From the files: ${source}`);
  await expect(log(page)).not.toContainText('Not backed');
  await askFor(page, 'two');
  await expect(log(page)).toContainText('Not backed by the files');
  await expect(log(page).locator('i, a')).toHaveCount(0);
});

test('a failing proxy is replaced by the files, is mentioned, and is not sent on', async ({
  page,
}) => {
  const sent: unknown[] = [];
  await open(page, 'assistant', (route) => {
    sent.push(route.request().postDataJSON());
    return route.fulfill({ status: 500, headers, body: 'no' });
  });
  await askFor(page, suggestion);
  await expect(log(page)).toContainText(`From the files: ${source}`);
  await expect(log(page)).toContainText('The model could not be reached');
  await askFor(page, 'again');
  await expect.poll(() => sent.length).toBe(2);
  expect(sent[1]).toEqual({
    turns: [
      { role: 'user', text: suggestion },
      { role: 'user', text: 'again' },
    ],
  });
});

test('what is typed while waiting stays, and nothing else is sent', async ({ page }) => {
  let release = () => {};
  let calls = 0;
  await open(page, 'assistant', async (route) => {
    calls += 1;
    await new Promise<void>((resolve) => (release = resolve));
    await route.fulfill(reply('done'));
  });
  await askFor(page, 'first');
  await expect(log(page)).toContainText('Looking…');
  await question(page).fill('my next question');
  await page.keyboard.press('Enter');
  await expect(question(page)).toHaveValue('my next question');
  await expect(page.getByRole('button', { name: suggestion, exact: true })).toBeDisabled();
  release();
  await expect(log(page)).toContainText('done');
  await expect(question(page)).toHaveValue('my next question');
  expect(calls).toBe(1);
});

test('closing the window cancels the question', async ({ page }) => {
  await open(page, 'assistant', () => undefined);
  const cancelled = page.waitForEvent('requestfailed', { timeout: 5000 });
  const asked = page.waitForRequest(`${proxyUrl}/ask`);
  await askFor(page, 'first');
  await asked;
  await frame(page, 'assistant').getByRole('button', { name: 'Close' }).click();
  expect((await cancelled).url()).toBe(`${proxyUrl}/ask`);
});

test('a draft comes from the model, or from the rules with a word about it', async ({ page }) => {
  const idea = { idea: 'A budgeting app', user: 'students', context: '', limits: '' };
  let works = true;
  await open(page, 'prd', (route) =>
    route.fulfill(
      works
        ? { headers, json: { ...draftFrom(idea), name: 'From the model' } }
        : { status: 503, headers, json: { error: 'budget' } },
    ),
  );
  const prd = frame(page, 'prd');
  await prd.getByLabel('Product idea').fill(idea.idea);
  await prd.getByLabel('Target user').fill(idea.user);
  await prd.getByRole('button', { name: 'Write the draft' }).click();
  await expect(prd.getByRole('heading', { name: 'From the model' })).toBeVisible();
  works = false;
  await prd.getByRole('button', { name: 'Change the idea' }).click();
  await prd.getByRole('button', { name: 'Write the draft' }).click();
  await expect(prd).toContainText('The model could not be reached. Drafted by simple rules.');
});

test('the real proxy answers this site, and a browser keeps other sites out', async ({
  page,
  baseURL,
}) => {
  const proxy = await startProxy(
    () => completion({ text: 'Straight from the worker', sources: [] }),
    { ALLOWED_ORIGINS: new URL(baseURL ?? '').origin },
    { port: Number(new URL(proxyUrl).port) },
  );
  try {
    await page.goto('./?wake');
    await expect(frame(page, 'about')).toBeVisible();
    await shortcut(page, 'assistant').focus();
    await page.keyboard.press('Enter');
    await askFor(page, 'hello there');
    await expect(log(page)).toContainText('Straight from the worker');

    // The same site under another name is another site.
    await page.goto((baseURL ?? '').replace('127.0.0.1', 'localhost') + '?wake');
    await expect(frame(page, 'about')).toBeVisible();
    await shortcut(page, 'assistant').focus();
    await page.keyboard.press('Enter');
    await askFor(page, suggestion);
    await expect(log(page)).toContainText('The model could not be reached');
  } finally {
    await proxy.stop();
  }
});
