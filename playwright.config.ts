import { defineConfig } from '@playwright/test';

// The end-to-end tests drive the built app on phone-sized screens (slice 7).
const PORT = 4180;

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  retries: 0,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: `http://localhost:${String(PORT)}/rack-clock/`,
    hasTouch: true,
    isMobile: true,
    deviceScaleFactor: 2,
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'landscape', use: { viewport: { width: 844, height: 390 } } },
    { name: 'portrait', use: { viewport: { width: 390, height: 844 } } },
  ],
  webServer: {
    command: `pnpm build && pnpm exec vite preview --port ${String(PORT)} --strictPort`,
    url: `http://localhost:${String(PORT)}/rack-clock/`,
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
