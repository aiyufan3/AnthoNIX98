import { resolve, sep } from 'node:path';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';
import { pageTags } from './scripts/lib/page-tags.ts';

const proxy = resolve(import.meta.dirname, 'proxy') + sep;

/**
 * The browser tests build a site with the configuration in tests/support/config, so they hold whatever a copy changes.
 */
const EXAMPLE = resolve(import.meta.dirname, 'tests/support/config');
const { site } = process.env.EXAMPLE_SITE
  ? await import('./tests/support/config/site.config.ts')
  : await import('./site.config.ts');

const useExample = (): Plugin => ({
  name: 'use-example',
  enforce: 'pre',
  resolveId(source) {
    const name = /^(?:\.\.\/)+((?:site|story|windows)\.config\.ts)$/.exec(source)?.[1];
    return name && process.env.EXAMPLE_SITE ? resolve(EXAMPLE, name) : undefined;
  },
});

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
  plugins: process.env.VITEST ? [] : [useExample(), refuseProxy(), describePage()],
  build: { target: 'es2022', sourcemap: false },
  test: { include: ['tests/unit/**/*.test.ts'], testTimeout: 30_000 },
});
