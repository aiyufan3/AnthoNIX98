import { defineConfig } from '@playwright/test';

const url = 'http://127.0.0.1:4198/AnthoNIX98/';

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
      testIgnore: '**/*.mobile.spec.ts',
      use: { viewport: { width: 1280, height: 800 } },
    },
    {
      name: 'mobile',
      testIgnore: '**/*.desktop.spec.ts',
      use: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true },
    },
  ],
  webServer: {
    command: 'npm run preview -- --host 127.0.0.1 --port 4198 --strictPort',
    url,
    reuseExistingServer: false,
  },
});
