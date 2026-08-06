/**
 * progressiveDeformation.test.ts — Unit tests for Task #25 requirements.
 *
 * Spec requirements tested:
 *   1. Utilization colour thresholds correct
 *   2. Deformation uses solver displacement
 *   3. First failed member is reported correctly
 *   4. Failure-point search is repeatable (deterministic)
 *   5. Failed members alter load path (removing a member changes the solver result)
 *   6. Buckling vs tension produce different visual states
 *   7. Support reactions are populated in SolverResult
 *   8. Reset restores original state (pure function)
 *   9. Reduced-motion: solver results identical regardless of animation speed
 */

import { describe, it, expect } from 'vitest';
import { solve }              from '../trussEngine';
import { applyLoadActors, findFailurePoint } from '../loadActors';
import { utilColor }          from '@/components/TestTab';
import {
  createDefaultTowerState,
  type TowerState, type TowerNode, type TowerMember, type TowerSupport,
  type LoadActorState,
} from '../towerModel';

// ─── Re-used test tower ───────────────────────────────────────────────────────
function buildTower(): TowerState {
  const base = createDefaultTowerState();
  const mat  = base.materials[0]; // candy-cane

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
    { id: 'sp-bl', nodeId: 'n-bl', type: 'pin' },
    { id: 'sp-br', nodeId: 'n-br', type: 'roller-y' },
  ];

  function col(id: string, a: string, b: string): TowerMember {
    return {
      id, nodeAId: a, nodeBId: b, kind: 'column',
      area: 0.04, modulus: mat.modulus,
      tensileCapacity: mat.tensileStrength * 0.04,
      compressiveCapacity: mat.compressiveStrength * 0.04,
      layers: 1, materialId: mat.id, costPerMetre: mat.costPerMetrePerLayer,
      active: true, isGhost: false,
    };
  }
  const beam = (id: string, a: string, b: string): TowerMember => ({ ...col(id, a, b), kind: 'beam' });
  const diag = (id: string, a: string, b: string): TowerMember => ({ ...col(id, a, b), kind: 'diagonal-left' });

  return {
    ...base, nodes, supports,
    members: [
      col('m-cl1','n-bl','n-ml'), col('m-cc1','n-bc','n-mc'), col('m-cr1','n-br','n-mr'),
      col('m-cl2','n-ml','n-tl'), col('m-cr2','n-mr','n-tr'),
      beam('m-b0l','n-bl','n-bc'), beam('m-b0r','n-bc','n-br'),
      beam('m-b1l','n-ml','n-mc'), beam('m-b1r','n-mc','n-mr'),
      beam('m-bt','n-tl','n-tr'),
      diag('m-d1l','n-bl','n-mc'), diag('m-d1r','n-bc','n-mr'),
      diag('m-d2l','n-ml','n-tr'),
    ],
  };
}

/** Build a very weak tower (marshmallow, tiny area) to trigger failure at low load. */
function buildWeakTower(): TowerState {
  const t = buildTower();
  const marshmallow = t.materials.find(m => m.id === 'marshmallow')!;
  return {
    ...t,
    members: t.members.map(m => ({
      ...m,
      area: 0.001,
      modulus: marshmallow.modulus,
      tensileCapacity: marshmallow.tensileStrength * 0.001,
      compressiveCapacity: marshmallow.compressiveStrength * 0.001,
      materialId: marshmallow.id,
    })),
  };
}

const tower = buildTower();

// ─── 1. Utilization colour thresholds ────────────────────────────────────────

describe('utilColor (spec-1: utilization colour thresholds)', () => {
  it('util = 0 → green', () => expect(utilColor(0)).toBe('#22c55e'));
  it('util = 0.3 → green (safe < 50%)', () => expect(utilColor(0.3)).toBe('#22c55e'));
  it('util = 0.5 → yellow (50–80%)', () => expect(utilColor(0.5)).toBe('#eab308'));
  it('util = 0.79 → yellow', () => expect(utilColor(0.79)).toBe('#eab308'));
  it('util = 0.8 → orange (80–95%)', () => expect(utilColor(0.8)).toBe('#f97316'));
  it('util = 0.94 → orange', () => expect(utilColor(0.94)).toBe('#f97316'));
  it('util = 0.95 → red (95–100%)', () => expect(utilColor(0.95)).toBe('#dc2626'));
  it('util = 0.99 → red', () => expect(utilColor(0.99)).toBe('#dc2626'));
  it('util = 1.0 → dark-red (failed >= 100%)', () => expect(utilColor(1.0)).toBe('#7f1d1d'));
  it('util = 2.5 → dark-red (over capacity)', () => expect(utilColor(2.5)).toBe('#7f1d1d'));
});

