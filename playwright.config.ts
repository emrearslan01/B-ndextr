import { defineConfig, devices } from '@playwright/test';

/**
 * End-to-end tests against the real Worker (wrangler dev): static site + API +
 * local D1 + mock payment provider + console mail. A separate local D1
 * (.wrangler/e2e) keeps runs independent from your dev data.
 */
const PORT = 8788;

/**
 * Headless Chromium has no GPU and draws WebGL in software: the 3D showroom on
 * the landing page then runs at a few frames per second and every click waits
 * for it (slow locally, a timeout on CI runners). Real browsers without a GPU
 * get the photo fallback instead, so the tests use that path. The shop flow
 * (configurator buttons, cart, checkout) is the same with or without WebGL.
 */
const noWebGL = { launchOptions: { args: ['--disable-webgl', '--disable-webgl2'] } };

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
    { name: 'desktop', use: { ...devices['Desktop Chrome'], ...noWebGL, viewport: { width: 1440, height: 900 } } },
    { name: 'mobile', use: { ...devices['Pixel 7'], ...noWebGL, viewport: { width: 390, height: 844 } } },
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
