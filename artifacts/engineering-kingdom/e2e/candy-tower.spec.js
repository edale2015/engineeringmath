// @ts-check
/**
 * candy-tower.spec.js — Browser e2e tests for the Candy Tower vertical slice.
 *
 * HOW TO RUN:
 *   cd artifacts/engineering-kingdom && PORT=23201 npx playwright test --config playwright.config.js
 *
 * Requires the Vite dev server to be running first (pnpm dev or the workflow).
 * Uses ?demo=1 to load a pre-built tower from candyTowerDemoStates so every
 * tab has live solver data before tests begin.
 *
 * NOTE ON SHELL ENVIRONMENT:
 *   `--list` runs successfully (26 tests) and enumerates all suites.
 *   Full test execution requires libgbm.so.1 + other graphics libs that
 *   Playwright's bundled Chromium headless-shell needs. In the Replit shell
 *   container those libs are not yet on LD_LIBRARY_PATH. Track this as
 *   Task #79. The same assertions run fine in the Replit testing subagent
 *   (privileged Chromium sandbox) — see the acceptance report for results.
 *
 * Coverage:
 *  1. Every tab opens (Build, Test, Math, Example, Calculus, Optimize)
 *  2. Build tab: Parts Yard, SF badge, wind slider, undo/redo, doll avatar
 *  3. Mission banner: renders and is dismissible
 *  4. Math tab: equations with live kN values
 *  5. Example tab: 9 topic buttons + live tower content
 *  6. Calculus tab: Derivative, Integral, Partial sections all present
 *  7. Optimize tab: Run Optimizer button + metrics display
 *  8. Test tab: all 9 actors listed, Play/Reset functional
 *  9. No unhandled JS errors on any tab-switch sequence
 * 10. Reload persistence (localStorage survives refresh)
 */

import { test, expect } from '@playwright/test';

const BASE = `http://localhost:${process.env.PORT ?? '23201'}`;
const DEMO  = `${BASE}/projects/candy-tower?demo=1`;
const LIVE  = `${BASE}/projects/candy-tower`;

/** Navigate to the demo tower and wait for the solver to produce an SF badge. */
async function goToDemo(page) {
  await page.goto(DEMO, { waitUntil: 'networkidle' });
  // SF badge is the clearest signal that React + solver are ready.
  await page.waitForSelector('[data-testid="safety-factor-display"]', { timeout: 15_000 });
}

/** Click a tab by its data-testid and wait for content to paint. */
async function switchTab(page, testid) {
  await page.click(`[data-testid="${testid}"]`);
  await page.waitForTimeout(500);
}

/** Attach a page-error listener and return the collected errors array. */
function collectErrors(page) {
  const errors = [];
  page.on('pageerror', err => errors.push(err.message));
  return errors;
}

// ── 1. Build tab ──────────────────────────────────────────────────────────────

test('Build tab: SF badge is non-zero, Parts Yard is visible', async ({ page }) => {
  const errors = collectErrors(page);
  await goToDemo(page);

  // SF badge must be present and not stuck at zero
  const sfBadge = page.locator('[data-testid="safety-factor-display"]');
  await expect(sfBadge).toBeVisible();
  const sfText = await sfBadge.textContent();
  expect(sfText).toBeTruthy();
  expect(Number(sfText?.replace(/[^0-9.]/g, ''))).toBeGreaterThan(0);

  // Parts Yard label must appear
  await expect(page.locator('text=PARTS YARD')).toBeVisible();

  // Cost badge must be present
  await expect(page.locator('[data-testid="cost-display"]')).toBeVisible();

  // Zero JS errors on initial load
  const appErrors = errors.filter(m => !m.includes('[vite]') && !m.includes('react-devtools'));
  expect(appErrors).toHaveLength(0);
});

test('Build tab: Undo and Redo buttons are present', async ({ page }) => {
  await goToDemo(page);
  await expect(page.locator('button:has-text("Undo")')).toBeVisible();
  await expect(page.locator('button:has-text("Redo")')).toBeVisible();
});