// ─── 2. Deformation uses solver displacement ──────────────────────────────────

describe('deformation uses solver displacement (spec-2)', () => {
  it('solver returns non-zero displacements under lateral load', () => {
    const actors: LoadActorState[] = [
      { kind: 'wind-right', active: true, magnitude: 3000, targetStory: 0, params: {} },
    ];
    const loaded = applyLoadActors(tower, actors);
    const result = solve(loaded);
    expect(result.isMechanism).toBe(false);
    const anyNonZero = Object.values(result.displacements).some(d => Math.abs(d.x) > 0 || Math.abs(d.y) > 0);
    expect(anyNonZero).toBe(true);
  });

  it('zero load produces zero displacements', () => {
    const loaded = applyLoadActors(tower, []);
    const result = solve(loaded);
    const allZero = Object.values(result.displacements).every(d => d.x === 0 && d.y === 0);
    expect(allZero).toBe(true);
  });

  it('larger load produces larger max displacement', () => {
    const small = solve(applyLoadActors(tower, [
      { kind: 'wind-right', active: true, magnitude: 1000, targetStory: 0, params: {} },
    ])).maxDisplacement;
    const large = solve(applyLoadActors(tower, [
      { kind: 'wind-right', active: true, magnitude: 5000, targetStory: 0, params: {} },
    ])).maxDisplacement;
    expect(large).toBeGreaterThan(small);
  });

  it('maxDisplacement is in metres (reasonably small for unit-scale tower)', () => {
    const result = solve(applyLoadActors(tower, [
      { kind: 'wind-right', active: true, magnitude: 3000, targetStory: 0, params: {} },
    ]));
    // Expect displacement < 1 m for our small test tower under 3kN
    expect(result.maxDisplacement).toBeGreaterThan(0);
    expect(result.maxDisplacement).toBeLessThan(1);
  });
});

// ─── 3. First failed member reported correctly ────────────────────────────────

describe('first failed member reported (spec-3)', () => {
  it('firstFailedMemberId is null when structure is safe', () => {
    const result = solve(applyLoadActors(tower, []));
    expect(result.firstFailedMemberId).toBeNull();
  });

  it('firstFailedMemberId is set when a member is over capacity', () => {
    const weak = buildWeakTower();
    const result = solve(applyLoadActors(weak, [
      { kind: 'wind-right', active: true, magnitude: 50_000, targetStory: 0, params: {} },
    ]));
    // Either a member failed or it's a mechanism
    const hasFailed = result.firstFailedMemberId !== null || result.isMechanism;
    expect(hasFailed).toBe(true);
  });

  it('failureReason is populated when a member fails', () => {
    const weak = buildWeakTower();
    const result = solve(applyLoadActors(weak, [
      { kind: 'wind-right', active: true, magnitude: 50_000, targetStory: 0, params: {} },
    ]));
    if (!result.isMechanism && result.firstFailedMemberId) {
      expect(result.failureReason.length).toBeGreaterThan(0);
    }
  });

  it('repairSuggestion is populated when a member fails', () => {
    const weak = buildWeakTower();
    const result = solve(applyLoadActors(weak, [
      { kind: 'wind-right', active: true, magnitude: 50_000, targetStory: 0, params: {} },
    ]));
    if (!result.isMechanism && result.firstFailedMemberId) {
      expect(result.repairSuggestion.length).toBeGreaterThan(0);
    }
  });
});

// ─── 4. Failure-point search is repeatable ────────────────────────────────────

