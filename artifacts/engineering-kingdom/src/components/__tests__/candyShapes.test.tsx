/**
 * candyShapes.test.tsx — Verifies TrussCanvas renders candy-shaped SVG
 * members (rotated rect pills) rather than plain <line> elements, and that
 * hover interaction produces a visible halo.
 *
 * Uses jsdom + @testing-library/react — no browser required.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, fireEvent, act } from '@testing-library/react';
import React from 'react';
import type { TowerState } from '@/lib/engines/towerModel';
import type { UseTowerStateReturn, TowerStateSnapshot } from '@/lib/hooks/useTowerState';

// ── Mocks ──────────────────────────────────────────────────────────────────────

vi.mock('@/lib/stateStore', () => ({
  useAppState: () => [
    {
      dolls: [{ id: 'test', name: 'Alex', learningLens: 'builder' }],
      activeDollIndex: 0,
      preferences: { soundEnabled: false, reducedMotion: false },
    },
    vi.fn(),
  ],
}));

vi.mock('@/lib/audio', () => ({
  playSnap: vi.fn(),
  playDelete: vi.fn(),
  playUndo: vi.fn(),
  playSuccess: vi.fn(),
}));

vi.mock('@/components/DollAvatar', () => ({
  default: (_props: unknown) => <div data-testid="doll-avatar" />,
}));

// ── Import component under test (after mocks) ─────────────────────────────────

import TrussCanvas from '@/components/TrussCanvas';

// ── Fixtures ───────────────────────────────────────────────────────────────────

/** A state with one active member per material (6 total). */
const MULTI_MAT_STATE: TowerState = {
  version: 1,
  nodes: [
    { id: 'n0', pos: { x: -3, y: 0 }, fx: 0, fy: 0 },
    { id: 'n1', pos: { x: -2, y: 0 }, fx: 0, fy: 0 },
    { id: 'n2', pos: { x: -1, y: 0 }, fx: 0, fy: 0 },
    { id: 'n3', pos: { x:  0, y: 0 }, fx: 0, fy: 0 },
    { id: 'n4', pos: { x:  1, y: 0 }, fx: 0, fy: 0 },
    { id: 'n5', pos: { x:  2, y: 0 }, fx: 0, fy: 0 },
    { id: 'n6', pos: { x: -3, y: 1 }, fx: 0, fy: 0 },
    { id: 'n7', pos: { x: -2, y: 1 }, fx: 0, fy: 0 },
    { id: 'n8', pos: { x: -1, y: 1 }, fx: 0, fy: 0 },
    { id: 'n9', pos: { x:  0, y: 1 }, fx: 0, fy: 0 },
    { id: 'n10', pos: { x: 1, y: 1 }, fx: 0, fy: 0 },
    { id: 'n11', pos: { x: 2, y: 1 }, fx: 0, fy: 0 },
  ],
  members: [
    { id: 'm-candy-cane',  nodeAId: 'n0',  nodeBId: 'n6',  kind: 'column',   active: true, isGhost: false, materialId: 'candy-cane',  area: 0.04, modulus: 1e9, tensileCapacity: 800, compressiveCapacity: 600, layers: 1, costPerMetre: 10 },
    { id: 'm-chocolate',   nodeAId: 'n1',  nodeBId: 'n7',  kind: 'column',   active: true, isGhost: false, materialId: 'chocolate',   area: 0.04, modulus: 8e8, tensileCapacity: 480, compressiveCapacity: 720, layers: 1, costPerMetre: 8  },
    { id: 'm-marshmallow', nodeAId: 'n2',  nodeBId: 'n8',  kind: 'column',   active: true, isGhost: false, materialId: 'marshmallow', area: 0.04, modulus: 1e8, tensileCapacity: 120, compressiveCapacity: 80,  layers: 1, costPerMetre: 4  },
    { id: 'm-wafer-stick', nodeAId: 'n3',  nodeBId: 'n9',  kind: 'column',   active: true, isGhost: false, materialId: 'wafer-stick', area: 0.04, modulus: 3e8, tensileCapacity: 200, compressiveCapacity: 320, layers: 1, costPerMetre: 6  },
    { id: 'm-licorice',    nodeAId: 'n4',  nodeBId: 'n10', kind: 'column',   active: true, isGhost: false, materialId: 'licorice',    area: 0.04, modulus: 2e8, tensileCapacity: 600, compressiveCapacity: 200, layers: 1, costPerMetre: 5  },
    { id: 'm-gummy-bear',  nodeAId: 'n5',  nodeBId: 'n11', kind: 'column',   active: true, isGhost: false, materialId: 'gummy-bear',  area: 0.04, modulus: 5e8, tensileCapacity: 320, compressiveCapacity: 240, layers: 1, costPerMetre: 12 },
    { id: 'm-ghost',       nodeAId: 'n0',  nodeBId: 'n1',  kind: 'beam',     active: false, isGhost: true, materialId: 'chocolate',   area: 0.04, modulus: 8e8, tensileCapacity: 480, compressiveCapacity: 720, layers: 1, costPerMetre: 8  },
  ],
  supports: [
    { id: 'sp0', nodeId: 'n0', type: 'pin' },
    { id: 'sp1', nodeId: 'n5', type: 'roller-y' },
  ],
  loads: [],
  materials: [
    { id: 'candy-cane',  name: 'Candy Cane',     colour: '#FF6B9D', modulus: 1e9, tensileStrength: 20e6, compressiveStrength: 15e6, costPerMetrePerLayer: 10, density: 1400 },
    { id: 'chocolate',   name: 'Chocolate Bar',  colour: '#7B4F2A', modulus: 8e8, tensileStrength: 12e6, compressiveStrength: 18e6, costPerMetrePerLayer: 8,  density: 1300 },
    { id: 'marshmallow', name: 'Marshmallow',    colour: '#FFF5E4', modulus: 1e8, tensileStrength: 3e6,  compressiveStrength: 2e6,  costPerMetrePerLayer: 4,  density: 500  },
    { id: 'wafer-stick', name: 'Wafer Stick',    colour: '#F5DEB3', modulus: 3e8, tensileStrength: 5e6,  compressiveStrength: 8e6,  costPerMetrePerLayer: 6,  density: 800  },
    { id: 'licorice',    name: 'Licorice',       colour: '#2D1B4E', modulus: 2e8, tensileStrength: 15e6, compressiveStrength: 5e6,  costPerMetrePerLayer: 5,  density: 1100 },
    { id: 'gummy-bear',  name: 'Gummy Bear',     colour: '#FF9F1C', modulus: 5e8, tensileStrength: 8e6,  compressiveStrength: 6e6,  costPerMetrePerLayer: 12, density: 1200 },
  ],
  activeDollId: null,
  simulation: {
    isPlaying: false, isSlowMotion: false, time: 0,
    actors: [], lastResult: null, hasFailed: false, displayMagnification: 50,
  },
} as unknown as TowerState;

