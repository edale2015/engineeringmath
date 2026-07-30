/**
 * loadActors.test.ts — Unit tests for every animated load actor.
 *
 * Requirement: each actor must produce a non-zero LoadVector at non-zero magnitude
 * when the tower state has valid nodes to target.
 */

import { describe, it, expect } from 'vitest';
import {
  computeMonkeyLoads,
  computeWolfLoads,
  computeElephantLoads,
  computeBananaLoads,
  computeWindLoads,
  computeEarthquakeLoads,
  computeActorLoads,
  applyLoadActors,
  findFailurePoint,
} from '../loadActors';
import {
  createDefaultTowerState,
  type TowerState, type TowerNode, type TowerMember, type TowerSupport,
  type LoadActorState,
} from '../towerModel';

// ─── Minimal test tower ───────────────────────────────────────────────────────
// 2-bay, 2-story tower:
//   Ground:   n-bl(-1,0), n-bc(0,0), n-br(1,0)
//   Story 1:  n-ml(-1,2), n-mc(0,2), n-mr(1,2)
//   Roof:     n-tl(-1,4), n-tr(1,4)
//   Columns:  left, centre, right from ground to story 1; left & right to roof
//   Beams:    ground-floor beam, first-floor beam
//   Diagonals: one X-brace in each bay at story 1
//   Supports: pin at n-bl, roller-y at n-br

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
    { id: 'sp-bl', nodeId: 'n-bl', type: 'pin' },
    { id: 'sp-br', nodeId: 'n-br', type: 'roller-y' },
  ];

  function col(id: string, nA: string, nB: string): TowerMember {
    return {
      id, nodeAId: nA, nodeBId: nB, kind: 'column',
      area: 0.04, modulus: mat.modulus,
      tensileCapacity: mat.tensileStrength * 0.04,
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
    // Columns
    col('m-cl1', 'n-bl', 'n-ml'), col('m-cc1', 'n-bc', 'n-mc'), col('m-cr1', 'n-br', 'n-mr'),
    col('m-cl2', 'n-ml', 'n-tl'), col('m-cr2', 'n-mr', 'n-tr'),
    // Beams
    beam('m-b0l', 'n-bl', 'n-bc'), beam('m-b0r', 'n-bc', 'n-br'),
    beam('m-b1l', 'n-ml', 'n-mc'), beam('m-b1r', 'n-mc', 'n-mr'),
    beam('m-bt',  'n-tl', 'n-tr'),
    // Diagonals (make it a valid braced frame)
    diag('m-d1l', 'n-bl', 'n-mc'), diag('m-d1r', 'n-bc', 'n-mr'),
    diag('m-d2l', 'n-ml', 'n-tr'),
  ];

  return { ...base, nodes, supports, members };
}

const tower = buildTestTower();

// ─── Individual actor tests ───────────────────────────────────────────────────

describe('computeMonkeyLoads', () => {
  it('returns a non-zero fx LoadVector at story 2', () => {
    const loads = computeMonkeyLoads(tower, 3000, 2);
    expect(loads.length).toBeGreaterThan(0);
    const totalFx = loads.reduce((s, lv) => s + lv.fx, 0);
    expect(Math.abs(totalFx)).toBeGreaterThan(0);
    expect(loads[0].actorKind).toBe('monkey');
    expect(loads[0].fy).toBe(0);
  });

  it('returns zero vectors when magnitude is 0', () => {
    const loads = computeMonkeyLoads(tower, 0, 2);
    expect(loads.length).toBe(0);
  });

  it('force equals magnitude (single target node)', () => {
    const loads = computeMonkeyLoads(tower, 5000, 2);
    const totalFx = loads.reduce((s, lv) => s + lv.fx, 0);
    expect(Math.abs(totalFx)).toBeCloseTo(5000, 0);
  });
});

