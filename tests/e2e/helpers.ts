import { expect, type Locator, type Page } from '@playwright/test';

export const frame = (page: Page, id: string) => page.locator(`[data-window="${id}"]`);
export const task = (page: Page, id: string) => page.locator(`[data-task="${id}"]`);
export const shortcut = (page: Page, id: string) => page.locator(`[data-shortcut="${id}"]`);
export const control = (window: Locator, name: string) =>
  window.getByRole('button', { name, exact: true });
export const box = async (target: Locator) =>
  (await target.boundingBox()) ?? { x: 0, y: 0, width: 0, height: 0 };

export async function openSampler(page: Page) {
  await page.getByRole('button', { name: 'Start' }).click();
  await page.getByRole('menuitem', { name: 'Control Sampler' }).click();
  await expect(frame(page, 'controls').getByText('Buttons')).toBeVisible();
}
