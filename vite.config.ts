import { defineConfig } from 'vitest/config';

// Relative asset URLs, so a build works at any path: a project page, a custom domain or a renamed fork.
export default defineConfig({
  base: './',
  build: { target: 'es2022', sourcemap: false },
  test: { include: ['tests/unit/**/*.test.ts'], testTimeout: 30_000 },
});