describe('computeWolfLoads', () => {
  it('returns non-zero lateral forces at non-zero wind speed', () => {
    const loads = computeWolfLoads(tower, 20);
    expect(loads.length).toBeGreaterThan(0);
    const totalFx = loads.reduce((s, lv) => s + Math.abs(lv.fx), 0);
    expect(totalFx).toBeGreaterThan(0);
    expect(loads[0].actorKind).toBe('wolf');
  });

  it('returns empty array at wind speed 0', () => {
    const loads = computeWolfLoads(tower, 0);
    expect(loads.length).toBe(0);
  });

  it('force scales with wind speed squared (double speed ≈ 4× force)', () => {
    const f1 = computeWolfLoads(tower, 10).reduce((s, lv) => s + Math.abs(lv.fx), 0);
    const f2 = computeWolfLoads(tower, 20).reduce((s, lv) => s + Math.abs(lv.fx), 0);
    expect(f2 / f1).toBeCloseTo(4, 1);
  });
});

describe('computeElephantLoads', () => {
  it('returns non-zero downward forces on roof nodes', () => {
    const loads = computeElephantLoads(tower, 1);
    expect(loads.length).toBeGreaterThan(0);
    const totalFy = loads.reduce((s, lv) => s + lv.fy, 0);
    expect(totalFy).toBeLessThan(0); // downward
    expect(loads[0].actorKind).toBe('elephant');
  });

  it('total force doubles when count doubles', () => {
    const f1 = Math.abs(computeElephantLoads(tower, 1).reduce((s, lv) => s + lv.fy, 0));
    const f2 = Math.abs(computeElephantLoads(tower, 2).reduce((s, lv) => s + lv.fy, 0));
    expect(f2).toBeCloseTo(f1 * 2, 1);
  });
});

describe('computeBananaLoads', () => {
  it('returns non-zero downward forces on roof nodes', () => {
    const loads = computeBananaLoads(tower, 3);
    expect(loads.length).toBeGreaterThan(0);
    const totalFy = loads.reduce((s, lv) => s + lv.fy, 0);
    expect(totalFy).toBeLessThan(0); // downward
    expect(loads[0].actorKind).toBe('banana');
  });

  it('returns no load at count 0', () => {
    // When actor.active = false or magnitude = 0, computeActorLoads returns empty
    const actor: LoadActorState = { kind: 'banana', active: false, magnitude: 0, targetStory: 0, params: {} };
    expect(computeActorLoads(tower, actor)).toHaveLength(0);
  });
});

describe('computeWindLoads', () => {
  it('wind-left produces negative fx (leftward)', () => {
    const loads = computeWindLoads(tower, 'wind-left', 2000);
    const totalFx = loads.reduce((s, lv) => s + lv.fx, 0);
    expect(totalFx).toBeLessThan(0);
    expect(loads[0].actorKind).toBe('wind-left');
  });

  it('wind-right produces positive fx (rightward)', () => {
    const loads = computeWindLoads(tower, 'wind-right', 2000);
    const totalFx = loads.reduce((s, lv) => s + lv.fx, 0);
    expect(totalFx).toBeGreaterThan(0);
  });

  it('wind-roof produces negative fy (downward) on roof nodes', () => {
    const loads = computeWindLoads(tower, 'wind-roof', 2000);
    const totalFy = loads.reduce((s, lv) => s + lv.fy, 0);
    expect(totalFy).toBeLessThan(0);
    expect(loads[0].actorKind).toBe('wind-roof');
  });

  it('total force equals magnitude', () => {
    const loads = computeWindLoads(tower, 'wind-right', 3000);
    const totalFx = loads.reduce((s, lv) => s + lv.fx, 0);
    expect(totalFx).toBeCloseTo(3000, 0);
  });
});

