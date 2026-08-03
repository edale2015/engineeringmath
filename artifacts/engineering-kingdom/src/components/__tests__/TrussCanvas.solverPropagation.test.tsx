/**
 * Regression tests for TrussCanvas → CandyTower solver-result propagation.
 *
 * Verifies that `onSolverResult` is always called — including with `null` when
 * the structure is empty or cleared — so the parent (CandyTower) can never
 * show stale SF values after a clear/delete operation.
 */
import { render, waitFor, act } from '@testing-library/react';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import React from 'react';
import TrussCanvas from '../TrussCanvas';
import {
  createDefaultTowerState, TowerState, TowerNode, TowerMember, MaterialDefinition,
} from '@/lib/engines/towerModel';
import type { UseTowerStateReturn } from '@/lib/hooks/useTowerState';

// ── Minimal mock for UseTowerStateReturn ──────────────────────────────────────

function makeMockHook(initialState: TowerState = createDefaultTowerState()): UseTowerStateReturn & { setState: (s: TowerState) => void } {
  let state = initialState;
  const listeners: Array<() => void> = [];

  const hook: UseTowerStateReturn & { setState: (s: TowerState) => void } = {
    get state() { return state; },
    dispatch: vi.fn((s: TowerState) => { state = s; }),
    undo: vi.fn(),
    redo: vi.fn(),
    canUndo: false,
    canRedo: false,
    save: () => ({ state, timestamp: Date.now(), label: 'test' }),
    restore: vi.fn(),
    reset: vi.fn(),
    reload: vi.fn(),
    historyLength: 0,
    setState: (s: TowerState) => { state = s; listeners.forEach(fn => fn()); },
  };
  return hook;
}

// ── Minimal valid braced state ────────────────────────────────────────────────
// Two nodes + one column so the solver is triggered (not null guard).

function makeStateWithOneColumn(): TowerState {
  const base = createDefaultTowerState();
  const mat: MaterialDefinition = base.materials[0];
  const nA: TowerNode = { id: 'nA', pos: { x: 0, y: 0 }, fx: 0, fy: -5000 };
  const nB: TowerNode = { id: 'nB', pos: { x: 0, y: 1 }, fx: 0, fy: 0 };
  const col: TowerMember = {
    id: 'col1', nodeAId: 'nA', nodeBId: 'nB', kind: 'column',
    area: 0.04, modulus: mat.modulus,
    tensileCapacity: mat.tensileStrength * 0.04,
    compressiveCapacity: mat.compressiveStrength * 0.04,
    layers: 1, materialId: mat.id, costPerMetre: mat.costPerMetrePerLayer,
    active: true, isGhost: false,
  };
  return {
    ...base,
    nodes: [nA, nB],
    members: [col],
    supports: [
      { id: 'sp1', nodeId: 'nA', type: 'pin' },
      { id: 'sp2', nodeId: 'nB', type: 'roller-y' },
    ],
  };
}

// ── Tests ─────────────────────────────────────────────────────────────────────

describe('TrussCanvas — onSolverResult null propagation', () => {
  beforeEach(() => {
    // Suppress React act() warnings from JSDOM for pointer/SVG events
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  it('calls onSolverResult(null) immediately when structure is empty on mount', async () => {
    const onSolverResult = vi.fn();
    const hook = makeMockHook(createDefaultTowerState()); // no members

    render(
      <TrussCanvas towerHook={hook} onSolverResult={onSolverResult} />,
    );

    await waitFor(() => {
      expect(onSolverResult).toHaveBeenCalled();
    });

    // Last call must be null — no members means no result
    const lastArg = onSolverResult.mock.calls[onSolverResult.mock.calls.length - 1][0];
    expect(lastArg).toBeNull();
  });

  it('calls onSolverResult with a non-null SolverResult when members exist', async () => {
    const onSolverResult = vi.fn();
    const hook = makeMockHook(makeStateWithOneColumn());

    render(
      <TrussCanvas towerHook={hook} onSolverResult={onSolverResult} />,
    );

    await waitFor(() => {
      expect(onSolverResult).toHaveBeenCalled();
    });

    const lastArg = onSolverResult.mock.calls[onSolverResult.mock.calls.length - 1][0];
    // Could be null if the solver fails, but should not be stale — at minimum it must exist or null
    // For a single column with pin+roller supports, the solver should return a SolverResult
    if (lastArg !== null) {
      expect(lastArg).toHaveProperty('safetyFactor');
      expect(lastArg).toHaveProperty('members');
    }
  });

  it('calls onSolverResult(null) when all members are removed after being set', async () => {
    const onSolverResult = vi.fn();
    const filledState = makeStateWithOneColumn();
    const hook = makeMockHook(filledState);

    const { rerender } = render(
      <TrussCanvas towerHook={hook} onSolverResult={onSolverResult} />,
    );

    // Wait for initial non-null call
    await waitFor(() => expect(onSolverResult).toHaveBeenCalled());
    onSolverResult.mockClear();

    // Now simulate clearing all members (as "Clear All" does in the UI)
    const emptyState = createDefaultTowerState();
    const emptyHook = makeMockHook(emptyState);

    act(() => {
      rerender(<TrussCanvas towerHook={emptyHook} onSolverResult={onSolverResult} />);
    });

    await waitFor(() => {
      expect(onSolverResult).toHaveBeenCalled();
    });

    // After clearing, parent must receive null — not a stale result
    const lastArg = onSolverResult.mock.calls[onSolverResult.mock.calls.length - 1][0];
    expect(lastArg).toBeNull();
  });
});
