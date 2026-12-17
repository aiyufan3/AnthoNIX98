import { expect, test, type Page, type Route } from '@playwright/test';
import { answersUrl } from '../../playwright.config.ts';
import { answerLocally } from '../../src/ai/answer.ts';
import { site } from '../support/config/site.config.ts';
import { frame, shortcut } from './helpers.ts';

const { assistant } = site;
const [suggestion = ''] = assistant.suggestions;
const [fact] = answerLocally(suggestion, [], assistant).sources;
const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
const question = (page: Page) => page.getByRole('textbox', { name: 'Question' });
const log = (page: Page) => page.getByRole('log', { name: 'Conversation' });
const askFor = async (page: Page, text: string) => {
  await question(page).fill(text);
  await page.keyboard.press('Enter');
};

/** Opens the assistant, with `answer` standing in for the server its answer source asks. */
async function open(page: Page, answer: (route: Route) => unknown) {
  await page.route(`${answersUrl}/**`, (route) =>
    route.request().method() === 'OPTIONS' ? route.fulfill({ headers }) : answer(route),
  );
  await page.goto('./?wake');
  await expect(frame(page, 'about')).toBeVisible();
  await shortcut(page, 'assistant').focus();
  await page.keyboard.press('Enter');
  await expect(frame(page, 'assistant')).toBeVisible();
}
const reply = (text: string, sources: string[] = []) => ({ headers, json: { text, sources } });

test('shows what a source said, names it, and marks what the files do not back', async ({
  page,
}) => {
  await open(page, (route) => {
    const { turns } = route.request().postDataJSON() as { turns: { text: string }[] };
    const backed = turns.at(-1)?.text === 'one';
    return route.fulfill(
      backed ? reply('Backed <i>x</i>', [fact ?? '']) : reply('[link](javascript:alert(1))'),
    );
  });
  await askFor(page, 'one');
  await expect(log(page)).toContainText('Backed <i>x</i>');
  await expect(log(page)).toContainText(`The model, from the files: ${fact}`);
  await expect(log(page)).not.toContainText('not backed');
  await askFor(page, 'two');
  await expect(log(page)).toContainText('The model, not backed by the files');
  await expect(log(page).locator('i, a')).toHaveCount(0);
});

test('a failing source is replaced by the files, is named, and is not sent on', async ({
  page,
}) => {
  const sent: unknown[] = [];
  await open(page, (route) => {
    sent.push(route.request().postDataJSON());
    return route.fulfill({ status: 500, headers, body: 'no' });
  });
  await askFor(page, suggestion);
  await expect(log(page)).toContainText(`From the files: ${fact}`);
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
  await open(page, async (route) => {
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
  await open(page, () => undefined);
  const cancelled = page.waitForEvent('requestfailed', { timeout: 5000 });
  const asked = page.waitForRequest(`${answersUrl}/ask`);
  await askFor(page, 'first');
  await asked;
  await frame(page, 'assistant').getByRole('button', { name: 'Close' }).click();
  expect((await cancelled).url()).toBe(`${answersUrl}/ask`);
});