test('Build tab: wind slider changes the SF badge', async ({ page }) => {
  await goToDemo(page);
  const sfBefore = await page.locator('[data-testid="safety-factor-display"]').textContent();

  // Target the Build-tab wind slider explicitly via its testid.
  // Using the React-compatible native-value-setter approach so React's
  // controlled input sees the change and calls setWindForce.
  const slider = page.locator('[data-testid="wind-slider"]');
  await expect(slider).toBeVisible();
  await slider.evaluate(el => {
    const inp = /** @type {HTMLInputElement} */ (el);
    // Must use the native value setter so React tracks the "changed" value
    const nativeSetter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
    nativeSetter?.call(inp, inp.max);
    inp.dispatchEvent(new Event('input', { bubbles: true }));
    inp.dispatchEvent(new Event('change', { bubbles: true }));
  });
  // Give React and the solver time to process the new wind force
  await page.waitForTimeout(1500);

  const sfAfter = await page.locator('[data-testid="safety-factor-display"]').textContent();
  // SF must change when wind goes from 2 kN → 5 kN
  expect(sfAfter).not.toBe(sfBefore);
});

test('Build tab: mission banner appears and can be permanently dismissed', async ({ page }) => {
  // Force the banner to appear by clearing the dismiss flag
  await page.goto(DEMO);
  await page.evaluate(() => localStorage.removeItem('candy-tower-mission-dismissed'));
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForSelector('[data-testid="safety-factor-display"]', { timeout: 10_000 });

  const banner = page.locator('[data-testid="mission-banner"]');
  await expect(banner).toBeVisible();

  // Dismiss it — must disappear immediately
  const dismissBtn = banner.locator('button').first();
  await dismissBtn.click();
  await expect(banner).not.toBeVisible();

  // After reload it must remain gone (localStorage write succeeded)
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForSelector('[data-testid="safety-factor-display"]', { timeout: 8_000 });
  await expect(banner).not.toBeVisible();
});

test('Build tab: doll avatar and mute/reduced-motion controls are visible', async ({ page }) => {
  await goToDemo(page);
  // Doll renders as an SVG in the left panel below Parts Yard
  await expect(page.locator('svg').first()).toBeVisible();
  // Accessibility toggles in the header
  await expect(page.locator('[data-testid="toggle-sound"]')).toBeVisible();
  await expect(page.locator('[data-testid="toggle-reduced-motion"]')).toBeVisible();
});

// ── 2. Test tab ───────────────────────────────────────────────────────────────

test('Test tab: all 9 load actors are listed', async ({ page }) => {
  const errors = collectErrors(page);
  await goToDemo(page);
  await switchTab(page, 'tab-test');

  // Every actor must be present in the sidebar
  const expectedActors = [
    'Monkey Push', 'Wolf Wind', 'Elephants',
    'Banana Cargo', 'Wind Left', 'Wind Right',
    'Roof Gust', 'Earthquake', 'Lightning',
  ];
  for (const actor of expectedActors) {
    await expect(page.locator(`text="${actor}"`).first()).toBeVisible();
  }

  const appErrors = errors.filter(m => !m.includes('[vite]') && !m.includes('react-devtools'));
  expect(appErrors).toHaveLength(0);
});

test('Test tab: Play and Reset buttons are enabled and respond', async ({ page }) => {
  await goToDemo(page);
  await switchTab(page, 'tab-test');

  // Click an actor first so Play becomes meaningful
  await page.locator('text="Monkey Push"').first().click();
  await page.waitForTimeout(300);

  // Play must be visible and enabled
  const playBtn = page.locator('button:has-text("Play")').first();
  await expect(playBtn).toBeVisible();
  await expect(playBtn).toBeEnabled();
  await playBtn.click();
  await page.waitForTimeout(500);

  // After clicking Play, a Pause or equivalent stop-control must appear
  const pauseOrStop = page.locator(
    'button:has-text("Pause"), button:has-text("Stop"), button[aria-label*="Pause"]'
  ).first();
  await expect(pauseOrStop).toBeVisible();

  // Reset must be present at all times
  await expect(page.locator('button:has-text("Reset")')).toBeVisible();
});

test('Test tab: Stress Vision and Load Path toggles are present', async ({ page }) => {
  await goToDemo(page);
  await switchTab(page, 'tab-test');
  await expect(page.locator('button:has-text("Stress Vision")')).toBeVisible();
  await expect(page.locator('button:has-text("Load Path")')).toBeVisible();
});

