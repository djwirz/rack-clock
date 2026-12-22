import { defineConfig } from 'vitest/config';

// The site is served under the repository name on GitHub Pages (ADR 0005).
export default defineConfig({
  base: '/rack-clock/',
  test: { include: ['src/**/*.test.ts'] },
});
