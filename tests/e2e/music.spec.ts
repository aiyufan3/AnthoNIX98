import { expect, test, type Page } from '@playwright/test';
import { site } from '../support/config/site.config.ts';
import { box, control, frame, shortcut, task } from './helpers.ts';

const [first, second] = site.music.tracks;
const PLAYER = 'https://www.youtube-nocookie.com';

/** Stands in for YouTube's player: it answers as the real one does through postMessage. */
const FAKE = `<!doctype html><body style="margin:0;background:#000;color:#fff">fake player<script>
const id = location.pathname.split('/').pop();
const send = (info) => parent.postMessage(JSON.stringify({ event: 'infoDelivery', info }), '*');
addEventListener('message', (e) => {
  let d; try { d = JSON.parse(e.data); } catch { return; }
  if (d.event === 'listening') send({ videoData: { video_id: id }, playerState: 1 });
  if (d.event === 'command' && d.func === 'pauseVideo') send({ playerState: 2 });
});
window.moveOn = (video) => send({ videoData: { video_id: video }, playerState: 1 });
window.fail = () => parent.postMessage(JSON.stringify({ event: 'onError', info: 150 }), '*');
</script>`;

async function open(page: Page) {
  const asked: string[] = [];
  page.on('request', (request) => {
    if (/youtube|ytimg|googlevideo/.test(request.url())) asked.push(request.url());
  });
  await page.route(`${PLAYER}/embed/**`, (route) =>
    route.fulfill({ contentType: 'text/html', body: FAKE }),
  );
  await page.goto('./?wake');
  await expect(frame(page, 'about')).toBeVisible();
  await shortcut(page, 'music').focus();
  await page.keyboard.press('Enter');
  await expect(frame(page, 'music')).toBeVisible();
  return asked;
}

const playerFrame = (page: Page) => page.frames().find((f) => f.url().startsWith(PLAYER));
const song = (page: Page, title: string) =>
  frame(page, 'music').getByRole('button', {
    name: new RegExp(`^${title.replace(/[^\w ]/g, '.')}`),
  });

test('nothing comes from YouTube until a song is pressed, and the list is text', async ({
  page,
}) => {
  const asked = await open(page);
  const window = frame(page, 'music');
  await expect(window).toContainText(first!.title);
  await expect(window.locator('b')).toHaveCount(0);
  await expect(window.locator('iframe')).toHaveCount(0);
  await page.waitForTimeout(500);
  expect(asked).toEqual([]);
});

test('pressing a song plays it in YouTube’s player, and the rest of the tape follows', async ({
  page,
}, info) => {
  const asked = await open(page);
  await song(page, first!.title).click();
  const player = frame(page, 'music').locator('iframe');
  await expect(player).toHaveCount(1);
  const src = new URL((await player.getAttribute('src')) ?? '');
  expect(src.origin).toBe(PLAYER);
  expect(src.pathname).toBe(`/embed/${first!.youtube}`);
  expect(src.searchParams.get('origin')).toBe(new URL(page.url()).origin);
  expect(src.searchParams.get('playlist')?.split(',')[0]).toBe(second!.youtube);
  expect(await player.getAttribute('referrerpolicy')).toBe('strict-origin-when-cross-origin');
  expect(asked.every((url) => url.startsWith(`${PLAYER}/embed/`))).toBe(true);

  await expect(song(page, first!.title)).toHaveAttribute('aria-current', 'true');
  await expect(frame(page, 'music').getByRole('status')).toContainText(`Playing: ${first!.title}`);
  const watch = frame(page, 'music').getByRole('link', { name: 'Open on YouTube' });
  await expect(watch).toHaveAttribute('href', `https://www.youtube.com/watch?v=${first!.youtube}`);
  await expect(watch).toHaveAttribute('rel', 'noopener');
  await page.screenshot({ path: `test-results/screens/${info.project.name}-music.png` });

  // YouTube moves on to the next song by itself, and says so.
  await playerFrame(page)?.evaluate(
    (id) => (window as unknown as { moveOn(id: string): void }).moveOn(id),
    second!.youtube,
  );
  await expect(song(page, second!.title)).toHaveAttribute('aria-current', 'true');
  await expect(song(page, first!.title)).toHaveAttribute('aria-current', 'false');
});

test('only the player itself is listened to', async ({ page }) => {
  await open(page);
  await song(page, first!.title).click();
  await expect(frame(page, 'music').getByRole('status')).toContainText('Playing');
  // The page itself, and a message about another song, change nothing.
  await page.evaluate(
    (id) =>
      window.postMessage(
        JSON.stringify({ event: 'infoDelivery', info: { videoData: { video_id: id } } }),
        '*',
      ),
    second!.youtube,
  );
  await page.waitForTimeout(300);
  await expect(song(page, first!.title)).toHaveAttribute('aria-current', 'true');
});

test('a song YouTube will not play here sends the visitor to YouTube', async ({ page }) => {
  await open(page);
  await song(page, first!.title).click();
  await expect(frame(page, 'music').getByRole('status')).toContainText('Playing');
  await playerFrame(page)?.evaluate(() => (window as unknown as { fail(): void }).fail());
  await expect(frame(page, 'music').getByRole('status')).toContainText('Open it on YouTube');
});

test('a hidden player is paused, and closing the window stops it for good', async ({
  page,
}, info) => {
  await open(page);
  await song(page, first!.title).click();
  const status = frame(page, 'music').getByRole('status');
  await expect(status).toContainText('Playing');
  if (info.project.name !== 'mobile') {
    await control(frame(page, 'music'), 'Minimise').click();
    await task(page, 'music').click();
    await expect(status).toHaveText('Paused');
  }
  await control(frame(page, 'music'), 'Close').click();
  await expect(frame(page, 'music')).toHaveCount(0);
  await expect.poll(() => page.frames().filter((f) => f.url().startsWith(PLAYER)).length).toBe(0);
});

test('the player is never smaller than YouTube allows', async ({ page }) => {
  await open(page);
  await song(page, first!.title).click();
  const size = await box(frame(page, 'music').locator('iframe'));
  expect(size.width).toBeGreaterThanOrEqual(200);
  expect(size.height).toBeGreaterThanOrEqual(200);
});
