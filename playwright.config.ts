import { defineConfig } from '@playwright/test';

// Another port when this one is taken: E2E_PORT=5198 npm run check
const port = Number(process.env.E2E_PORT ?? 4198);
const url = `http://127.0.0.1:${port}/AnthoNIX98/`;
const withProxy = `http://127.0.0.1:${port + 1}/AnthoNIX98/`;
/** Where the tests put a proxy: a pretend one in the browser, or the real worker. */
export const proxyUrl = `http://127.0.0.1:${port + 2}`;
const serve = (at: number, dir: string) =>
  `npx vite preview --base /AnthoNIX98/ --outDir ${dir} --host 127.0.0.1 --port ${at} --strictPort --bypass-lock`;
const PROXY_SITE = 'test-results/site-with-proxy';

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
      testIgnore: ['**/*.mobile.spec.ts', '**/*.proxy.spec.ts'],
      use: { viewport: { width: 1280, height: 800 } },
    },
    {
      name: 'mobile',
      testIgnore: ['**/*.desktop.spec.ts', '**/*.proxy.spec.ts'],
      use: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true },
    },
    {
      // The same site, built with the address of a proxy.
      name: 'proxy',
      testMatch: '**/*.proxy.spec.ts',
      use: { viewport: { width: 1280, height: 800 }, baseURL: withProxy },
    },
  ],
  webServer: [
    { command: serve(port, 'dist'), url, reuseExistingServer: false },
    {
      command: `npx vite build --logLevel warn --outDir ${PROXY_SITE} && ${serve(port + 1, PROXY_SITE)}`,
      env: { VITE_ASSISTANT_PROXY: proxyUrl },
      url: withProxy,
      reuseExistingServer: false,
    },
  ],
});
