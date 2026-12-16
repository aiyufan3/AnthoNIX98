import { expect, test, type Page } from '@playwright/test';
import { frame, shortcut } from './helpers.ts';

const archive = {
  ranAt: new Date(Date.now() - 2 * 86_400_000).toISOString(),
  repositories: [
    {
      name: 'quillwort',
      url: 'https://github.com/someone/quillwort',
      description: 'Grows <b>marsh</b> plants',
      language: 'Go',
      changed: '2026-12-10',
      firstSeen: '2026-12-01',
      terms: ['marsh', 'plants'],
    },
  ],
  links: [{ between: ['quillwort', 'Skills'], strength: 0.8 }],
};

async function open(page: Page, body?: unknown) {
  if (body !== undefined)
    await page.route('**/archive.json', (route) => route.fulfill({ json: body }));
  await page.goto('./?wake');
  await expect(frame(page, 'about')).toBeVisible();
  await shortcut(page, 'arachne').focus();
  await page.keyboard.press('Enter');
}

test('shows when the job last ran and what it found, as text', async ({ page }, info) => {
  await open(page, archive);
  const window = frame(page, 'arachne');
  await expect(window).toContainText('Last run: 2 days ago');
  await expect(window).toContainText('Read 1 public repository');
  await expect(window).toContainText('Grows <b>marsh</b> plants');
  await expect(window.locator('b')).toHaveCount(0);
  await expect(window.getByRole('link', { name: 'quillwort' })).toHaveAttribute('rel', 'noopener');
  await expect(window).toContainText('quillwort and Skills');
  await page.screenshot({ path: `test-results/screens/${info.project.name}-arachne.png` });
});

test('says that it has not run, or cannot be read, instead of showing nothing', async ({
  page,
}) => {
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  await open(page, { ranAt: null, repositories: [], links: [] });
  await expect(frame(page, 'arachne')).toContainText('It has not run yet.');
  await page.unroute('**/archive.json');
  await page.route('**/archive.json', (route) => route.fulfill({ body: '<html>' }));
  await page.reload();
  await shortcut(page, 'arachne').focus();
  await page.keyboard.press('Enter');
  await expect(frame(page, 'arachne')).toContainText('It has not run yet.');
  expect(problems).toEqual([]);
});

test('the assistant answers about what was found', async ({ page }) => {
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, (route) => route.abort());
  await open(page, archive);
  await shortcut(page, 'assistant').focus();
  await page.keyboard.press('Enter');
  await page.getByRole('textbox', { name: 'Question' }).fill('what is quillwort');
  await page.keyboard.press('Enter');
  const log = page.getByRole('log', { name: 'Conversation' });
  await expect(log).toContainText('From the files: quillwort');
  await expect(log.getByRole('button', { name: 'Show me' })).toBeVisible();
});
