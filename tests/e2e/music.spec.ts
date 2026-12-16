import { expect, test, type Page } from '@playwright/test';
import { site } from '../support/config/site.config.ts';
import { box, control, frame, shortcut, task } from './helpers.ts';

const [first, second] = site.music.tracks;
const PLAYER = 'https://www.youtube-nocookie.com';

/** Stands in for YouTube's player: it answers as the real one does through postMessage. */
const FAKE = `<!doctype html><body style="margin:0;background:#000;color:#fff">fake player<script>
const id = location.pathname.split('/').pop();
const asked = new Set();
const send = (info) => parent.postMessage(JSON.stringify({ event: 'infoDelivery', info }), '*');
addEventListener('message', (e) => {
  let d; try { d = JSON.parse(e.data); } catch { return; }
  if (d.event === 'listening') send({ videoData: { video_id: id }, playerState: 1 });
  if (d.event === 'command' && d.func === 'addEventListener') asked.add(d.args[0]);
  if (d.event === 'command' && d.func === 'pauseVideo') send({ playerState: 2 });
});
window.moveOn = (video) => send({ videoData: { video_id: video }, playerState: 1 });
// Like the real player, it reports an error only to a page that asked for errors.
window.fail = () => asked.has('onError') && parent.postMessage(JSON.stringify({ event: 'onError', info: 150 }), '*');\n// After an error YouTube loads the next song on the tape, which may not play either.\nwindow.skip = (video) => send({ videoData: { video_id: video }, playerState: -1 });
window.leave = () => (location.href = 'https://elsewhere.example/');
</script>`;
const ELSEWHERE = (video: string) =>
  `<!doctype html><script>parent.postMessage(JSON.stringify({ event: 'infoDelivery', info: { videoData: { video_id: '${video}' }, playerState: 1 } }), '*');</script>`;

async function open(page: Page) {
  const asked: string[] = [];
  page.on('request', (request) => {
    if (/youtube|ytimg|googlevideo/.test(request.url())) asked.push(request.url());
  });
  await page.route(`${PLAYER}/embed/**`, (route) =>
    route.fulfill({ contentType: 'text/html', body: FAKE }),
  );
  await page.route('https://elsewhere.example/**', (route) =>
    route.fulfill({ contentType: 'text/html', body: ELSEWHERE(second!.youtube) }),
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
  const unchanged = async () => {
    await page.waitForTimeout(400);
    await expect(song(page, first!.title)).toHaveAttribute('aria-current', 'true');
  };
  const about = (id: string) =>
    JSON.stringify({ event: 'infoDelivery', info: { videoData: { video_id: id } } });
  // The page itself.
  await page.evaluate((message) => window.postMessage(message, '*'), about(second!.youtube));
  await unchanged();
  // Another player from the same address, which is not the window's own.
  await page.evaluate((url) => {
    const other = document.createElement('iframe');
    other.src = url;
    other.onload = () => (other.contentWindow as unknown as { moveOn(id: string): void }).moveOn;
    document.body.append(other);
  }, `${PLAYER}/embed/ZZZZZZZZZZZ`);
  await expect
    .poll(() => page.frames().filter((f) => f.url().includes('ZZZZZZZZZZZ')).length)
    .toBe(1);
  await page
    .frames()
    .find((f) => f.url().includes('ZZZZZZZZZZZ'))
    ?.evaluate(
      (id) => (window as unknown as { moveOn(id: string): void }).moveOn(id),
      second!.youtube,
    );
  await unchanged();
  // The window's own player, once it has gone to another address.
  await playerFrame(page)?.evaluate(() => (window as unknown as { leave(): void }).leave());
  await expect
    .poll(() => page.frames().some((f) => f.url().startsWith('https://elsewhere.example/')))
    .toBe(true);
  await unchanged();
});

test('a song YouTube will not play here sends the visitor to YouTube', async ({ page }) => {
  await open(page);
  await song(page, first!.title).click();
  await expect(frame(page, 'music').getByRole('status')).toContainText('Playing');
  await playerFrame(page)?.evaluate(() => (window as unknown as { fail(): void }).fail());
  await expect(frame(page, 'music').getByRole('status')).toContainText(
    `will not play “${first!.title}” here`,
  );
  // The player moves on to the next song by itself; the list waits until something really plays.
  await playerFrame(page)?.evaluate(
    (id) => (window as unknown as { skip(id: string): void }).skip(id),
    second!.youtube,
  );
  await page.waitForTimeout(300);
  await expect(song(page, first!.title)).toHaveAttribute('aria-current', 'true');
  await playerFrame(page)?.evaluate(
    (id) => (window as unknown as { moveOn(id: string): void }).moveOn(id),
    second!.youtube,
  );
  await expect(song(page, second!.title)).toHaveAttribute('aria-current', 'true');
});

