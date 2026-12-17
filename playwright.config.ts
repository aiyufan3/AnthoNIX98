import { defineConfig } from '@playwright/test';

// Another port when this one is taken: E2E_PORT=5198 npm run check
const port = Number(process.env.E2E_PORT ?? 4198);
const at = (offset: number) => `http://127.0.0.1:${port + offset}/AnthoNIX98/`;
/** The example site, the site of this repository as it is published, and the example with an answer source. */
const [url, published, withSource] = [at(0), at(1), at(2)];
/** The server the example's answer source asks. The tests answer for it in the browser. */
export const answersUrl = `http://127.0.0.1:${port + 3}`;
const serve = (on: number, dir: string) =>
  `npx vite preview --base /AnthoNIX98/ --outDir ${dir} --host 127.0.0.1 --port ${on} --strictPort --bypass-lock`;
const build = (dir: string, on: number) =>
  `npx vite build --logLevel warn --outDir ${dir} && ${serve(on, dir)}`;

export default defineConfig({
  testDir: 'tests/e2e',
  // The unit report sits beside this one, and Playwright empties the folder it writes to.
  outputDir: 'test-results/browser',
  forbidOnly: true,
  retries: 0,
  reporter: [['list'], ['json', { outputFile: 'test-results/e2e.json' }]],
  use: { baseURL: url, browserName: 'chromium' },
  projects: [
    {
      name: 'desktop',
      testIgnore: ['**/*.{mobile,published,sources}.spec.ts'],
      use: { viewport: { width: 1280, height: 800 } },
    },
    {
      name: 'mobile',
      testIgnore: ['**/*.{desktop,published,sources}.spec.ts'],
      use: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true },
    },
    {
      // The same site, built with an answer source.
      name: 'sources',
      testMatch: '**/*.sources.spec.ts',
      use: { viewport: { width: 1280, height: 800 }, baseURL: withSource },
    },
    {
      name: 'published',
      testMatch: '**/*.published.spec.ts',
      use: { viewport: { width: 1280, height: 800 }, baseURL: published },
    },
  ],
  webServer: [
    {
      command: build('test-results/site', port),
      env: { EXAMPLE_SITE: 'yes' },
      url,
      reuseExistingServer: false,
    },
    { command: serve(port + 1, 'dist'), url: published, reuseExistingServer: false },
    {
      command: build('test-results/site-with-source', port + 2),
      env: { EXAMPLE_SITE: 'yes', VITE_TEST_ANSWERS: answersUrl },
      url: withSource,
      reuseExistingServer: false,
    },
  ],
});
