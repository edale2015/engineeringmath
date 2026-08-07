// playwright.config.js — ESM config (package.json has "type":"module").
// Tests run against the already-running Vite dev server.
import { defineConfig, devices } from '@playwright/test';

const PORT = process.env.PORT ?? '23201';

export default defineConfig({
  // Use the playwright-specific tsconfig that has no project-references.
  // Without this, Playwright 1.62 scans tsconfig.json and crashes on the
  // monorepo "references" array that points to ../../lib/api-client-react.
  tsconfig: './tsconfig.playwright.json',
  testDir: './e2e',
  // One worker so tests don't interfere with each other's localStorage state.
  workers: 1,
  retries: 1,
  timeout: 30_000,
  reporter: [['list'], ['json', { outputFile: 'e2e-results.json' }]],

  use: {
    baseURL: `http://localhost:${PORT}`,
    headless: true,
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
    ignoreHTTPSErrors: true,
  },

  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        // Use the NixOS-wrapped Chromium which has correct system library paths.
        // Playwright's bundled chrome-headless-shell fails with libgbm.so.1 missing
        // in the Replit shell container; the nix chromium package is properly wrapped.
        launchOptions: {
          executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || 'chromium',
          args: ['--no-sandbox', '--disable-setuid-sandbox'],
        },
      },
    },
  ],

  // Do NOT start a dev server — we rely on the running workflow.
});
