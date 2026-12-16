import { expect, test } from '@playwright/test';
import { site } from '../support/config/site.config.ts';

test('opens under a sub-path with no errors, failed requests or sideways scroll', async ({
  page,
}, info) => {
  const problems: string[] = [];
  page.on('console', (message) => {
    if (['error', 'warning'].includes(message.type())) problems.push(message.text());
  });
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('requestfailed', (request) => problems.push(`failed ${request.url()}`));
  page.on('response', (response) => {
    if (response.status() >= 400) problems.push(`${response.status()} ${response.url()}`);
  });

  await page.goto('./', { waitUntil: 'networkidle' });
  expect(new URL(page.url()).pathname).toBe('/AnthoNIX98/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(site.name);
  await expect(page).toHaveTitle(site.title);
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(32, 64, 96)');

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBe(0);
  const broken = await page.evaluate(
    () => [...document.images].filter((image) => !image.naturalWidth).length,
  );
  expect(broken).toBe(0);
  expect(problems).toEqual([]);
  await page.screenshot({ path: `test-results/screens/${info.project.name}.png` });
});
