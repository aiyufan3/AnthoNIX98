import { expect, test, type Page } from '@playwright/test';

const frame = (page: Page, id: string) => page.locator(`[data-window="${id}"]`);
const icon = (page: Page, id: string) => page.locator(`[data-shortcut="${id}"]`);
const chosen = (page: Page) =>
  page
    .locator('[data-selected]')
    .evaluateAll((all) => all.map((node) => (node as HTMLElement).dataset.shortcut));
const centre = async (page: Page, id: string) => {
  const at = (await icon(page, id).boundingBox()) ?? { x: 0, y: 0, width: 0, height: 0 };
  return { x: at.x + at.width / 2, y: at.y + at.height / 2 };
};

test.beforeEach(async ({ page }) => {
  await page.goto('./');
  await frame(page, 'about').getByRole('button', { name: 'Close' }).click();
});

async function drag(page: Page, from: { x: number; y: number }, to: { x: number; y: number }) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 6 });
}

test('with a mouse one press selects and two open', async ({ page }, info) => {
  if (info.project.name === 'mobile') {
    await icon(page, 'about').tap();
    await expect(frame(page, 'about')).toBeVisible();
    return;
  }
  await icon(page, 'about').click();
  expect(await chosen(page)).toEqual(['about']);
  await expect(frame(page, 'about')).toHaveCount(0);
  await icon(page, 'terminal').click({ modifiers: ['Control'] });
  expect(await chosen(page)).toEqual(['about', 'terminal']);
  await icon(page, 'about').dblclick();
  await expect(frame(page, 'about')).toBeVisible();
});

test('a box drawn on the desktop selects what it touches, and stays inside', async ({
  page,
}, info) => {
  if (info.project.name === 'mobile') return;
  const last = await centre(page, 'terminal');
  await drag(page, { x: 300, y: last.y }, { x: 20, y: 4 });
  const box = page.locator('.selection');
  await expect(box).toBeVisible();
  expect(await chosen(page)).toEqual(['about', 'terminal']);
  await page.mouse.move(-200, 5000);
  const drawn = (await box.boundingBox()) ?? { x: -1, y: -1, width: 0, height: 0 };
  expect(drawn.x).toBeGreaterThanOrEqual(0);
  expect(drawn.y + drawn.height).toBeLessThanOrEqual(800);
  await page.mouse.up();
  await expect(box).toBeHidden();
  await page.mouse.click(700, 300);
  expect(await chosen(page)).toEqual([]);
});

test('selected icons move together, land on the grid and can be arranged again', async ({
  page,
}, info) => {
  if (info.project.name === 'mobile') return;
  const before = await centre(page, 'about');
  const other = await centre(page, 'terminal');
  await icon(page, 'about').click();
  await icon(page, 'terminal').click({ modifiers: ['Control'] });
  await drag(page, before, { x: before.x + 300, y: before.y + 100 });
  await page.mouse.up();
  const [first, second] = [await centre(page, 'about'), await centre(page, 'terminal')];
  expect(first).toEqual({ x: before.x + 276, y: before.y + 88 });
  expect(second).toEqual({ x: other.x + 276, y: other.y + 88 });
  await expect(frame(page, 'about')).toHaveCount(0);

  await page.mouse.click(700, 300, { button: 'right' });
  await page.getByRole('menuitem', { name: 'Arrange Icons' }).click();
  expect(await centre(page, 'about')).toEqual(before);
});

test('the right-click menu opens an icon and stays on the screen', async ({ page }, info) => {
  if (info.project.name === 'mobile') return;
  await icon(page, 'terminal').click({ button: 'right' });
  const menu = page.getByRole('menu', { name: 'Desktop' });
  await menu.getByRole('menuitem', { name: 'Open' }).click();
  await expect(frame(page, 'terminal')).toBeVisible();
  await expect(menu).toBeHidden();
  await frame(page, 'terminal').getByRole('button', { name: 'Close' }).click();
  await page.mouse.click(1275, 760, { button: 'right' });
  const at = (await menu.boundingBox()) ?? { x: 0, y: 0, width: 9999, height: 9999 };
  expect(at.x + at.width).toBeLessThanOrEqual(1280);
  expect(at.y + at.height).toBeLessThanOrEqual(768);
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
});

test('arrow keys move between icons', async ({ page }) => {
  await icon(page, 'about').focus();
  await page.keyboard.press('ArrowDown');
  await expect(icon(page, 'terminal')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(frame(page, 'terminal')).toBeVisible();
});

test('the terminal runs commands, remembers them and opens windows', async ({ page }, info) => {
  await icon(page, 'terminal').focus();
  await page.keyboard.press('Enter');
  const input = page.getByRole('textbox', { name: 'Command' });
  const output = page.getByRole('log', { name: 'Output' });
  await expect(input).toBeFocused();
  await page.keyboard.type('echo <img src=x onerror=alert(1)>');
  await page.keyboard.press('Enter');
  await expect(output).toContainText('<img src=x onerror=alert(1)>');
  await expect(output.locator('img')).toHaveCount(0);
  await page.keyboard.press('ArrowUp');
  await expect(input).toHaveValue(/^echo/);
  await page.keyboard.press('ArrowDown');
  await expect(input).toHaveValue('');
  await page.keyboard.type('dir prog');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await expect(output).toContainText('ABOUT.EXE');
  await page.screenshot({ path: `test-results/screens/${info.project.name}-terminal.png` });
  await page.keyboard.type('start about');
  await page.keyboard.press('Enter');
  await expect(frame(page, 'about')).toBeFocused();
  await page.locator('[data-task="terminal"]').click();
  await frame(page, 'about').waitFor();
  await input.focus();
  await page.keyboard.type('exit');
  await page.keyboard.press('Enter');
  await expect(frame(page, 'terminal')).toHaveCount(0);
});