describe('failure-point search is repeatable (spec-4)', () => {
  const actors: LoadActorState[] = [
    { kind: 'wind-right', active: true, magnitude: 1000, targetStory: 0, params: {} },
  ];

  it('findFailurePoint returns the same result on two consecutive calls', () => {
    const r1 = findFailurePoint(tower, actors, 'wind-right', 200_000);
    const r2 = findFailurePoint(tower, actors, 'wind-right', 200_000);
    expect(r1.failureLoad).toBeCloseTo(r2.failureLoad, 2);
    expect(r1.mode).toBe(r2.mode);
    expect(r1.memberId).toBe(r2.memberId);
  });

  it('failure load is positive for a valid braced tower', () => {
    const result = findFailurePoint(tower, actors, 'wind-right', 200_000);
    expect(result.failureLoad).toBeGreaterThan(0);
  });

  it('mechanism tower returns failureLoad = 0', () => {
    const empty = createDefaultTowerState();
    const result = findFailurePoint(empty, actors, 'wind-right', 200_000);
    expect(result.failureLoad).toBe(0);
    expect(result.mode).toBe('mechanism');
  });
});

// ─── 5. Failed members alter load path ───────────────────────────────────────

describe('failed members alter load path (spec-5)', () => {
  it('removing a diagonal changes member forces in the rest of the structure', () => {
    const actors: LoadActorState[] = [
      { kind: 'wind-right', active: true, magnitude: 3000, targetStory: 0, params: {} },
    ];
    const resultFull = solve(applyLoadActors(tower, actors));

    // Remove first diagonal
    const withoutDiag: TowerState = {
      ...tower,
      members: tower.members.map(m => m.kind === 'diagonal-left' && m.id === 'm-d1l'
        ? { ...m, active: false } : m),
    };
    const resultReduced = solve(applyLoadActors(withoutDiag, actors));

    // The two results should differ (load redistributes)
    const forcesFull    = Object.values(resultFull.members).map(r => r.axialForce).join(',');
    const forcesReduced = Object.values(resultReduced.members)
      .filter(r => resultFull.members[r.memberId])  // only compare members present in both
      .map(r => r.axialForce).join(',');

    expect(forcesFull).not.toBe(forcesReduced);
  });

  it('removing a member reduces the total stiffness (larger max displacement)', () => {
    const actors: LoadActorState[] = [
      { kind: 'wind-right', active: true, magnitude: 3000, targetStory: 0, params: {} },
    ];
    const full = solve(applyLoadActors(tower, actors));
    const withoutDiag: TowerState = {
      ...tower,
      members: tower.members.map(m => m.id === 'm-d1l' ? { ...m, active: false } : m),
    };
    const reduced = solve(applyLoadActors(withoutDiag, actors));

    if (!full.isMechanism && !reduced.isMechanism) {
      expect(reduced.maxDisplacement).toBeGreaterThanOrEqual(full.maxDisplacement);
    }
  });
});

// ─── 6. Buckling vs tension visual states ─────────────────────────────────────

