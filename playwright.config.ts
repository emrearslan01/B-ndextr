import { defineConfig, devices } from '@playwright/test';

/**
 * End-to-end tests against the real Worker (wrangler dev): static site + API +
 * local D1 + mock payment provider + console mail. A separate local D1
 * (.wrangler/e2e) keeps runs independent from your dev data.
 */
const PORT = 8788;

export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  fullyParallel: false,
  retries: process.env['CI'] ? 1 : 0,
  reporter: [['list']],
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } },
    { name: 'mobile', use: { ...devices['Pixel 7'], viewport: { width: 390, height: 844 } } },
  ],
  webServer: {
    command: [
      'pnpm build',
      'wrangler d1 migrations apply DB --local --persist-to .wrangler/e2e',
      'wrangler d1 execute DB --local --persist-to .wrangler/e2e --file apps/api/seed/seed.sql',
      `wrangler dev --port ${PORT} --persist-to .wrangler/e2e`,
    ].join(' && '),
    url: `http://localhost:${PORT}/api/health`,
    reuseExistingServer: !process.env['CI'],
    timeout: 180_000,
  },
});