function makeMockHook(state: TowerState = MULTI_MAT_STATE): UseTowerStateReturn {
  const snap: TowerStateSnapshot = { state, timestamp: Date.now(), label: 'test' };
  return {
    state,
    dispatch: vi.fn(),
    undo: vi.fn(), redo: vi.fn(),
    canUndo: false, canRedo: false,
    save: vi.fn(() => snap),
    restore: vi.fn(),
    reset: vi.fn(),
    historyLength: 0,
  };
}

// ── Tests ───────────────────────────────────────────────────────────────────────

describe('TrussCanvas — candy member rendering', () => {
  beforeEach(() => vi.clearAllMocks());

  it('active members produce <rect> elements (candy pill shape), not only <line>', () => {
    const { container } = render(
      <TrussCanvas towerHook={makeMockHook()} windForce={2000} />
    );
    // Each active non-ghost member renders a <g data-type="member"> containing <rect>s
    const memberDataGroups = container.querySelectorAll('g[data-type="member"]');
    // 6 active + 0 ghost (ghost uses <line> directly, not wrapped in [data-type] group)
    expect(memberDataGroups.length).toBe(6);
    memberDataGroups.forEach(g => {
      const rects = g.querySelectorAll('rect');
      // Minimum: drop-shadow rect + body rect + shine rect
      expect(rects.length).toBeGreaterThanOrEqual(2);
    });
  });

  it('ghost member renders as a dashed <line>, not a candy <rect>', () => {
    const { container } = render(
      <TrussCanvas towerHook={makeMockHook()} windForce={2000} />
    );
    // Ghost members skip the [data-type="member"] group entirely and render a <line>
    const dashedLines = container.querySelectorAll('line[stroke-dasharray]');
    expect(dashedLines.length).toBeGreaterThan(0);
  });

  it('each of the 6 candy materials produces at least two <rect> elements', () => {
    const { container } = render(
      <TrussCanvas towerHook={makeMockHook()} windForce={2000} />
    );
    const memberGroups = Array.from(container.querySelectorAll('g[data-type="member"]'));
    expect(memberGroups.length).toBe(6);
    // Every material group must have at minimum: shadow + body = 2 rects
    for (const g of memberGroups) {
      expect(g.querySelectorAll('rect').length).toBeGreaterThanOrEqual(2);
    }
  });

  it('candy body <rect> has an rx attribute (rounded pill ends), not a square bar', () => {
    const { container } = render(
      <TrussCanvas towerHook={makeMockHook()} windForce={2000} />
    );
    const memberGroup = container.querySelector('g[data-type="member"]')!;
    const rects = memberGroup.querySelectorAll('rect');
    // At least one rect should have rx set to a positive number (the pill shape)
    const pillRects = Array.from(rects).filter(r => {
      const rx = r.getAttribute('rx');
      return rx !== null && Number(rx) > 0;
    });
    expect(pillRects.length).toBeGreaterThan(0);
  });

  it('pointer-entering a member shows a hover halo (white fill rect) in its parent group', () => {
    const { container } = render(
      <TrussCanvas towerHook={makeMockHook()} windForce={2000} />
    );
    // The outer <g> that holds the member's onClick/onPointerEnter is the direct
    // parent of <g data-type="member">
    const innerGroup = container.querySelector('g[data-type="member"]')!;
    const outerG = innerGroup.parentElement as Element;

    act(() => {
      fireEvent.pointerEnter(outerG);
    });

    // After hovering, the outer group should contain a hover halo rect
    const hoverHalo = outerG.querySelector('rect[fill="rgba(255,255,255,0.55)"]');
    expect(hoverHalo).not.toBeNull();
  });

  it('hover halo disappears after pointer leaves the member', () => {
    const { container } = render(
      <TrussCanvas towerHook={makeMockHook()} windForce={2000} />
    );
    const innerGroup = container.querySelector('g[data-type="member"]')!;
    const outerG = innerGroup.parentElement as Element;

    act(() => { fireEvent.pointerEnter(outerG); });
    // Halo should be visible
    expect(outerG.querySelector('rect[fill="rgba(255,255,255,0.55)"]')).not.toBeNull();

    act(() => { fireEvent.pointerLeave(outerG); });
    // Halo should be gone
    expect(outerG.querySelector('rect[fill="rgba(255,255,255,0.55)"]')).toBeNull();
  });
});