test('a player that is covered, minimised or still loading when hidden is paused', async ({
  page,
}, info) => {
  await open(page);
  await song(page, first!.title).click();
  const status = frame(page, 'music').getByRole('status');
  await expect(status).toContainText('Playing');
  // Another window on top.
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  await page.getByRole('menuitem', { name: 'About' }).click();
  if (info.project.name !== 'mobile') await control(frame(page, 'about'), 'Maximise').click();
  await expect(status).toHaveText('Paused');
  // Back on top, it stays paused until the visitor plays it again.
  await task(page, 'music').click();
  await page.waitForTimeout(500);
  await expect(status).toHaveText('Paused');
  if (info.project.name === 'mobile') return;
  await control(frame(page, 'about'), 'Close').click();
  // Minimised before the song had begun: it is paused once it begins, while still out of sight.
  await song(page, second!.title).click();
  await control(frame(page, 'music'), 'Minimise').click();
  // Out of sight, so found by its class: a minimised window is hidden from screen readers too.
  await expect(frame(page, 'music').locator('.music__status')).toHaveText('Paused');
  await task(page, 'music').click();
  await page.waitForTimeout(500);
  await expect(status).toHaveText('Paused');
});

test('a player in plain sight is never paused, even when it does not fit', async ({
  page,
}, info) => {
  await open(page);
  const status = frame(page, 'music').getByRole('status');
  // A phone on its side and upright; on a computer, a short screen with the window maximised.
  const sizes =
    info.project.name === 'mobile'
      ? ([
          [{ width: 844, height: 390 }, false],
          [{ width: 390, height: 844 }, false],
        ] as const)
      : ([
          [{ width: 844, height: 390 }, false],
          [{ width: 1280, height: 720 }, true],
        ] as const);
  for (const [size, maximise] of sizes) {
    await page.setViewportSize(size);
    if (maximise) await control(frame(page, 'music'), 'Maximise').click();
    await song(page, second!.title).click();
    await expect(status).toContainText('Playing');
    await page.waitForTimeout(1200);
    await expect(status, `${size.width}x${size.height}`).toContainText('Playing');
  }
});

test('a song that fails while playing does not move the list ahead', async ({ page }) => {
  await open(page);
  await song(page, first!.title).click();
  await expect(frame(page, 'music').getByRole('status')).toContainText('Playing');
  const fake = playerFrame(page);
  await fake?.evaluate(() => (window as unknown as { fail(): void }).fail());
  // The player names the next song, without saying that it plays.
  await fake?.evaluate(
    (id) =>
      parent.postMessage(
        JSON.stringify({ event: 'infoDelivery', info: { videoData: { video_id: id } } }),
        '*',
      ),
    second!.youtube,
  );
  await page.waitForTimeout(300);
  await expect(song(page, first!.title)).toHaveAttribute('aria-current', 'true');
});

test('a small window over part of the player pauses it', async ({ page }, info) => {
  await open(page);
  await song(page, first!.title).click();
  const status = frame(page, 'music').getByRole('status');
  await expect(status).toContainText('Playing');
  // A plain box over the left fifth of the player, clear of its middle.
  await frame(page, 'music')
    .locator('iframe')
    .evaluate((player) => {
      const { left, top, width, height } = player.getBoundingClientRect();
      const box = document.createElement('div');
      Object.assign(box.style, {
        position: 'fixed',
        left: `${left}px`,
        top: `${top + height * 0.3}px`,
        width: `${width * 0.2}px`,
        height: `${height * 0.4}px`,
        zIndex: '9999',
        background: 'red',
      });
      document.body.append(box);
    });
  await expect(status, info.project.name).toHaveText('Paused');
});

test('closing the window stops the player for good', async ({ page }) => {
  await open(page);
  await song(page, first!.title).click();
  await expect(frame(page, 'music').getByRole('status')).toContainText('Playing');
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

test('every song and the note fit the window, and an artist stays on one line', async ({
  page,
}) => {
  await open(page);
  const body = frame(page, 'music').locator('.frame__body');
  const spare = await body.evaluate((node) => node.clientHeight - node.scrollHeight);
  expect(spare).toBeGreaterThanOrEqual(0);
  for (const artist of await frame(page, 'music').locator('.music__artist').all()) {
    // The lines its text is set on, whatever the height of the row.
    const lines = await artist.evaluate((node) => {
      const range = document.createRange();
      range.selectNodeContents(node);
      return new Set([...range.getClientRects()].map(({ top }) => Math.round(top))).size;
    });
    expect(lines, await artist.innerText()).toBe(1);
  }
});
