import { resolve, sep } from 'node:path';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';
import { pageTags } from './scripts/lib/page-tags.ts';
import { site } from './site.config.ts';

const proxy = resolve(import.meta.dirname, 'proxy') + sep;

const describePage = (): Plugin => ({
  name: 'describe-page',
  transformIndexHtml: () => pageTags(site, process.env.SITE_URL),
});

/** Stops a build that pulls in anything from proxy/, however it is imported. */
export const refuseProxy = (): Plugin => ({
  name: 'refuse-proxy',
  enforce: 'pre',
  load(id) {
    if (id.startsWith(proxy)) this.error('The site must not import proxy code.');
  },
});

// Relative asset URLs, so a build works at any path: a project page, a custom domain or a renamed fork.
export default defineConfig({
  base: './',
  // A missing file is a 404, as it is on Pages, not the front page.
  appType: 'mpa',
  plugins: process.env.VITEST ? [] : [refuseProxy(), describePage()],
  build: { target: 'es2022', sourcemap: false },
  test: { include: ['tests/unit/**/*.test.ts'], testTimeout: 30_000 },
});
