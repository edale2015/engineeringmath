// @ts-check
/**
 * Route smoke test — verifies all 19 project routes plus the three hub pages
 * open without console errors.
 *
 * Run with:  pnpm --filter @workspace/engineering-kingdom test:browser
 */
const { test, expect } = require('@playwright/test');

const ROUTES = [
  // Hub pages
  { path: '/', label: 'Kingdom Map' },
  { path: '/doll-studio', label: 'Doll Studio' },
  { path: '/equations', label: 'Equation Notebook' },
  // 19 project routes
  { path: '/projects/spring-shot', label: 'Spring Shot' },
  { path: '/projects/candy-tower', label: 'Candy Tower' },
  { path: '/projects/beam-bridge', label: 'Beam Bridge' },
  { path: '/projects/suspension-bridge', label: 'Suspension Bridge' },
  { path: '/projects/sailboat', label: 'Sailboat' },
  { path: '/projects/submarine', label: 'Submarine' },
  { path: '/projects/blimp', label: 'Blimp' },
  { path: '/projects/airplane', label: 'Airplane' },
  { path: '/projects/helicopter', label: 'Helicopter' },
  { path: '/projects/quadcopter', label: 'Quadcopter' },
  { path: '/projects/rocket', label: 'Rocket' },
  { path: '/projects/launch-controller', label: 'Launch Controller' },
  { path: '/projects/catapults', label: 'Catapults' },
  { path: '/projects/hydraulic-arm', label: 'Hydraulic Arm' },
  { path: '/projects/water-turbine', label: 'Water Turbine' },
  { path: '/projects/gear-train', label: 'Gear Train' },
  { path: '/projects/pendulum-clock', label: 'Pendulum Clock' },
  { path: '/projects/crane', label: 'Electric Crane' },
  { path: '/projects/rube-goldberg', label: 'Rube Goldberg' },
];

for (const route of ROUTES) {
  test(`${route.label} — opens without errors (${route.path})`, async ({ page }) => {
    /** @type {string[]} */
    const errors = [];
    page.on('console', msg => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('pageerror', err => errors.push(err.message));

    await page.goto(route.path, { waitUntil: 'domcontentloaded' });

    // Page must not be blank
    const body = await page.locator('body').textContent();
    expect((body ?? '').trim().length).toBeGreaterThan(10);

    // Filter out Vite HMR noise and favicon 404s
    const critical = errors.filter(
      e => !e.includes('[vite]') && !e.includes('favicon') && !e.includes('HMR'),
    );
    expect(critical, `Errors on ${route.path}: ${critical.join(' | ')}`).toHaveLength(0);
  });
}

test('Candy Tower — Safety Factor badge is visible', async ({ page }) => {
  await page.goto('/projects/candy-tower', { waitUntil: 'domcontentloaded' });
  await expect(page.getByTestId('safety-factor-display')).toBeVisible();
});

test('Candy Tower — all six tabs are present', async ({ page }) => {
  await page.goto('/projects/candy-tower', { waitUntil: 'domcontentloaded' });
  for (const tab of ['build', 'test', 'math', 'worked', 'calculus', 'optimize']) {
    await expect(page.getByTestId(`tab-${tab}`)).toBeVisible();
  }
});

test('Kingdom Map — shows at least one project card link', async ({ page }) => {
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  const links = page.locator('a[href*="/projects/"]');
  await expect(links.first()).toBeVisible();
});
