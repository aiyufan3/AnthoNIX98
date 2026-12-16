import { defineConfig } from '@playwright/test';

// Another port when this one is taken: E2E_PORT=5198 npm run check
const port = Number(process.env.E2E_PORT ?? 4198);
const at = (offset: number) => `http://127.0.0.1:${port + offset}/AnthoNIX98/`;
/** The example site, the same with a proxy, and the site of this repository as it is published. */
const [url, withProxy, published] = [at(0), at(1), at(3)];
/** Where the tests put a proxy: a pretend one in the browser, or the real worker. */
export const proxyUrl = `http://127.0.0.1:${port + 2}`;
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
      testIgnore: ['**/*.{mobile,proxy,published}.spec.ts'],
      use: { viewport: { width: 1280, height: 800 } },
    },
    {
      name: 'mobile',
      testIgnore: ['**/*.{desktop,proxy,published}.spec.ts'],
      use: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true },
    },
    {
      // The same site, built with the address of a proxy.
      name: 'proxy',
      testMatch: '**/*.proxy.spec.ts',
      use: { viewport: { width: 1280, height: 800 }, baseURL: withProxy },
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
      env: { EXAMPLE_SITE: 'yes', VITE_ASSISTANT_PROXY: '' },
      url,
      reuseExistingServer: false,
    },
    {
      command: build('test-results/site-with-proxy', port + 1),
      env: { EXAMPLE_SITE: 'yes', VITE_ASSISTANT_PROXY: proxyUrl },
      url: withProxy,
      reuseExistingServer: false,
    },
    { command: serve(port + 3, 'dist'), url: published, reuseExistingServer: false },
  ],
});