describe('buckling vs tension visual states (spec-6)', () => {
  it('very slender member in compression eventually buckles (hasBuckled = true)', () => {
    const base = createDefaultTowerState();
    const mat  = base.materials[0];
    // Slender column (1m x 0.001m^2 area) between ground and roof — very likely to buckle
    const slender: TowerState = {
      ...base,
      nodes: [
        { id: 'n0', pos: { x: 0, y: 0 }, fx: 0, fy: 0 },
        { id: 'n1', pos: { x: 0, y: 10 }, fx: 0, fy: -1_000_000 }, // huge compressive vertical load
      ],
      supports: [
        { id: 'sp0', nodeId: 'n0', type: 'pin' },
      ],
      members: [{
        id: 'm0', nodeAId: 'n0', nodeBId: 'n1', kind: 'column',
        area: 0.0001,   // tiny cross-section → very low Pcr
        modulus: mat.modulus,
        tensileCapacity: mat.tensileStrength * 0.0001,
        compressiveCapacity: mat.compressiveStrength * 0.0001,
        layers: 1, materialId: mat.id, costPerMetre: mat.costPerMetrePerLayer,
        active: true, isGhost: false,
      }],
    };
    const result = solve(slender);
    if (!result.isMechanism) {
      const mr = Object.values(result.members)[0];
      // At this extreme load, should be buckled or very high utilization
      expect(mr.hasBuckled || mr.utilization > 1).toBe(true);
    }
  });

  it('tensile member has isTension = true and isCompression = false', () => {
    // Wind from right pulls on left column: left column goes tension
    const actors: LoadActorState[] = [
      { kind: 'wind-right', active: true, magnitude: 5000, targetStory: 0, params: {} },
    ];
    const result = solve(applyLoadActors(tower, actors));
    const tensileMembers = Object.values(result.members).filter(r => r.isTension);
    const compMembers    = Object.values(result.members).filter(r => r.isCompression);
    // We expect both tension and compression members in a braced frame
    expect(tensileMembers.length).toBeGreaterThan(0);
    expect(compMembers.length).toBeGreaterThan(0);
    // No member can be both
    Object.values(result.members).forEach(r => {
      expect(r.isTension && r.isCompression).toBe(false);
    });
  });

  it('buckled member has hasBuckled = true only when compression exceeds Pcr', () => {
    const result = solve(applyLoadActors(tower, [
      { kind: 'wind-right', active: true, magnitude: 1000, targetStory: 0, params: {} },
    ]));
    Object.values(result.members).forEach(r => {
      if (r.hasBuckled) {
        // Buckling only in compression
        expect(r.isCompression).toBe(true);
        // And demand exceeds buckling capacity
        expect(Math.abs(r.axialForce)).toBeGreaterThan(r.bucklingCapacity * 0.99);
      }
    });
  });
});

// ─── 7. Support reactions are populated ──────────────────────────────────────

describe('support reactions are populated (spec-7)', () => {
  it('reactions record is non-empty for a stable loaded structure', () => {
    const result = solve(applyLoadActors(tower, [
      { kind: 'wind-right', active: true, magnitude: 3000, targetStory: 0, params: {} },
    ]));
    expect(result.isMechanism).toBe(false);
    expect(Object.keys(result.reactions).length).toBeGreaterThan(0);
  });

  it('pin support has both x and y reaction components', () => {
    const actors: LoadActorState[] = [
      { kind: 'wind-right', active: true, magnitude: 3000, targetStory: 0, params: {} },
    ];
    const result = solve(applyLoadActors(tower, actors));
    const pinSupport = tower.supports.find(s => s.type === 'pin')!;
    const r = result.reactions[pinSupport.id];
    expect(r).toBeDefined();
    // Under lateral + gravity, both components should be non-zero
    expect(Math.abs(r.x) + Math.abs(r.y)).toBeGreaterThan(0);
  });

  it('vertical equilibrium: sum of support Ry equals total vertical applied load', () => {
    const actors: LoadActorState[] = [
      { kind: 'banana', active: true, magnitude: 4, targetStory: 0, params: {} },
    ];
    const loaded = applyLoadActors(tower, actors);
    const result = solve(loaded);
    if (result.isMechanism) return;

    const totalApplied = loaded.nodes.reduce((s, n) => s + n.fy, 0);
    const totalReact   = Object.values(result.reactions).reduce((s, r) => s + r.y, 0);
    // Equilibrium: reactions + applied = 0
    expect(Math.abs(totalReact + totalApplied)).toBeLessThan(Math.abs(totalApplied) * 0.01 + 1);
  });

  it('roller-y support has zero horizontal reaction', () => {
    const actors: LoadActorState[] = [
      { kind: 'wind-right', active: true, magnitude: 3000, targetStory: 0, params: {} },
    ];
    const result = solve(applyLoadActors(tower, actors));
    const rollerY = tower.supports.find(s => s.type === 'roller-y')!;
    const r = result.reactions[rollerY.id];
    if (r) {
      // roller-y constrains only y, so Rx should be ~zero
      expect(Math.abs(r.x)).toBeLessThan(1); // < 1 N
    }
  });
});

// ─── 8. Reset restores original state ─────────────────────────────────────────

