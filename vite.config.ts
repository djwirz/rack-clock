import process from 'node:process';
import { defineConfig } from 'vitest/config';

// The site is served under the repository name on GitHub Pages (ADR 0005).
// A short build id for the menu: the commit in CI, "dev" on a laptop.
const build = (process.env.GITHUB_SHA ?? 'dev').slice(0, 7);

export default defineConfig({
  base: '/rack-clock/',
  define: { __BUILD_ID__: JSON.stringify(build) },
  test: { include: ['src/**/*.test.ts'] },
});