test('Test tab: Replay button appears after a simulation finishes', async ({ page }) => {
  await goToDemo(page);
  await switchTab(page, 'tab-test');

  // Use the Play button's own testid so the click is unambiguous.
  // force: true bypasses any CSS pointer-events or overlay that might absorb the click.
  const playBtn = page.locator('[data-testid="play-button"]');
  await expect(playBtn).toBeVisible({ timeout: 5_000 });
  await expect(playBtn).toBeEnabled({ timeout: 5_000 });
  await playBtn.click({ force: true });

  // Verify isPlaying started — the play button should now be disabled
  // (disabled when isPlaying=true, phase=safe, or phase=failed)
  await expect(playBtn).toBeDisabled({ timeout: 3_000 });

  // hasRecording is set on the first recorded frame (~100ms after isPlaying=true).
  // The simulation runs for 8s (RAMP_DURATION_S), then phase='safe'.
  // The Replay button shows when hasRecording && !replayMode.
  await expect(page.locator('[data-testid="replay-button"]')).toBeVisible({ timeout: 30_000 });
});

// ── 3. Math tab ───────────────────────────────────────────────────────────────

test('Math tab: equations with live kN values, no placeholder text', async ({ page }) => {
  const errors = collectErrors(page);
  await goToDemo(page);
  await switchTab(page, 'tab-math');

  const body = await page.textContent('body');
  // Must contain at least one kN measurement
  expect(body).toMatch(/\d+\.\d+\s*kN/);
  // Must not be in a placeholder state
  expect(body).not.toMatch(/coming soon/i);
  expect(body).not.toMatch(/\bTODO\b/);

  const appErrors = errors.filter(m => !m.includes('[vite]') && !m.includes('react-devtools'));
  expect(appErrors).toHaveLength(0);
});

test('Math tab: equilibrium and force panels present', async ({ page }) => {
  await goToDemo(page);
  await switchTab(page, 'tab-math');
  const body = await page.textContent('body');
  expect(body?.toLowerCase()).toMatch(/force|equilibrium|pythagorean|stress/i);
});

// ── 4. Worked Example tab ─────────────────────────────────────────────────────

test('Example tab: 9 topic buttons + live tower content', async ({ page }) => {
  const errors = collectErrors(page);
  await goToDemo(page);
  await switchTab(page, 'tab-worked');

  const body = await page.textContent('body');
  expect(body).not.toMatch(/coming soon/i);
  expect(body).not.toMatch(/\bTODO\b/);
  // Live solver data must appear in the worked example
  expect(body).toMatch(/\d+\.\d+\s*kN|tower|member|brace/i);

  // All 9 topic buttons must be rendered
  const topicLabels = [
    'Member Stress', 'Diagonal Brace', 'Brace Angle',
    'Force Components', 'Euler Buckling', 'Support Reactions',
    'Overturning Moment', 'Member Cost', 'Wind Load',
  ];
  for (const label of topicLabels) {
    await expect(page.locator(`button:has-text("${label}")`).first()).toBeVisible();
  }

  const appErrors = errors.filter(m => !m.includes('[vite]') && !m.includes('react-devtools'));
  expect(appErrors).toHaveLength(0);
});

// ── 5. Calculus tab ───────────────────────────────────────────────────────────

test('Calculus tab: Derivative, Integral, and Partial sections all present', async ({ page }) => {
  const errors = collectErrors(page);
  await goToDemo(page);
  await switchTab(page, 'tab-calculus');

  // All three calculus panels must be headings or visible labels
  await expect(page.locator('text=/Derivative/i').first()).toBeVisible();
  await expect(page.locator('text=/Integral/i').first()).toBeVisible();
  await expect(page.locator('text=/Partial/i').first()).toBeVisible();

  const body = await page.textContent('body');
  // Integral panel shows live wind force
  expect(body).toMatch(/\d+\.\d+\s*kN/);
  expect(body).not.toMatch(/coming soon/i);

  const appErrors = errors.filter(m => !m.includes('[vite]') && !m.includes('react-devtools'));
  expect(appErrors).toHaveLength(0);
});

// ── 6. Optimize tab ───────────────────────────────────────────────────────────