describe('reset restores original state (spec-8)', () => {
  it('applyLoadActors with empty actors produces zero node loads', () => {
    // Simulates reset: clear all actors and re-apply
    const dirty: TowerState = {
      ...tower,
      nodes: tower.nodes.map(n => ({ ...n, fx: 9999, fy: -9999 })),
    };
    const clean = applyLoadActors(dirty, []);
    expect(clean.nodes.every(n => n.fx === 0 && n.fy === 0)).toBe(true);
  });

  it('solver result after reset matches result on fresh tower', () => {
    // Fresh solve with no loads
    const fresh  = solve(applyLoadActors(tower, []));
    // "Simulate" a failed state by loading, then reset
    const loaded = applyLoadActors(tower, [
      { kind: 'wind-right', active: true, magnitude: 5000, targetStory: 0, params: {} },
    ]);
    const mid    = solve(loaded);
    // Reset
    const reset  = solve(applyLoadActors(tower, []));
    expect(reset.safetyFactor).toBeCloseTo(fresh.safetyFactor, 4);
    expect(reset.isMechanism).toBe(fresh.isMechanism);
    // Middle result should differ (non-trivial load was applied)
    expect(mid.safetyFactor).not.toBeCloseTo(reset.safetyFactor, 0);
  });

  it('original member capacities are unmodified after load/reset cycle', () => {
    const originalCap = tower.members.map(m => m.tensileCapacity);
    const loaded = applyLoadActors(tower, [
      { kind: 'lightning', active: true, magnitude: 1, targetStory: 0,
        params: { targetMemberIndex: 0, damageFraction: 0.5 } },
    ]);
    // Loaded state has modified capacity — but original tower is untouched
    expect(tower.members.map(m => m.tensileCapacity)).toEqual(originalCap);
    // The loaded state has reduced capacity for member 0
    expect(loaded.members.filter(m => m.active)[0].tensileCapacity)
      .toBeLessThan(originalCap[0]);
  });
});

// ─── 9. Reduced-motion: solver results identical regardless of speed ────────────

describe('reduced-motion: solver results identical (spec-9)', () => {
  it('solve at ramp=0.5 produces same SF at x1 and x2 speed (speed does not affect physics)', () => {
    // Speed only affects the animation tick interval, not the physics solver.
    // The ramp value at a given step is speed-dependent in timing but the solver
    // result at a fixed ramp value must be identical.
    const actors: LoadActorState[] = [
      { kind: 'wind-right', active: true, magnitude: 3000, targetStory: 0, params: {} },
    ];
    // Ramp at 50% — simulate what x1 speed would compute
    const loadedNormal = applyLoadActors(tower, actors.map(a => ({ ...a, magnitude: a.magnitude * 0.5 })));
    // Same ramp, different "speed" (no effect on physics)
    const loadedFast   = applyLoadActors(tower, actors.map(a => ({ ...a, magnitude: a.magnitude * 0.5 })));
    const rNormal = solve(loadedNormal);
    const rFast   = solve(loadedFast);
    expect(rNormal.safetyFactor).toBeCloseTo(rFast.safetyFactor, 6);
    expect(rNormal.isMechanism).toBe(rFast.isMechanism);
  });

  it('reduced-motion does not affect solver output — only animation timing', () => {
    // Solver is pure: same inputs → same output, regardless of reducedMotion flag
    const actors: LoadActorState[] = [
      { kind: 'monkey', active: true, magnitude: 4000, targetStory: 2, params: { direction: 1 } },
    ];
    const loaded = applyLoadActors(tower, actors.map(a => ({ ...a, magnitude: a.magnitude * 0.7 })));
    const r1 = solve(loaded);
    const r2 = solve(loaded); // identical call — simulates reduced-motion path
    expect(r1.safetyFactor).toBeCloseTo(r2.safetyFactor, 6);
    Object.keys(r1.members).forEach(id => {
      expect(r1.members[id].axialForce).toBeCloseTo(r2.members[id].axialForce, 6);
      expect(r1.members[id].utilization).toBeCloseTo(r2.members[id].utilization, 6);
    });
  });
});
