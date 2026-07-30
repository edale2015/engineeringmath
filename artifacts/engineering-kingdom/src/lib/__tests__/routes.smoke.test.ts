// @vitest-environment node
/**
 * Route smoke test — verifies all 22 routes (19 projects + 3 hub pages) return
 * valid HTML from the running Vite dev server. Uses fetch; no browser required.
 *
 * Requires the dev server to be running on PORT (defaults to 23201).
 */
import { describe, it, expect, beforeAll } from 'vitest';

const PORT = process.env.PORT ?? '23201';
const BASE = `http://localhost:${PORT}`;

const ROUTES = [
  // Hub pages
  '/',
  '/doll-studio',
  '/equations',
  // 19 project routes
  '/projects/spring-shot',
  '/projects/candy-tower',
  '/projects/beam-bridge',
  '/projects/suspension-bridge',
  '/projects/sailboat',
  '/projects/submarine',
  '/projects/blimp',
  '/projects/airplane',
  '/projects/helicopter',
  '/projects/quadcopter',
  '/projects/rocket',
  '/projects/launch-controller',
  '/projects/catapults',
  '/projects/hydraulic-arm',
  '/projects/water-turbine',
  '/projects/gear-train',
  '/projects/pendulum-clock',
  '/projects/crane',
  '/projects/rube-goldberg',
];

// Verify the dev server is actually reachable before running route tests.
// This test is skipped (not failed) when the server is not running.
let serverReachable = false;

beforeAll(async () => {
  try {
    const res = await fetch(BASE, { signal: AbortSignal.timeout(3000) });
    serverReachable = res.ok || res.status === 404; // 404 means server replied
  } catch {
    serverReachable = false;
  }
});

describe('SPA route smoke tests (requires dev server on PORT)', () => {
  it.each(ROUTES)('GET %s → 200 with HTML', async (route) => {
    if (!serverReachable) {
      console.warn(`⚠️  Dev server not reachable at ${BASE} — skipping ${route}`);
      return; // skip gracefully; CI without a server should not block unit CI
    }
    const res = await fetch(`${BASE}${route}`, { signal: AbortSignal.timeout(5000) });
    // Vite SPA serves index.html for all routes (200)
    expect(res.status).toBe(200);
    const text = await res.text();
    // Must contain a root div — the React app mount point
    expect(text).toContain('<div id="root"');
  });
});
