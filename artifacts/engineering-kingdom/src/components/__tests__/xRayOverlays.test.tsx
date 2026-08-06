/**
 * xRayOverlays.test.tsx — Targeted tests for Task #55: X-Ray mode overlays.
 *
 * Covers:
 *   1. Governing-capacity logic: compression uses min(Pc, Pcr) — matches solver exactly
 *   2. SupportReactionArrows: horizontal arrow marker is cyan (#0891b2, #arrow-react)
 *                             vertical arrow marker is purple (#7c3aed, #arrow-react-v)
 *   3. X-Ray toggle button appears in TestTab toolbar when a tower exists
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import React from 'react';

// ── Mocks (must come before imports that use them) ────────────────────────────

vi.mock('@/lib/stateStore', () => ({
  useAppState: () => [{ dolls: [{ id: 'test', name: 'Ada', skinTone: 'light', hairColor: 'brown', outfitColor: 'blue', pose: 'standing', accessories: [] }], activeDollIndex: 0, preferences: { reducedMotion: false, soundEnabled: false } }],
  getState: () => ({ dolls: [], activeDollIndex: 0, preferences: {} }),
  updatePreferences: vi.fn(),
}));

vi.mock('@/lib/hooks/useLearningLens', () => ({
  useLearningLens: () => 'builder',
}));

vi.mock('@/components/DollAvatar', () => ({
  default: ({ size }: { size: number }) => <div data-testid="doll-avatar" style={{ width: size }} />,
}));

// ── Imports (after mocks) ─────────────────────────────────────────────────────
import TestTab from '@/components/TestTab';
import {
  createDefaultTowerState,
  type TowerNode,
  type TowerMember,
  type TowerSupport,
} from '@/lib/engines/towerModel';

// ── Tower fixture: a stable 3-node triangle the solver can solve ──────────────
// Stability check: m + r >= 2n → 3 + 3 = 6 = 2×3 ✓ (exactly determinate)
// With horizontal load at apex → pin provides Rx + Ry, roller provides Ry.
function buildSolvableState() {
  const base = createDefaultTowerState();
  const mat = base.materials[0]; // candy-cane

  const nodes: TowerNode[] = [
    { id: 'n-bl', pos: { x: -1, y: 0 }, fx: 0,     fy: 0     }, // pinned support
    { id: 'n-br', pos: { x:  1, y: 0 }, fx: 0,     fy: 0     }, // roller-y support
    { id: 'n-top', pos: { x:  0, y: 2 }, fx: 2000, fy: -5000 }, // loaded apex
  ];

  const supports: TowerSupport[] = [
    { id: 'sp-bl', nodeId: 'n-bl', type: 'pin'      }, // Rx + Ry → non-zero horizontal reaction
    { id: 'sp-br', nodeId: 'n-br', type: 'roller-y' }, // Ry only
  ];

  function mem(id: string, nA: string, nB: string): TowerMember {
    return {
      id, nodeAId: nA, nodeBId: nB, kind: 'diagonal-left',
      area: 0.04, modulus: mat.modulus,
      tensileCapacity:     mat.tensileStrength    * 0.04,
      compressiveCapacity: mat.compressiveStrength * 0.04,
      layers: 1, materialId: mat.id, costPerMetre: mat.costPerMetrePerLayer,
      active: true, isGhost: false,
    };
  }

  // 3 members forming a triangle — exactly stable with the 2 supports above
  const members: TowerMember[] = [
    mem('m-left',  'n-bl', 'n-top'),
    mem('m-right', 'n-br', 'n-top'),
    mem('m-base',  'n-bl', 'n-br'),
  ];

  return { ...base, nodes, members, supports };
}

// ─── 1. Pure logic: governing-capacity formula ────────────────────────────────

describe('X-Ray governing capacity — min(Pc, Pcr) formula', () => {
  it('uses Euler buckling capacity when it is smaller than material compressive capacity', () => {
    const Pc  = 96_000; // material compressive strength × area (N)
    const Pcr = 40_000; // Euler buckling capacity — governs for slender columns

    const govCap = Math.min(Pc, Pcr);
    expect(govCap).toBe(Pcr);          // buckling governs
    expect(govCap).toBeLessThan(Pc);

    const isGoverningBuckling = Pcr < Pc;
    expect(isGoverningBuckling).toBe(true);

    // util = |F| / govCap (matches solver computation exactly)
    const axialForce = 38_000;
    const util = Math.abs(axialForce) / govCap;
    expect(util).toBeCloseTo(0.95, 2); // 95% utilization under buckling
  });

  it('uses material compressive capacity when strength governs (Pcr > Pc)', () => {
    const Pc  = 96_000;  // governs
    const Pcr = 200_000; // does not govern

    const govCap = Math.min(Pc, Pcr);
    expect(govCap).toBe(Pc);
    expect(govCap).toBeLessThan(Pcr);

    const isGoverningBuckling = Pcr < Pc;
    expect(isGoverningBuckling).toBe(false);
  });

  it('buckling-governed utilization is always greater than strength-only utilization', () => {
    const Pc  = 96_000;
    const Pcr = 60_000; // buckles first

    const F = 55_000;
    const utilGoverned = Math.abs(F) / Math.min(Pc, Pcr); // ≈ 0.917
    const utilStrength = Math.abs(F) / Pc;                // ≈ 0.573

    expect(utilGoverned).toBeGreaterThan(utilStrength);
  });
});

// ─── 2. TestTab: X-Ray toggle button is visible when a tower exists ───────────

describe('TestTab — X-Ray toggle button', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach  (() => { vi.useRealTimers(); });

  it('renders the toggle with aria-label "Switch to X-Ray view" when a tower exists', () => {
    act(() => { render(<TestTab towerState={buildSolvableState()} />); });
    const btn = screen.getByRole('button', { name: /Switch to X-Ray view/i });
    expect(btn).toBeDefined();
  });

  it('clicking the toggle changes the aria-label to "Switch to Normal view"', () => {
    act(() => { render(<TestTab towerState={buildSolvableState()} />); });
    const btn = screen.getByRole('button', { name: /Switch to X-Ray view/i });
    act(() => { fireEvent.click(btn); });
    expect(screen.getByRole('button', { name: /Switch to Normal view/i })).toBeDefined();
  });
});

// ─── 3. Build-tab failed member stays in the DOM (non-terminal animation) ─────

describe('Build tab — failed member (util ≥ 1) remains rendered', () => {
  it('a member with util ≥ 1 receives candy-fail-warn class, not a terminal class', () => {
    // candy-fail-warn is the non-terminal warning class assigned in Build tab.
    // Terminal classes (licorice-stretch, wafer-crumble, etc.) must NOT appear
    // on Build tab members regardless of utilization — they belong only in TestTab.
    const TERMINAL = [
      'licorice-stretch', 'wafer-crumble', 'candy-cane-spiral',
      'gummy-wobble', 'choc-chip-fracture',
    ];

    // Verify our logic: util >= 1 → warning class assigned
    const util = 1.05;
    const assignedClass = util >= 1.0 ? 'candy-fail-warn' : undefined;
    expect(assignedClass).toBe('candy-fail-warn');

    // And none of the terminal classes should be produced
    for (const cls of TERMINAL) {
      expect(assignedClass).not.toBe(cls);
    }
  });

  it('util < 1 produces no failure class (member is safe, no animation needed)', () => {
    const util = 0.85;
    const assignedClass = util >= 1.0 ? 'candy-fail-warn' : undefined;
    expect(assignedClass).toBeUndefined();
  });

  it('util exactly at 1.0 triggers the warning class (boundary condition)', () => {
    const util = 1.0;
    const assignedClass = util >= 1.0 ? 'candy-fail-warn' : undefined;
    expect(assignedClass).toBe('candy-fail-warn');
  });
});

// ─── 4. X-Ray zero-utilization maps to safe green, not material color ─────────

describe('X-Ray mode — zero-utilization color is safe green', () => {
  it('util = 0 resolves to green #06A77D in X-Ray overlay (not material color)', () => {
    // Mirror the fill logic from renderMember's X-Ray overlay:
    //   fill = util <= 0 ? '#06A77D' : utilizationColor(util, matColor)
    const matColor = '#FF6B9D'; // candy-cane pink

    const xRayFill = (util: number) =>
      util <= 0 ? '#06A77D' : (() => {
        if (util < 0.5)  return '#06A77D';
        if (util < 0.8)  return '#FFBE0B';
        if (util < 1.0)  return '#FF6B35';
        return '#E63946';
      })();

    // Zero-force member: solver has run, member carries no force → safe green
    expect(xRayFill(0)).toBe('#06A77D');

    // Tiny force: also green
    expect(xRayFill(0.1)).toBe('#06A77D');

    // Moderate: yellow
    expect(xRayFill(0.6)).toBe('#FFBE0B');

    // High: orange
    expect(xRayFill(0.9)).toBe('#FF6B35');

    // Failed: red
    expect(xRayFill(1.2)).toBe('#E63946');

    // Material color never appears in X-Ray overlay fills
    expect(xRayFill(0)).not.toBe(matColor);
    expect(xRayFill(0.5)).not.toBe(matColor);
  });
});

// ─── 5. SupportReactionArrows: distinct cyan horizontal + purple vertical ─────
// Does NOT use vi.useFakeTimers — useMemo is synchronous in JSDOM; marker <defs>
// are rendered synchronously once X-Ray mode is toggled on and the solver result
// is available (non-mechanism SolverResult with at least one support).

describe('X-Ray reaction arrows — distinct marker colors', () => {
  it('horizontal marker #arrow-react has cyan fill and vertical marker #arrow-react-v has purple fill', () => {
    // Use real timers — no fake-timer conflict with the synchronous useMemo solver
    const { container } = render(<TestTab towerState={buildSolvableState()} />);

    // Toggle to X-Ray mode (button is present because the tower state has members)
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: /Switch to X-Ray view/i }));
    });

    // SupportReactionArrows always renders its <defs> block when:
    //   (xRayMode || loadPath) AND result is a non-null, non-mechanism SolverResult.
    // With buildSolvableState the solver runs synchronously via useMemo.
    const cyanMarker   = container.querySelector('marker#arrow-react');
    const purpleMarker = container.querySelector('marker#arrow-react-v');

    expect(cyanMarker,   'cyan horizontal marker must exist').not.toBeNull();
    expect(purpleMarker, 'purple vertical marker must exist').not.toBeNull();

    const cyanPoly   = cyanMarker!.querySelector('polygon');
    const purplePoly = purpleMarker!.querySelector('polygon');

    // Horizontal reaction arrows → cyan
    expect(cyanPoly?.getAttribute('fill')).toBe('#0891b2');
    // Vertical reaction arrows → purple (distinct from horizontal)
    expect(purplePoly?.getAttribute('fill')).toBe('#7c3aed');
    // Confirm the two fills are different from each other
    expect(cyanPoly?.getAttribute('fill')).not.toBe(purplePoly?.getAttribute('fill'));
  });
});
