import { resolve } from 'node:path';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';
import { llmsText, oldProxy } from './scripts/lib/llms.ts';
import { pageTags } from './scripts/lib/page-tags.ts';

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
    const name = /^(?:\.\.\/)+((?:site|story|windows|ai)\.config\.ts)$/.exec(source)?.[1];
    return name && process.env.EXAMPLE_SITE ? resolve(EXAMPLE, name) : undefined;
  },
});

const describePage = (): Plugin => ({
  name: 'describe-page',
  transformIndexHtml: () => pageTags(site, process.env.SITE_URL),
});

/** llms.txt, so that an AI agent can read the facts without a server to ask, in a build and on the dev server. */
const forAgents = (): Plugin => ({
  name: 'for-agents',
  buildStart() {
    const warning = oldProxy(site, process.env);
    if (warning) this.warn(warning);
  },
  configureServer(server) {
    server.middlewares.use('/llms.txt', (_, response) => {
      response.setHeader('content-type', 'text/plain; charset=utf-8');
      response.end(llmsText(site));
    });
  },
  generateBundle() {
    this.emitFile({ type: 'asset', fileName: 'llms.txt', source: llmsText(site) });
  },
});

// Relative asset URLs, so a build works at any path: a project page, a custom domain or a renamed fork.
export default defineConfig({
  base: './',
  // A missing file is a 404, as it is on Pages, not the front page.
  appType: 'mpa',
  plugins: process.env.VITEST ? [] : [useExample(), describePage(), forAgents()],
  build: { target: 'es2022', sourcemap: false },
  test: { include: ['tests/unit/**/*.test.ts'], testTimeout: 30_000 },
});