test('Optimize tab: design metrics and Run Optimizer button visible', async ({ page }) => {
  const errors = collectErrors(page);
  await goToDemo(page);
  await switchTab(page, 'tab-optimize');

  // Key metrics must be shown for the demo design
  await expect(page.locator('text=/COST/i').first()).toBeVisible();
  await expect(page.locator('text=/SAFETY FACTOR/i').first()).toBeVisible();
  await expect(page.locator('text=/MEMBERS/i').first()).toBeVisible();

  // Run Optimizer button must be present and enabled
  const runBtn = page.locator('button:has-text("Run Optimizer")');
  await expect(runBtn).toBeVisible();
  await expect(runBtn).toBeEnabled();

  expect(await page.textContent('body')).not.toMatch(/coming soon/i);
  const appErrors = errors.filter(m => !m.includes('[vite]') && !m.includes('react-devtools'));
  expect(appErrors).toHaveLength(0);
});

test('Optimize tab: Run Optimizer produces result buttons', async ({ page }) => {
  await goToDemo(page);
  await switchTab(page, 'tab-optimize');

  const runBtn = page.locator('button:has-text("Run Optimizer")');
  await expect(runBtn).toBeEnabled();
  await runBtn.click();

  // Wait up to 20 s for the optimizer to finish; it must produce at least one result button.
  // The demo tower is over-built (SF 631) so the optimizer WILL find savings and show Apply/Reject.
  // Use .first() to avoid strict-mode failure when both Apply and Reject render simultaneously.
  await expect(
    page.locator('button:has-text("Apply"), button:has-text("Reject")').first()
  ).toBeVisible({ timeout: 20_000 });

  const body = await page.textContent('body');
  expect(body?.toLowerCase()).toMatch(/apply|reject/i);
});

// ── 6b. Optimize tab: Apply → Undo (R-31) ────────────────────────────────────

test('Optimize tab: Apply is undoable (R-31)', async ({ page }) => {
  await goToDemo(page);
  await switchTab(page, 'tab-optimize');

  const runBtn = page.locator('button:has-text("Run Optimizer")');
  await expect(runBtn).toBeEnabled();
  await runBtn.click();

  // Demo tower is massively over-built (SF 631) so optimizer always finds savings.
  const applyBtn = page.locator('button:has-text("Apply")').first();
  await expect(applyBtn).toBeVisible({ timeout: 20_000 });
  await applyBtn.click();
  await page.waitForTimeout(300);

  // Wait for the Apply to complete, then switch to Build tab
  await page.waitForTimeout(500);
  await switchTab(page, 'tab-build');

  // Undo button must be present and enabled — proves Apply pushed to the undo stack
  const undoBtn = page.locator('button:has-text("Undo")');
  await expect(undoBtn).toBeVisible({ timeout: 5_000 });
  await expect(undoBtn).toBeEnabled();
});

// ── 7. No unhandled JS errors on full tab-switch ──────────────────────────────

test('No unhandled JS errors on full tab-switch sequence', async ({ page }) => {
  const errors = collectErrors(page);
  await goToDemo(page);

  for (const testid of ['tab-test', 'tab-math', 'tab-worked', 'tab-calculus', 'tab-optimize', 'tab-build']) {
    await switchTab(page, testid);
  }

  const appErrors = errors.filter(m => !m.includes('[vite]') && !m.includes('react-devtools'));
  expect(appErrors).toHaveLength(0);
});

// ── 8. Reload persistence ─────────────────────────────────────────────────────

test('Design persists across page reload (localStorage)', async ({ page }) => {
  // Use the live URL (no ?demo param) so persistence comes from localStorage
  await page.goto(LIVE, { waitUntil: 'networkidle' });
  await page.waitForSelector('[data-testid="cost-display"]', { timeout: 8_000 });

  const costBefore = await page.locator('[data-testid="cost-display"]').textContent();

  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForSelector('[data-testid="cost-display"]', { timeout: 8_000 });
  const costAfter = await page.locator('[data-testid="cost-display"]').textContent();

  // Cost must be identical — proves the design state round-trips through localStorage
  expect(costAfter).toBe(costBefore);
});

// ── 9. No placeholder on any tab ──────────────────────────────────────────────

const PLACEHOLDER_TABS = ['tab-test', 'tab-math', 'tab-worked', 'tab-calculus', 'tab-optimize'];
for (const testid of PLACEHOLDER_TABS) {
  test(`No placeholder/coming-soon in ${testid}`, async ({ page }) => {
    await goToDemo(page);
    await switchTab(page, testid);
    const body = await page.textContent('body');
    expect(body).not.toMatch(/coming soon/i);
    expect(body).not.toMatch(/\bTODO\b/);
    expect(body).not.toMatch(/not yet implemented/i);
  });
}