describe('computeEarthquakeLoads', () => {
  it('returns non-zero forces at Mw 7 on medium soil', () => {
    const loads = computeEarthquakeLoads(tower, 7, 20, 'medium', 1);
    expect(loads.length).toBeGreaterThan(0);
    const totalFx = loads.reduce((s, lv) => s + Math.abs(lv.fx), 0);
    expect(totalFx).toBeGreaterThan(0);
    expect(loads[0].actorKind).toBe('earthquake');
  });

  it('soft soil produces more force than hard soil at same Mw', () => {
    const f_soft = computeEarthquakeLoads(tower, 7, 20, 'soft').reduce((s, lv) => s + Math.abs(lv.fx), 0);
    const f_hard = computeEarthquakeLoads(tower, 7, 20, 'hard').reduce((s, lv) => s + Math.abs(lv.fx), 0);
    expect(f_soft).toBeGreaterThan(f_hard);
  });

  it('direction parameter controls sign of fx', () => {
    const right = computeEarthquakeLoads(tower, 7, 20, 'medium',  1)[0].fx;
    const left  = computeEarthquakeLoads(tower, 7, 20, 'medium', -1)[0].fx;
    expect(right).toBeGreaterThan(0);
    expect(left).toBeLessThan(0);
  });
});

// ─── computeActorLoads dispatcher ─────────────────────────────────────────────

describe('computeActorLoads', () => {
  it('returns empty for inactive actor', () => {
    const actor: LoadActorState = { kind: 'monkey', active: false, magnitude: 3000, targetStory: 2, params: {} };
    expect(computeActorLoads(tower, actor)).toHaveLength(0);
  });

  it('returns empty for zero magnitude', () => {
    const actor: LoadActorState = { kind: 'wolf', active: true, magnitude: 0, targetStory: 0, params: {} };
    expect(computeActorLoads(tower, actor)).toHaveLength(0);
  });

  it('lightning actor returns empty LoadVectors (capacity, not force)', () => {
    const actor: LoadActorState = { kind: 'lightning', active: true, magnitude: 1, targetStory: 0, params: { targetMemberIndex: 0, damageFraction: 0.5 } };
    expect(computeActorLoads(tower, actor)).toHaveLength(0);
  });
});

// ─── applyLoadActors integration ──────────────────────────────────────────────

describe('applyLoadActors', () => {
  it('zeros out existing node loads before applying actors', () => {
    const stateWithLoads: TowerState = {
      ...tower,
      nodes: tower.nodes.map(n => ({ ...n, fx: 9999, fy: 9999 })),
    };
    const result = applyLoadActors(stateWithLoads, []);
    const allZero = result.nodes.every(n => n.fx === 0 && n.fy === 0);
    expect(allZero).toBe(true);
  });

  it('correctly applies monkey force to the target node', () => {
    const actors: LoadActorState[] = [
      { kind: 'monkey', active: true, magnitude: 4000, targetStory: 2, params: {} },
    ];
    const result = applyLoadActors(tower, actors);
    const totalFx = result.nodes.reduce((s, n) => s + n.fx, 0);
    expect(Math.abs(totalFx)).toBeCloseTo(4000, 0);
  });

  it('lightning reduces member capacity by the damage fraction', () => {
    const originalCapacity = tower.members.filter(m => m.active)[0].tensileCapacity;
    const actors: LoadActorState[] = [
      { kind: 'lightning', active: true, magnitude: 1, targetStory: 0, params: { targetMemberIndex: 0, damageFraction: 0.5 } },
    ];
    const result = applyLoadActors(tower, actors);
    const damagedCapacity = result.members.filter(m => m.active)[0].tensileCapacity;
    expect(damagedCapacity).toBeCloseTo(originalCapacity * 0.5, 2);
  });
});

// ─── findFailurePoint ─────────────────────────────────────────────────────────

describe('findFailurePoint', () => {
  it('returns mechanism result for an empty tower', () => {
    const empty = createDefaultTowerState();
    const actors: LoadActorState[] = [
      { kind: 'monkey', active: true, magnitude: 1000, targetStory: 1, params: {} },
    ];
    const result = findFailurePoint(empty, actors, 'monkey');
    expect(result.mode).toBe('mechanism');
    expect(result.failureLoad).toBe(0);
  });

  it('finds a non-zero failure load for a valid braced tower', () => {
    const actors: LoadActorState[] = [
      { kind: 'wind-right', active: true, magnitude: 1000, targetStory: 0, params: {} },
    ];
    const result = findFailurePoint(tower, actors, 'wind-right', 200_000);
    // Should find some safe capacity
    expect(result.failureLoad).toBeGreaterThan(0);
  });
});
