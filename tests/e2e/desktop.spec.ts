import { expect, test, type Locator, type Page } from '@playwright/test';

const frame = (page: Page, id: string) => page.locator(`[data-window="${id}"]`);
const task = (page: Page, id: string) => page.locator(`[data-task="${id}"]`);
const shortcut = (page: Page, id: string) => page.locator(`[data-shortcut="${id}"]`);
const control = (window: Locator, name: string) =>
  window.getByRole('button', { name, exact: true });
const box = async (target: Locator) =>
  (await target.boundingBox()) ?? { x: 0, y: 0, width: 0, height: 0 };
const isMobile = (project: string) => project === 'mobile';

test.beforeEach(async ({ page }) => {
  await page.goto('./');
  await expect(frame(page, 'about')).toBeVisible();
});

async function openSampler(page: Page) {
  await page.getByRole('button', { name: 'Start' }).click();
  await page.getByRole('menuitem', { name: 'Control Sampler' }).click();
  await expect(frame(page, 'controls').getByText('Buttons')).toBeVisible();
}

test('minimise, restore and close move the keyboard and the taskbar along', async ({ page }) => {
  await openSampler(page);
  await expect(task(page, 'controls')).toHaveAttribute('aria-pressed', 'true');
  await control(frame(page, 'controls'), 'Minimise').click();
  await expect(frame(page, 'controls')).toBeHidden();
  await expect(task(page, 'controls')).toHaveAttribute('aria-pressed', 'false');
  await expect(frame(page, 'about')).toBeFocused();

  await control(frame(page, 'about'), 'Minimise').click();
  await expect(task(page, 'about')).toBeFocused();
  await task(page, 'controls').click();
  await expect(frame(page, 'controls')).toBeVisible();
  await control(frame(page, 'controls'), 'Close').click();
  await expect(frame(page, 'controls')).toHaveCount(0);
  await expect(task(page, 'controls')).toHaveCount(0);
});

test('closing a window opened from its shortcut returns the keyboard there', async ({ page }) => {
  await control(frame(page, 'about'), 'Close').click();
  await shortcut(page, 'controls').focus();
  await page.keyboard.press('Enter');
  await expect(frame(page, 'controls')).toBeFocused();
  await control(frame(page, 'controls'), 'Close').click();
  await expect(shortcut(page, 'controls')).toBeFocused();
});

test('the Start menu works from the keyboard', async ({ page }) => {
  const start = page.getByRole('button', { name: 'Start' });
  const menu = page.getByRole('menu', { name: 'Start' });
  await start.focus();
  await page.keyboard.press('Enter');
  await expect(start).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByRole('menuitem', { name: 'About' })).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await expect(page.getByRole('menuitem').last()).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('menuitem').first()).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
  await expect(start).toBeFocused();
  await start.click();
  await frame(page, 'about').getByText('Drag a title bar').click();
  await expect(menu).toBeHidden();
});

test('a window can be dragged, sized and maximised, and stays on the screen', async ({
  page,
}, info) => {
  test.slow();
  const about = frame(page, 'about');
  if (isMobile(info.project.name)) {
    const area = await box(page.locator('.area'));
    expect(await box(about)).toEqual(area);
    await expect(control(about, 'Maximise')).toBeHidden();
    return;
  }
  const before = await box(about);
  await page.mouse.move(before.x + 120, before.y + 12);
  await page.mouse.down();
  await page.mouse.move(before.x + 160, before.y + 62, { steps: 4 });
  expect(await box(about)).toMatchObject({ x: before.x + 40, y: before.y + 50 });
  await page.mouse.move(-400, -400, { steps: 4 });
  expect(await box(about)).toMatchObject({ x: 0, y: 0 });
  await page.mouse.up();
  await page.mouse.move(600, 400);
  expect(await box(about)).toMatchObject({ x: 0, y: 0 });

  const { width, height } = await box(about);
  await page.mouse.move(width - 6, height - 6);
  await page.mouse.down();
  await page.mouse.move(width + 54, height + 34, { steps: 4 });
  await page.mouse.up();
  expect(await box(about)).toMatchObject({ width: width + 60, height: height + 40 });

  await control(about, 'Maximise').click();
  expect(await box(about)).toEqual(await box(page.locator('.area')));
  await control(about, 'Restore').click();
  expect(await box(about)).toMatchObject({ x: 0, y: 0, width: width + 60, height: height + 40 });
});

test('a cancelled touch lets go of the window', async ({ page }, info) => {
  const about = frame(page, 'about');
  const before = await box(about);
  await about.locator('.frame__bar').evaluate((bar) => {
    bar.setPointerCapture = () => {};
    const send = (type: string, clientX: number) =>
      bar.dispatchEvent(
        new PointerEvent(type, { pointerId: 7, button: 0, clientX, clientY: 200, bubbles: true }),
      );
    send('pointerdown', 300);
    send('pointermove', 320);
    send('pointercancel', 320);
    send('pointermove', 500);
  });
  const moved = isMobile(info.project.name) ? 0 : 20;
  expect((await box(about)).x).toBe(before.x + moved);
});

test('turning or shrinking the screen keeps windows reachable', async ({ page }) => {
  await openSampler(page);
  for (const size of [
    { width: 844, height: 390 },
    { width: 390, height: 844 },
    { width: 320, height: 568 },
    { width: 700, height: 420 },
  ]) {
    await page.setViewportSize(size);
    const area = page.locator('.area');
    await expect
      .poll(async () => {
        const [outer, inner] = [await box(area), await box(frame(page, 'controls'))];
        return (
          inner.x >= 0 &&
          inner.y >= 0 &&
          inner.x + inner.width <= outer.width &&
          inner.y + inner.height <= outer.height
        );
      })
      .toBe(true);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBe(0);
  }
});

test('touch targets are at least 44 pixels high on a phone', async ({ page }, info) => {
  await openSampler(page);
  if (!isMobile(info.project.name)) return;
  for (const button of await page.locator('button:visible, input[type=text]:visible').all()) {
    const { height } = await box(button);
    expect(height, (await button.textContent()) ?? '').toBeGreaterThanOrEqual(44);
  }
});

test('screenshots of the desktop, the menu and the controls', async ({ page }, info) => {
  const shot = (name: string) =>
    page.screenshot({ path: `test-results/screens/${info.project.name}-${name}.png` });
  await shot('desktop');
  await openSampler(page);
  await shot('controls');
  await page.getByRole('button', { name: 'Start' }).click();
  await shot('menu');
  await page.keyboard.press('Escape');
  for (const id of ['controls', 'about']) await control(frame(page, id), 'Close').click();
  await shot('empty');
});
