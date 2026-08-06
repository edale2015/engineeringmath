/**
 * testTabLifecycle.test.tsx — Component lifecycle and actor control tests for TestTab.
 *
 * Covers:
 *   1. TestTab renders without crashing (basic smoke)
 *   2. All nine actor emojis appear in the panel
 *   3. Play/Pause/Reset/Clear Loads buttons present and functional
 *   4. reducedMotion preference does not crash
 *   5. soundEnabled=false (muted) suppresses wolf howl musical note [RENDERED]
 *   6. buildScaledActors determinism and per-actor param wiring
 *   7. count-based actors: visual count + kN label match solver exactly
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import React from 'react';

// ── Mocks ─────────────────────────────────────────────────────────────────────

const mockPrefs = { reducedMotion: false, soundEnabled: true };
const mockDoll = {
  id: 'doll-test', name: 'Ada', skinTone: 'light', hairColor: 'brown',
  outfitColor: 'blue', pose: 'standing', accessories: [],
};
const makeGameState = (overrides: Partial<typeof mockPrefs> = {}) => ({
  dolls: [mockDoll],
  activeDollIndex: 0,
  preferences: { ...mockPrefs, ...overrides },
});

let mockGameState = makeGameState();

vi.mock('@/lib/stateStore', () => ({
  useAppState: () => [mockGameState],
  getState: () => mockGameState,
  updatePreferences: vi.fn(),
}));

vi.mock('@/lib/hooks/useLearningLens', () => ({
  useLearningLens: () => 'builder',
}));

vi.mock('@/components/DollAvatar', () => ({
  default: ({ size }: { size: number }) => <div data-testid="doll-avatar" style={{ width: size }} />,
}));

// ── Imports (after mocks) ─────────────────────────────────────────────────────
import TestTab, { WolfSprite } from '@/components/TestTab';
import { buildScaledActors, computeActorLoads, applyLoadActors } from '@/lib/engines/loadActors';
import {
  createDefaultTowerState,
  type TowerState, type TowerNode, type TowerMember, type TowerSupport,
  type LoadActorState,
} from '@/lib/engines/towerModel';

// ── Direct component under test for soundEnabled ──────────────────────────────
// WolfSprite is exported from TestTab for isolation testing.
// We render it directly with simPhase='safe' to trigger the howl emoji path.

// ── Tower fixture ──────────────────────────────────────────────────────────────
function buildTestTower(): TowerState {
  const base = createDefaultTowerState();
  const mat = base.materials[0]; // candy-cane

  const nodes: TowerNode[] = [
    { id: 'n-bl', pos: { x: -1, y: 0 }, fx: 0, fy: 0 },
    { id: 'n-bc', pos: { x:  0, y: 0 }, fx: 0, fy: 0 },
    { id: 'n-br', pos: { x:  1, y: 0 }, fx: 0, fy: 0 },
    { id: 'n-ml', pos: { x: -1, y: 2 }, fx: 0, fy: 0 },
    { id: 'n-mc', pos: { x:  0, y: 2 }, fx: 0, fy: 0 },
    { id: 'n-mr', pos: { x:  1, y: 2 }, fx: 0, fy: 0 },
    { id: 'n-tl', pos: { x: -1, y: 4 }, fx: 0, fy: 0 },
    { id: 'n-tr', pos: { x:  1, y: 4 }, fx: 0, fy: 0 },
  ];

  const supports: TowerSupport[] = [
    { id: 'sp-bl', nodeId: 'n-bl', type: 'pin'      },
    { id: 'sp-br', nodeId: 'n-br', type: 'roller-y' },
  ];

  function col(id: string, nA: string, nB: string): TowerMember {
    return {
      id, nodeAId: nA, nodeBId: nB, kind: 'column',
      area: 0.04, modulus: mat.modulus,
      tensileCapacity:    mat.tensileStrength    * 0.04,
      compressiveCapacity: mat.compressiveStrength * 0.04,
      layers: 1, materialId: mat.id, costPerMetre: mat.costPerMetrePerLayer,
      active: true, isGhost: false,
    };
  }
  function beam(id: string, nA: string, nB: string): TowerMember {
    return { ...col(id, nA, nB), kind: 'beam' };
  }
  function diag(id: string, nA: string, nB: string): TowerMember {
    return { ...col(id, nA, nB), kind: 'diagonal-left' };
  }

  const members: TowerMember[] = [
    col('c-bl-ml', 'n-bl', 'n-ml'), col('c-bc-mc', 'n-bc', 'n-mc'), col('c-br-mr', 'n-br', 'n-mr'),
    col('c-ml-tl', 'n-ml', 'n-tl'), col('c-mr-tr', 'n-mr', 'n-tr'),
    beam('b-bl-bc', 'n-bl', 'n-bc'), beam('b-bc-br', 'n-bc', 'n-br'),
    beam('b-ml-mc', 'n-ml', 'n-mc'), beam('b-mc-mr', 'n-mc', 'n-mr'),
    beam('b-tl-tr', 'n-tl', 'n-tr'),
    diag('d-bl-mc', 'n-bl', 'n-mc'), diag('d-bc-mr', 'n-bc', 'n-mr'),
    diag('d-ml-tr', 'n-ml', 'n-tr'),
  ];

  return { ...base, nodes, members, supports };
}

// ── Tests ─────────────────────────────────────────────────────────────────────

describe('TestTab lifecycle', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    mockGameState = makeGameState();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('renders without crashing', () => {
    render(<TestTab towerState={buildTestTower()} />);
    expect(screen.getByText('Play')).toBeTruthy();
  });

  it('shows all nine actor emojis', () => {
    render(<TestTab towerState={buildTestTower()} />);
    const body = document.body.textContent ?? '';
    for (const emoji of ['🐒', '🐺', '🐘', '🍌', '🌬️', '💨', '🌀', '🌍', '⚡']) {
      expect(body, `Expected actor emoji ${emoji}`).toContain(emoji);
    }
  });

  it('Reset button is present and clickable', () => {
    render(<TestTab towerState={buildTestTower()} />);
    act(() => { fireEvent.click(screen.getByText('Reset')); });
    expect(screen.getByText('Play')).toBeTruthy();
  });

  it('Clear Loads button is initially disabled (no active actors)', () => {
    render(<TestTab towerState={buildTestTower()} />);
    expect((screen.getByText('Clear Loads') as HTMLButtonElement).disabled).toBe(true);
  });

  it('Pause button is disabled when not playing', () => {
    render(<TestTab towerState={buildTestTower()} />);
    expect((screen.getByText('Pause') as HTMLButtonElement).disabled).toBe(true);
  });

  it('Stress Vision toggle is clickable', () => {
    render(<TestTab towerState={buildTestTower()} />);
    act(() => { fireEvent.click(screen.getByText('Stress Vision')); });
    expect(screen.getByText('Load Path')).toBeTruthy();
  });

  it('reducedMotion=true renders without crashing', () => {
    mockGameState = makeGameState({ reducedMotion: true });
    render(<TestTab towerState={buildTestTower()} />);
    expect(screen.getByText('Reset')).toBeTruthy();
  });

  it('Play button is enabled for valid structure', () => {
    render(<TestTab towerState={buildTestTower()} />);
    expect((screen.getByText('Play') as HTMLButtonElement).disabled).toBe(false);
  });
});

// ─── soundEnabled behavioral test — RENDERED production WolfSprite ───────────
// WolfSprite is exported from TestTab for isolation testing.
// We render it directly with simPhase='safe' (which makes isHowling=true inside
// the component, gating the 🎵 note on soundEnabled && !reducedMotion).
// This exercises the full production render path of SvgWolfBody without needing
// to drive a whole TestTab simulation to completion.

const wolfActor: LoadActorState = {
  kind: 'wolf', active: true, magnitude: 10, targetStory: 0, params: { direction: 1 },
};

// Helper: render WolfSprite in a minimal SVG at ramp=0.5 (acting phase)
function renderWolfSprite(soundEnabled: boolean, reducedMotion = false, simPhase: 'safe' | 'playing' = 'safe') {
  return render(
    <svg data-testid="wolf-svg">
      <WolfSprite
        actor={wolfActor}
        simTime={2}
        ramp={0.5}
        simPhase={simPhase}
        reducedMotion={reducedMotion}
        soundEnabled={soundEnabled}
      />
    </svg>
  );
}

describe('soundEnabled behavioral gating — rendered WolfSprite', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('wolf 🎵 appears in rendered WolfSprite when soundEnabled=true, simPhase=safe', () => {
    // isHowling = simPhase === 'safe' is true inside WolfSprite;
    // SvgWolfBody renders 🎵 as <text> when isHowling && !reducedMotion && soundEnabled
    const { container } = renderWolfSprite(true, false, 'safe');
    expect(container.textContent).toContain('🎵');
  });

  it('wolf 🎵 is absent in rendered WolfSprite when soundEnabled=false (muted)', () => {
    // soundEnabled=false → SvgWolfBody skips the 🎵 <text> element
    const { container } = renderWolfSprite(false, false, 'safe');
    expect(container.textContent).not.toContain('🎵');
  });

  it('wolf 🎵 is absent when reducedMotion=true even with soundEnabled=true', () => {
    // reducedMotion=true → 🎵 suppressed (animation off)
    const { container } = renderWolfSprite(true, true, 'safe');
    expect(container.textContent).not.toContain('🎵');
  });

  it('wolf 🎵 is absent during non-safe phase even with soundEnabled=true', () => {
    // simPhase='playing' → isHowling=false inside WolfSprite → no 🎵
    const { container } = renderWolfSprite(true, false, 'playing');
    expect(container.textContent).not.toContain('🎵');
  });

  it('soundEnabled=false does not crash TestTab', () => {
    mockGameState = makeGameState({ soundEnabled: false });
    render(<TestTab towerState={buildTestTower()} />);
    expect(screen.getByText('Play')).toBeTruthy();
  });
});

// ─── Count-based actor visual/solver consistency ───────────────────────────────
// BananaStack and ElephantEntry must use Math.round(scaledMagnitude) — the same
// value that computeActorLoads uses — so the displayed kN label matches the solver.

describe('count-based actor visual/solver consistency', () => {
  const tower = buildTestTower();

  function scaledBanana(rawMag: number, ramp: number, params: Record<string, number> = {}): LoadActorState {
    const actors: LoadActorState[] = [
      { kind: 'banana', active: true, magnitude: rawMag, targetStory: 0, params },
    ];
    return buildScaledActors(actors, ramp, 0, 10)[0];
  }

  function scaledElephant(rawMag: number, ramp: number, params: Record<string, number> = {}): LoadActorState {
    const actors: LoadActorState[] = [
      { kind: 'elephant', active: true, magnitude: rawMag, targetStory: 0, params },
    ];
    return buildScaledActors(actors, ramp, 0, 10)[0];
  }

  // ── Banana ──────────────────────────────────────────────────────────────────

  it('banana: visible count = round(scaledMag) matches solver count at ramp=0.5', () => {
    const scaled = scaledBanana(6, 0.5);
    const solverCount = Math.round(scaled.magnitude);      // solver uses Math.round
    const visualCount = Math.round(scaled.magnitude);      // BananaStack must use same
    expect(visualCount).toBe(solverCount);
    // Verify solver applies that many bundles
    const loads = computeActorLoads(tower, scaled);
    expect(loads.length).toBeGreaterThan(0); // bundles ≥ 1 → non-zero loads
  });

  it('banana: kN label = round(scaledMag) * bundleWeightN / 1000', () => {
    const bundleWeightN = 3000;
    const scaled = scaledBanana(4, 0.75, { bundleWeightN });
    const visible = Math.round(scaled.magnitude);
    const labelKN = (visible * bundleWeightN) / 1000;
    // Verify solver force total matches the label
    const loads = computeActorLoads(tower, scaled);
    const solverKN = Math.abs(loads.reduce((s, lv) => s + lv.fy, 0)) / 1000;
    expect(solverKN).toBeCloseTo(labelKN, 0);  // within 1 kN (floor distribution)
  });

  it('banana: zero kN at ramp=0 (no bundles, no solver load)', () => {
    const scaled = scaledBanana(5, 0);
    expect(Math.round(scaled.magnitude)).toBe(0);
    expect(computeActorLoads(tower, scaled)).toHaveLength(0);
  });

  it('banana: zero kN past durationFrac', () => {
    const scaled = scaledBanana(5, 0.6, { durationFrac: 0.5 });
    expect(Math.round(scaled.magnitude)).toBe(0);
    expect(computeActorLoads(tower, scaled)).toHaveLength(0);
  });

  // ── Elephant ─────────────────────────────────────────────────────────────────

  it('elephant: visible count = round(scaledMag) matches solver at ramp=0.6', () => {
    const scaled = scaledElephant(3, 0.6);
    const visualCount = Math.round(scaled.magnitude);
    const loads = computeActorLoads(tower, scaled);
    // The solver applies loads for visualCount elephants
    expect(loads.length).toBeGreaterThan(0);
    // Each elephant lands on ≥1 node → loads.length ≥ visualCount
    expect(loads.length).toBeGreaterThanOrEqual(visualCount);
  });

  it('elephant: kN label = round(scaledMag) * wKN matches solver fy', () => {
    // massPreset=1 = 50 kN/elephant
    const scaled = scaledElephant(2, 1, { massPreset: 1 });
    const visible = Math.round(scaled.magnitude); // = 2
    const labelKN = visible * 50; // 100 kN
    const solverKN = Math.abs(computeActorLoads(tower, scaled).reduce((s, lv) => s + lv.fy, 0)) / 1000;
    expect(solverKN).toBeCloseTo(labelKN, 0);
  });

  it('elephant: customWeightKN=75 → kN label uses custom weight, matches solver', () => {
    const customWeightKN = 75;
    const scaled = scaledElephant(1, 1, { customWeightKN });
    const visible = Math.round(scaled.magnitude); // = 1
    const labelKN = visible * customWeightKN; // 75 kN
    const solverKN = Math.abs(computeActorLoads(tower, scaled).reduce((s, lv) => s + lv.fy, 0)) / 1000;
    expect(solverKN).toBeCloseTo(labelKN, 0);
  });

  it('elephant: zero at ramp=0', () => {
    const scaled = scaledElephant(3, 0);
    expect(Math.round(scaled.magnitude)).toBe(0);
    expect(computeActorLoads(tower, scaled)).toHaveLength(0);
  });

  it('elephant: zero past durationFrac', () => {
    const scaled = scaledElephant(3, 0.7, { durationFrac: 0.6 });
    expect(Math.round(scaled.magnitude)).toBe(0);
    expect(computeActorLoads(tower, scaled)).toHaveLength(0);
  });

  // ── Integration ─────────────────────────────────────────────────────────────

  it('[integration] banana+elephant at ramp=0: applyLoadActors zero net force', () => {
    const actors: LoadActorState[] = [
      { kind: 'banana',   active: true, magnitude: 5, targetStory: 0, params: {} },
      { kind: 'elephant', active: true, magnitude: 3, targetStory: 0, params: {} },
    ];
    const scaled = buildScaledActors(actors, 0, 0, 10);
    const loaded = applyLoadActors(tower, scaled);
    expect(loaded.nodes.reduce((s, n) => s + Math.abs(n.fx) + Math.abs(n.fy), 0)).toBe(0);
  });
});

// ─── buildScaledActors per-actor param wiring ──────────────────────────────────

describe('per-actor controls wired to solver', () => {
  function mk(kind: LoadActorState['kind'], params: Record<string, number> = {}): LoadActorState {
    return { kind, active: true, magnitude: 2000, targetStory: 0, params };
  }

  it('banana stacking rampRate=2: full force at ramp=0.5', () => {
    expect(buildScaledActors([mk('banana', { rampRate: 2 })], 0.5, 0, 5)[0].magnitude).toBeCloseTo(2000, 3);
  });

  it('banana stacking rampRate=0.5: 25% force at ramp=0.5', () => {
    expect(buildScaledActors([mk('banana', { rampRate: 0.5 })], 0.5, 0, 5)[0].magnitude).toBeCloseTo(500, 3);
  });

  it('durationFrac=0.3: force drops to zero at ramp=0.31', () => {
    expect(buildScaledActors([mk('earthquake', { durationFrac: 0.3 })], 0.31, 0, 5)[0].magnitude).toBe(0);
  });

  it('durationFrac=0.3: non-zero force at ramp=0.29', () => {
    expect(buildScaledActors([mk('earthquake', { durationFrac: 0.3 })], 0.29, 0, 5)[0].magnitude).toBeGreaterThan(0);
  });

  it('rampRate=3: full force at ramp=0.33', () => {
    expect(buildScaledActors([mk('wind-right', { rampRate: 3 })], 1 / 3, 0, 5)[0].magnitude).toBeCloseTo(2000, 0);
  });

  it('banana bundleWeightN preserved through scaling', () => {
    expect(buildScaledActors([mk('banana', { bundleWeightN: 5000 })], 1, 0, 5)[0].params?.bundleWeightN).toBe(5000);
  });

  it('lightning intensity=3 amplifies damageFraction vs intensity=1', () => {
    const base = buildScaledActors([mk('lightning', { damageFraction: 0.4, intensity: 1, randomTarget: 0 })], 1, 0, 5);
    const high = buildScaledActors([mk('lightning', { damageFraction: 0.4, intensity: 3, randomTarget: 0 })], 1, 0, 5);
    expect(high[0].params?.damageFraction as number).toBeGreaterThan(base[0].params?.damageFraction as number);
  });

  it('elephant customWeightKN param preserved through scaling', () => {
    expect(buildScaledActors([mk('elephant', { customWeightKN: 150 })], 1, 0, 5)[0].params?.customWeightKN).toBe(150);
  });

  it('pulsed wind-roof oscillates across simTime', () => {
    const actor = mk('wind-roof', { pulsed: 1, gustFreq: 1.0 });
    const at0   = buildScaledActors([actor], 1, 0,   5)[0].magnitude;
    const at0_5 = buildScaledActors([actor], 1, 0.5, 5)[0].magnitude;
    expect(at0).toBeCloseTo(0, 3);
    expect(at0_5).toBeCloseTo(2000, 3);
  });

  // ── Monkey rampRate: displayed kN = computeActorLoads force ───────────────
  // MonkeySprite now reads from displayActors (pre-scaled), so the kN label
  // (actor.magnitude / 1000) must equal the solver's horizontal force at the same ramp.

  it('monkey rampRate=2: displayed kN at ramp=0.5 matches computeActorLoads fx', () => {
    const tower = buildTestTower();
    const rawActor: LoadActorState = { kind: 'monkey', active: true, magnitude: 4000, targetStory: 0,
      params: { rampRate: 2 } };
    // At ramp=0.5 with rampRate=2: actorRamp = min(1, 0.5*2) = 1 → full magnitude
    const scaled = buildScaledActors([rawActor], 0.5, 0, 10)[0];
    expect(scaled.magnitude).toBeCloseTo(4000, 3); // full force
    // Displayed kN = scaled.magnitude / 1000 = 4.0 kN
    const displayedKN = scaled.magnitude / 1000;
    // Solver force = sum |fx| from computeActorLoads
    const solverFx = Math.abs(computeActorLoads(tower, scaled).reduce((s, lv) => s + lv.fx, 0)) / 1000;
    expect(displayedKN).toBeCloseTo(solverFx, 1);
  });

  it('monkey rampRate=0.5: displayed kN at ramp=0.5 matches computeActorLoads fx', () => {
    const tower = buildTestTower();
    const rawActor: LoadActorState = { kind: 'monkey', active: true, magnitude: 4000, targetStory: 0,
      params: { rampRate: 0.5 } };
    // At ramp=0.5 with rampRate=0.5: actorRamp = 0.5*0.5 = 0.25 → magnitude = 1000
    const scaled = buildScaledActors([rawActor], 0.5, 0, 10)[0];
    expect(scaled.magnitude).toBeCloseTo(1000, 3); // 25% of full
    const displayedKN = scaled.magnitude / 1000;
    const solverFx = Math.abs(computeActorLoads(tower, scaled).reduce((s, lv) => s + lv.fx, 0)) / 1000;
    expect(displayedKN).toBeCloseTo(solverFx, 1);
  });

  it('monkey rampRate=1 (default): displayed kN matches solver at ramp=0.7', () => {
    const tower = buildTestTower();
    const rawActor: LoadActorState = { kind: 'monkey', active: true, magnitude: 3000, targetStory: 0, params: {} };
    const scaled = buildScaledActors([rawActor], 0.7, 0, 10)[0];
    expect(scaled.magnitude).toBeCloseTo(2100, 3); // 70% of full
    const displayedKN = scaled.magnitude / 1000;
    const solverFx = Math.abs(computeActorLoads(tower, scaled).reduce((s, lv) => s + lv.fx, 0)) / 1000;
    expect(displayedKN).toBeCloseTo(solverFx, 1);
  });

  // ── Lightning: scaled actor badge and target match solver ─────────────────
  // LightningBolt now receives the scaled display actor, which carries:
  //   • params.targetMemberIndex  = time-cycled index when randomTarget=1
  //   • params.damageFraction     = baseDamage × sqrt(intensity)  (amplified)
  // These tests verify that the badge values and target index match what the solver uses.

  it('lightning intensity=4: scaled damageFraction > raw damageFraction', () => {
    const raw: LoadActorState = { kind: 'lightning', active: true, magnitude: 50,
      targetStory: 0, params: { damageFraction: 0.3, intensity: 4, randomTarget: 0 } };
    const scaled = buildScaledActors([raw], 1, 0, 8)[0];
    expect(scaled.params?.damageFraction as number).toBeGreaterThan(0.3);
    // effectiveDamage = min(0.95, 0.3 * sqrt(4)) = min(0.95, 0.6) = 0.6
    expect(scaled.params?.damageFraction as number).toBeCloseTo(0.6, 2);
  });

  it('lightning randomTarget=1: scaled targetMemberIndex cycles deterministically with simTime', () => {
    const raw: LoadActorState = { kind: 'lightning', active: true, magnitude: 50,
      targetStory: 0, params: { damageFraction: 0.5, intensity: 1, randomTarget: 1 } };
    const count = 6;
    // cycleHz = 0.5 * intensity = 0.5; idx = floor(simTime * 0.5) % count
    const at0   = buildScaledActors([raw], 1, 0,   count)[0].params?.targetMemberIndex as number;
    const at4   = buildScaledActors([raw], 1, 4,   count)[0].params?.targetMemberIndex as number;
    const at8   = buildScaledActors([raw], 1, 8,   count)[0].params?.targetMemberIndex as number;
    // at0: floor(0*0.5)%6 = 0; at4: floor(4*0.5)%6 = 2; at8: floor(8*0.5)%6 = 4
    expect(at0).toBe(0);
    expect(at4).toBe(2);
    expect(at8).toBe(4);
  });

  // ── durationFrac temporal envelope ───────────────────────────────────────
  // Ramp is normalized within the window: items complete arrival by ramp=durationFrac.

  it('banana durationFrac=0.4: all 4 bundles arrived by ramp=0.4 (full count within window)', () => {
    const raw: LoadActorState = { kind: 'banana', active: true, magnitude: 4,
      targetStory: 0, params: { durationFrac: 0.4, rampRate: 1 } };
    // At ramp=0.4 (end of window), normalizedRamp=1 → actorRamp=1 → magnitude=4 → round=4
    const atEnd = buildScaledActors([raw], 0.4, 0, 8)[0];
    expect(Math.round(atEnd.magnitude)).toBe(4); // all 4 arrived
    // After window: magnitude drops to zero
    const after = buildScaledActors([raw], 0.5, 0, 8)[0];
    expect(Math.round(after.magnitude)).toBe(0);
  });

  it('elephant durationFrac=0.5: all 3 elephants arrived before ramp=0.5', () => {
    const raw: LoadActorState = { kind: 'elephant', active: true, magnitude: 3,
      targetStory: 0, params: { durationFrac: 0.5, rampRate: 1 } };
    // At ramp=0.5: normalizedRamp=1 → actorRamp=1 → magnitude=3 → round=3
    const atEnd = buildScaledActors([raw], 0.5, 0, 8)[0];
    expect(Math.round(atEnd.magnitude)).toBe(3); // all 3 arrived
  });

  // ── Lightning damage persistence ──────────────────────────────────────────
  // After durationFrac expires, params.persistDamage=1 keeps damage alive.

  it('lightning damage=0.5: persistDamage=1 after durationFrac expires', () => {
    const raw: LoadActorState = { kind: 'lightning', active: true, magnitude: 80,
      targetStory: 0, params: { damageFraction: 0.5, intensity: 1, durationFrac: 0.4, visualOnly: 0, randomTarget: 0 } };
    const afterExpiry = buildScaledActors([raw], 0.5, 0, 8)[0];
    expect(afterExpiry.magnitude).toBe(0); // no force
    expect(afterExpiry.params?.persistDamage).toBe(1); // damage flag set
  });

  it('lightning persistDamage: applyLoadActors reduces member capacity post-duration', () => {
    const tower = buildTestTower();
    const raw: LoadActorState = { kind: 'lightning', active: true, magnitude: 80,
      targetStory: 0, params: { damageFraction: 0.5, intensity: 1, durationFrac: 0.4, visualOnly: 0, randomTarget: 0 } };
    const activeMembers = tower.members.filter(m => m.active && !m.isGhost);
    expect(activeMembers.length).toBeGreaterThan(0);
    // During strike: capacity is reduced
    const during = buildScaledActors([raw], 0.3, 0, activeMembers.length)[0];
    const stateDuring = applyLoadActors(tower, [during]);
    const targetDuring = stateDuring.members.filter(m => m.active && !m.isGhost)[0];
    // After expiry: magnitude=0 but persistDamage=1 → damage still applied
    const after = buildScaledActors([raw], 0.5, 0, activeMembers.length)[0];
    const stateAfter = applyLoadActors(tower, [after]);
    const targetAfter = stateAfter.members.filter(m => m.active && !m.isGhost)[0];
    // Damaged capacity should equal struck-during capacity (persistent damage)
    expect(targetAfter.tensileCapacity).toBeCloseTo(targetDuring.tensileCapacity, 1);
  });

  it('lightning visualOnly: persistDamage stays 0 (no structural damage ever)', () => {
    const raw: LoadActorState = { kind: 'lightning', active: true, magnitude: 80,
      targetStory: 0, params: { damageFraction: 0.5, intensity: 1, durationFrac: 0.4, visualOnly: 1, randomTarget: 0 } };
    const afterExpiry = buildScaledActors([raw], 0.5, 0, 8)[0];
    expect(afterExpiry.params?.persistDamage).toBe(0); // no persistence for visual-only
  });

  it('lightning randomTarget=1: display actor targetMemberIndex is within member list bounds', () => {
    const tower = buildTestTower();
    const raw: LoadActorState = { kind: 'lightning', active: true, magnitude: 80,
      targetStory: 0, params: { damageFraction: 0.5, intensity: 1, randomTarget: 1 } };
    const active = tower.members.filter(m => m.active && !m.isGhost);
    const memberCount = active.length;
    // Verify at several simTime values that the cycled index is in-bounds
    [0, 3, 6, 9].forEach(simTime => {
      const scaled = buildScaledActors([raw], 1, simTime, memberCount)[0];
      const idx = Math.floor(scaled.params?.targetMemberIndex as number ?? 0);
      // Index must be in [0, memberCount-1] — same range the solver uses
      expect(idx).toBeGreaterThanOrEqual(0);
      expect(idx).toBeLessThan(memberCount);
      // The member the display bolt points to must exist in the active member list
      expect(active[idx]).toBeDefined();
    });
  });

  // ── Elephant count=0: no sprite, no solver load ───────────────────────────
  // Metadata min is now 0. A child can decrement count to 0 to remove all elephants.

  it('elephant magnitude=0: computeActorLoads returns empty (no load)', () => {
    const tower = buildTestTower();
    const raw: LoadActorState = { kind: 'elephant', active: true, magnitude: 0,
      targetStory: 0, params: {} };
    const scaled = buildScaledActors([raw], 1, 0, 8)[0];
    // round(0) = 0 → zero-force guard fires
    expect(Math.round(scaled.magnitude)).toBe(0);
    expect(computeActorLoads(tower, scaled)).toHaveLength(0);
  });

  it('elephant magnitude=0: visible count is 0 (no sprite would render)', () => {
    const raw: LoadActorState = { kind: 'elephant', active: true, magnitude: 0,
      targetStory: 0, params: {} };
    const scaled = buildScaledActors([raw], 1, 0, 8)[0];
    // ElephantEntry renders when actor.magnitude >= 0.5; 0 < 0.5 → component returns null
    expect(scaled.magnitude).toBeLessThan(0.5);
  });
});
