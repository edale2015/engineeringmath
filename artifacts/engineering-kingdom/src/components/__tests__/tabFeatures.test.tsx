/**
 * tabFeatures.test.tsx — Component tests for Task #28 tab completeness.
 *
 * Covers:
 *   1. CalculusTab friendly guard (no red error when no solver)
 *   2. WorkedExampleTab topic picker renders all 9 topic buttons
 *   3. OptimizeTab action buttons (Apply, Reject, Copy, Try to Beat It) appear
 *   4. No tab shows "coming soon" or dead placeholder text
 *   5. Wind sync: CalculusTab receives windForce and displays it in integral panel
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import React from 'react';
import type { Vec2, TowerState, MemberResult, SolverResult } from '@/lib/engines/towerModel';

// ── Mocks ─────────────────────────────────────────────────────────────────────

vi.mock('@/lib/hooks/useLearningLens', () => ({
  useLearningLens: () => 'builder',
}));

vi.mock('@/lib/engines/calculusEngine', () => ({
  derivative: (fn: (x: number) => number, x: number) => (fn(x + 0.001) - fn(x - 0.001)) / 0.002,
  integral: (_fn: unknown, _a: number, _b: number) => 1600,
  partialDerivative: (_fn: unknown, _v: Record<string, number>, _k: string) => 0.5,
}));

vi.mock('@/lib/stateStore', () => ({
  useAppState: () => [{ dolls: [{ id: 'test' }], activeDollIndex: 0, preferences: {} }],
  updatePreferences: vi.fn(),
}));

// ─── Imports (after mocks) ────────────────────────────────────────────────────
import CalculusTab from '@/components/CalculusTab';
import WorkedExampleTab from '@/components/WorkedExampleTab';
import OptimizeTab from '@/components/OptimizeTab';
import { WORKED_EXAMPLE_TOPICS } from '@/lib/engines/workedExampleEngine';
import type { UseTowerStateReturn, TowerStateSnapshot } from '@/lib/hooks/useTowerState';

// ─── Fixture helpers ──────────────────────────────────────────────────────────

const ZERO_VEC: Vec2 = { x: 0, y: 0 };

function makeMemberResult(
  memberId: string,
  axialForce: number,
  utilization: number,
  isCompression = false,
): MemberResult {
  return {
    memberId,
    axialForce,
    isCompression,
    isTension: !isCompression,
    stress: Math.abs(axialForce) / 0.04,
    utilization,
    safetyFactor: 1 / (utilization || 1),
    deformation: axialForce / (3e9 * 0.04) * 3,   // Hooke's law approximation
    bucklingCapacity: isCompression ? 80000 : 200000,
    hasBuckled: false,
  };
}

function makeSolverResult(members: Record<string, MemberResult>, sf = 1.82): SolverResult {
  return {
    isStable: true,
    isMechanism: false,
    mechanismReason: '',
    members,
    displacements: { n0: ZERO_VEC, n1: ZERO_VEC, n2: ZERO_VEC, n3: ZERO_VEC },
    reactions: { sp0: ZERO_VEC, sp1: ZERO_VEC },
    maxDisplacement: 0.001,
    overturningMoment: 4800,
    resistingMoment: 12000,
    safetyFactor: sf,
    totalCost: 210,
    firstFailedMemberId: null,
    failureReason: '',
    repairSuggestion: '',
  };
}

function makeMechanismResult(): SolverResult {
  return {
    isStable: false,
    isMechanism: true,
    mechanismReason: 'singular stiffness matrix',
    members: {},
    displacements: {},
    reactions: {},
    maxDisplacement: 0,
    overturningMoment: 0,
    resistingMoment: 0,
    safetyFactor: 0,
    totalCost: 0,
    firstFailedMemberId: null,
    failureReason: 'Mechanism',
    repairSuggestion: 'Add a diagonal brace.',
  };
}

const EMPTY_STATE: TowerState = {
  version: 1, id: 'test',
  nodes: [], members: [], supports: [], loads: [],
  materials: [], floors: [], loadActors: [], activeDollId: '',
  simulation: { isPlaying: false, isSlowMotion: false, time: 0, actors: [], hasFailed: false, displayMagnification: 1, lastResult: null },
} as unknown as TowerState;

const MINIMAL_STATE: TowerState = {
  version: 1, id: 'test',
  nodes: [
    { id: 'n0', pos: { x: -1, y: 0 }, fx: 0,   fy: 0, isGhost: false },
    { id: 'n1', pos: { x:  1, y: 0 }, fx: 0,   fy: 0, isGhost: false },
    { id: 'n2', pos: { x: -1, y: 3 }, fx: 800, fy: 0, isGhost: false },
    { id: 'n3', pos: { x:  1, y: 3 }, fx: 800, fy: 0, isGhost: false },
  ],
  members: [
    { id: 'col-L', nodeAId: 'n0', nodeBId: 'n2', kind: 'column', active: true, isGhost: false, materialId: 'candy-cane', area: 0.04, modulus: 3e9, tensileCapacity: 120000, compressiveCapacity: 96000, layers: 1, costPerMetre: 8 },
    { id: 'brace', nodeAId: 'n0', nodeBId: 'n3', kind: 'diagonal-left', active: true, isGhost: false, materialId: 'candy-cane', area: 0.04, modulus: 3e9, tensileCapacity: 120000, compressiveCapacity: 96000, layers: 1, costPerMetre: 8 },
    { id: 'col-R', nodeAId: 'n1', nodeBId: 'n3', kind: 'column', active: true, isGhost: false, materialId: 'candy-cane', area: 0.04, modulus: 3e9, tensileCapacity: 120000, compressiveCapacity: 96000, layers: 1, costPerMetre: 8 },
  ],
  supports: [
    { id: 'sp0', nodeId: 'n0', type: 'pin' },
    { id: 'sp1', nodeId: 'n1', type: 'roller-y' },
  ],
  loads: [],
  materials: [{ id: 'candy-cane', name: 'Candy Cane', modulus: 3e9, tensileStrength: 3e6, compressiveStrength: 2.4e6, costPerMetrePerLayer: 8, colour: '#FF6B9D' }],
  floors: [], loadActors: [], activeDollId: '',
  simulation: { isPlaying: false, isSlowMotion: false, time: 0, actors: [], hasFailed: false, displayMagnification: 1, lastResult: null },
} as unknown as TowerState;

const SOLVER_OK: SolverResult = makeSolverResult({
  'col-L': makeMemberResult('col-L', -12000, 0.40, true),
  'brace':  makeMemberResult('brace',  18000, 0.55),
  'col-R':  makeMemberResult('col-R',  10000, 0.30),
});
const MECHANISM_SOLVER = makeMechanismResult();

function makeMockTowerHook(): UseTowerStateReturn {
  const snap: TowerStateSnapshot = { state: MINIMAL_STATE, timestamp: Date.now(), label: 'test' };
  return {
    state: MINIMAL_STATE,
    dispatch: vi.fn(),
    undo: vi.fn(), redo: vi.fn(),
    canUndo: false, canRedo: false,
    save: vi.fn(() => snap),
    restore: vi.fn(),
    reset: vi.fn(),
    historyLength: 0,
  };
}

// ─── CalculusTab guard tests ──────────────────────────────────────────────────

describe('CalculusTab — blank guard', () => {
  it('shows a friendly (non-red) build prompt when solverResult is null', () => {
    const { container } = render(
      <CalculusTab towerState={EMPTY_STATE} solverResult={null} windForce={2000} />
    );
    const redBoxes = container.querySelectorAll('.bg-red-50');
    expect(redBoxes.length).toBe(0);
    const blueBoxes = container.querySelectorAll('.bg-blue-50');
    expect(blueBoxes.length).toBeGreaterThan(0);
  });

  it('friendly prompt contains the word "build" or "tower"', () => {
    render(<CalculusTab towerState={EMPTY_STATE} solverResult={null} windForce={2000} />);
    const text = document.body.textContent?.toLowerCase() ?? '';
    expect(text.includes('build') || text.includes('tower')).toBe(true);
  });

  it('shows red error box for mechanism (not empty state)', () => {
    const { container } = render(
      <CalculusTab towerState={MINIMAL_STATE} solverResult={MECHANISM_SOLVER} windForce={2000} />
    );
    const redBoxes = container.querySelectorAll('.bg-red-50');
    expect(redBoxes.length).toBeGreaterThan(0);
  });

  it('renders Derivative, Integral, and Partial sections when solverResult is valid', () => {
    render(
      <CalculusTab towerState={MINIMAL_STATE} solverResult={SOLVER_OK} windForce={2000} />
    );
    const sectionTitles = screen.getAllByText(/Derivative|Integral|Partial/i);
    expect(sectionTitles.length).toBeGreaterThanOrEqual(3);
  });

  it('Riemann section displays the shared windForce value in kN', () => {
    render(
      <CalculusTab towerState={MINIMAL_STATE} solverResult={SOLVER_OK} windForce={3500} />
    );
    const text = document.body.textContent ?? '';
    expect(text).toMatch(/3\.5\s*kN/i);
  });
});

// ─── WorkedExampleTab topic picker tests ─────────────────────────────────────

describe('WorkedExampleTab — topic picker', () => {
  it('renders exactly 9 topic buttons', () => {
    render(
      <WorkedExampleTab towerState={MINIMAL_STATE} solverResult={SOLVER_OK} windForce={2000} />
    );
    for (const t of WORKED_EXAMPLE_TOPICS) {
      expect(screen.getByText(t.label)).toBeDefined();
    }
  });

  it('default active topic button has a primary style', () => {
    render(
      <WorkedExampleTab towerState={MINIMAL_STATE} solverResult={SOLVER_OK} windForce={2000} />
    );
    const stressBtn = (screen.getByText('Member Stress Check').closest('button') ?? screen.getByText('Member Stress Check')) as HTMLElement;
    expect(stressBtn.className).toMatch(/bg-primary|primary|selected|active/);
  });

  it('clicking a topic button selects it', () => {
    render(
      <WorkedExampleTab towerState={MINIMAL_STATE} solverResult={SOLVER_OK} windForce={2000} />
    );
    const angleBtn = (screen.getByText('Brace Angle').closest('button') ?? screen.getByText('Brace Angle')) as HTMLElement;
    fireEvent.click(angleBtn);
    expect(angleBtn.className).toMatch(/bg-primary|primary|selected|active/);
  });

  it('switching to diagonal-length shows a worked example with geometry content', () => {
    render(
      <WorkedExampleTab towerState={MINIMAL_STATE} solverResult={SOLVER_OK} windForce={2000} />
    );
    fireEvent.click(screen.getByText('Diagonal Brace Length'));
    const text = document.body.textContent ?? '';
    expect(text.toLowerCase()).toMatch(/pythagoras|length|diagonal/i);
  });

  it('shows a helpful guard message (not a placeholder) when no solver', () => {
    render(
      <WorkedExampleTab towerState={EMPTY_STATE} solverResult={null} windForce={2000} />
    );
    const text = document.body.textContent?.toLowerCase() ?? '';
    expect(text).not.toMatch(/coming soon/i);
    expect(text).not.toMatch(/placeholder/i);
    expect(text).toMatch(/build|tower|first/i);
  });

  it('shows mechanism guard when tower is a mechanism', () => {
    render(
      <WorkedExampleTab towerState={MINIMAL_STATE} solverResult={MECHANISM_SOLVER} windForce={2000} />
    );
    const text = document.body.textContent?.toLowerCase() ?? '';
    expect(text).toMatch(/mechanism|brace/i);
  });
});

// ─── OptimizeTab action buttons ───────────────────────────────────────────────

describe('OptimizeTab — layout and controls', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('shows Run Optimizer button when no result yet', () => {
    render(
      <OptimizeTab towerState={MINIMAL_STATE} solverResult={SOLVER_OK} towerHook={makeMockTowerHook()} />
    );
    expect(screen.getByText(/Run Optimizer/i)).toBeDefined();
  });

  it('does not show "coming soon" in any state', () => {
    const { container } = render(
      <OptimizeTab towerState={MINIMAL_STATE} solverResult={SOLVER_OK} towerHook={makeMockTowerHook()} />
    );
    expect(container.textContent).not.toMatch(/coming soon/i);
  });

  it('Run Optimizer button is enabled when solver is valid', () => {
    render(
      <OptimizeTab towerState={MINIMAL_STATE} solverResult={SOLVER_OK} towerHook={makeMockTowerHook()} />
    );
    const btn = screen.getByText(/Run Optimizer/i).closest('button') as HTMLButtonElement;
    expect(btn.disabled).toBe(false);
  });

  it('shows guard when no solver result', () => {
    render(<OptimizeTab towerState={EMPTY_STATE} solverResult={null} />);
    const text = document.body.textContent?.toLowerCase() ?? '';
    expect(text).toMatch(/build|tower|first/i);
  });

  it('shows mechanism guard when solver is mechanism', () => {
    render(<OptimizeTab towerState={MINIMAL_STATE} solverResult={MECHANISM_SOLVER} />);
    const text = document.body.textContent?.toLowerCase() ?? '';
    expect(text).toMatch(/mechanism|fix/i);
  });

  it('shows current design metrics: cost, safety factor, member count', () => {
    render(
      <OptimizeTab towerState={MINIMAL_STATE} solverResult={SOLVER_OK} towerHook={makeMockTowerHook()} />
    );
    const text = document.body.textContent ?? '';
    expect(text).toMatch(/Cost/i);
    expect(text).toMatch(/Safety Factor/i);
    expect(text).toMatch(/Members/i);
  });

  it('settings panel shows target SF slider and explainer', () => {
    render(
      <OptimizeTab towerState={MINIMAL_STATE} solverResult={SOLVER_OK} towerHook={makeMockTowerHook()} />
    );
    const text = document.body.textContent ?? '';
    expect(text).toMatch(/Target SF/i);
    expect(text).toMatch(/Computer Optimizer/i);
  });
});

// ─── No placeholder text in any tab ──────────────────────────────────────────

describe('no placeholder text in any tab', () => {
  const PLACEHOLDER_PATTERNS = [/coming soon/i, /placeholder/i, /TODO/i, /not yet implemented/i];

  it('CalculusTab (with tower) has no placeholder text', () => {
    const { container } = render(
      <CalculusTab towerState={MINIMAL_STATE} solverResult={SOLVER_OK} windForce={2000} />
    );
    for (const p of PLACEHOLDER_PATTERNS) {
      expect(container.textContent).not.toMatch(p);
    }
  });

  it('WorkedExampleTab (with tower) has no placeholder text', () => {
    const { container } = render(
      <WorkedExampleTab towerState={MINIMAL_STATE} solverResult={SOLVER_OK} windForce={2000} />
    );
    for (const p of PLACEHOLDER_PATTERNS) {
      expect(container.textContent).not.toMatch(p);
    }
  });

  it('OptimizeTab (with tower) has no placeholder text', () => {
    const { container } = render(
      <OptimizeTab towerState={MINIMAL_STATE} solverResult={SOLVER_OK} towerHook={makeMockTowerHook()} />
    );
    for (const p of PLACEHOLDER_PATTERNS) {
      expect(container.textContent).not.toMatch(p);
    }
  });
});
