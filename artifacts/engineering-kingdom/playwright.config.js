// playwright.config.js — JavaScript config to avoid TS tsconfig scanning.
// Tests run against the already-running Vite dev server.
const { defineConfig, devices } = require('@playwright/test');

const PORT = process.env.PORT ?? '23201';

module.exports = defineConfig({
  testDir: './e2e',
  // Max concurrency: one worker so tests don't interfere with each other's
  // local state (localStorage tower design).
  workers: 1,
  retries: 1,
  timeout: 30_000,
  reporter: [['list'], ['json', { outputFile: 'e2e-results.json' }]],

  use: {
    baseURL: `http://localhost:${PORT}`,
    // Navigate to /engineering-kingdom because the artifact is path-mounted
    headless: true,
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
    // Don't fail on console errors — we assert them explicitly in tests
    ignoreHTTPSErrors: true,
  },

  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],

  // Do NOT start a dev server — we rely on the running workflow.
  // webServer: undefined,
});
