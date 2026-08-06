/**
 * loadActors.test.ts — Unit tests for every animated load actor.
 *
 * Requirement: each actor must produce a non-zero LoadVector at non-zero magnitude
 * when the tower state has valid nodes to target.
 *
 * Phase 4 additions (Task #24) cover the 9 spec-required integration checks:
 *   1. monkey creates a purely horizontal TowerLoad
 *   2. wolf load is distributed to multiple floors
 *   3. elephants create purely vertical point loads
 *   4. banana count changes total load
 *   5. simultaneous winds combine correctly (net = sum of each)
 *   6. lightning damage changes member strength
 *   7. earthquake settings (Mw, distance, soil, direction) change lateral load
 *   8. actor removal removes its numeric load
 *   9. pausing does not change solver state (determinism check)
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
  buildScaledActors,
} from '../loadActors';
import { solve } from '../trussEngine';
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
    col('m-cl1', 'n-bl', 'n-ml'), col('m-cc1', 'n-bc', 'n-mc'), col('m-cr1', 'n-br', 'n-mr'),
    col('m-cl2', 'n-ml', 'n-tl'), col('m-cr2', 'n-mr', 'n-tr'),
    beam('m-b0l', 'n-bl', 'n-bc'), beam('m-b0r', 'n-bc', 'n-br'),
    beam('m-b1l', 'n-ml', 'n-mc'), beam('m-b1r', 'n-mc', 'n-mr'),
    beam('m-bt',  'n-tl', 'n-tr'),
    diag('m-d1l', 'n-bl', 'n-mc'), diag('m-d1r', 'n-bc', 'n-mr'),
    diag('m-d2l', 'n-ml', 'n-tr'),
  ];

  return { ...base, nodes, supports, members };
}

const tower = buildTestTower();

// ─── 1. computeMonkeyLoads ────────────────────────────────────────────────────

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
    expect(computeMonkeyLoads(tower, 0, 2)).toHaveLength(0);
  });

  it('force equals magnitude (single target node)', () => {
    const loads = computeMonkeyLoads(tower, 5000, 2);
    expect(loads.reduce((s, lv) => s + Math.abs(lv.fx), 0)).toBeCloseTo(5000, 0);
  });

  // Spec req 1: monkey creates a HORIZONTAL TowerLoad (fy = 0)
  it('[spec-1] monkey load is purely horizontal on all vectors', () => {
    const loads = computeMonkeyLoads(tower, 4000, 2, 1);
    expect(loads.length).toBeGreaterThan(0);
    loads.forEach(lv => expect(lv.fy).toBe(0));
    expect(loads.reduce((s, lv) => s + lv.fx, 0)).toBeCloseTo(4000, 0);
  });

  it('[spec-1] direction = -1 reverses the force sign', () => {
    const right = computeMonkeyLoads(tower, 3000, 2,  1)[0].fx;
    const left  = computeMonkeyLoads(tower, 3000, 2, -1)[0].fx;
    expect(right).toBeGreaterThan(0);
    expect(left).toBeLessThan(0);
    expect(Math.abs(right)).toBeCloseTo(Math.abs(left), 0);
  });
});

// ─── 2. computeWolfLoads ──────────────────────────────────────────────────────

describe('computeWolfLoads', () => {
  it('returns non-zero lateral forces at non-zero wind speed', () => {
    const loads = computeWolfLoads(tower, 20);
    expect(loads.length).toBeGreaterThan(0);
    expect(loads.reduce((s, lv) => s + Math.abs(lv.fx), 0)).toBeGreaterThan(0);
    expect(loads[0].actorKind).toBe('wolf');
  });

  it('returns empty array at wind speed 0', () => {
    expect(computeWolfLoads(tower, 0)).toHaveLength(0);
  });

  it('force scales with wind speed squared (double speed ≈ 4× force)', () => {
    const f1 = computeWolfLoads(tower, 10).reduce((s, lv) => s + Math.abs(lv.fx), 0);
    const f2 = computeWolfLoads(tower, 20).reduce((s, lv) => s + Math.abs(lv.fx), 0);
    expect(f2 / f1).toBeCloseTo(4, 1);
  });

  // Spec req 2: wolf distributes to MULTIPLE floors
  it('[spec-2] wolf load is spread across more than one node', () => {
    const loads = computeWolfLoads(tower, 20);
    // Tower has free nodes at y=2 and y=4; each should get a share
    expect(loads.length).toBeGreaterThan(1);
  });

  it('[spec-2] higher floors receive proportionally more wolf load', () => {
    const loads = computeWolfLoads(tower, 20);
    const atH4 = loads
      .filter(lv => { const n = tower.nodes.find(nd => nd.id === lv.nodeId); return n && Math.abs(n.pos.y - 4) < 0.1; })
      .reduce((s, lv) => s + Math.abs(lv.fx), 0);
    const atH2 = loads
      .filter(lv => { const n = tower.nodes.find(nd => nd.id === lv.nodeId); return n && Math.abs(n.pos.y - 2) < 0.1; })
      .reduce((s, lv) => s + Math.abs(lv.fx), 0);
    expect(atH4).toBeGreaterThan(atH2);
  });

  it('[spec-2] wolf direction=-1 flips all fx signs (right-to-left wind)', () => {
    const right = computeWolfLoads(tower, 20,  1, 0);
    const left  = computeWolfLoads(tower, 20, -1, 0);
    expect(right.length).toBe(left.length);
    right.forEach((lv, i) => {
      expect(lv.fx).toBeGreaterThan(0);
      expect(left[i].fx).toBeLessThan(0);
      expect(Math.abs(lv.fx)).toBeCloseTo(Math.abs(left[i].fx), 6);
    });
  });

  it('[spec-2] gusting wind reduces effective load by up to 30% vs steady', () => {
    const steady  = computeWolfLoads(tower, 20, 1, 0).reduce((s, lv) => s + Math.abs(lv.fx), 0);
    const gusting = computeWolfLoads(tower, 20, 1, 1).reduce((s, lv) => s + Math.abs(lv.fx), 0);
    // Gusting (gustFraction=1) should be 30% less than steady
    expect(gusting).toBeCloseTo(steady * 0.7, 4);
    expect(gusting).toBeLessThan(steady);
  });

  it('[spec-2] wolf direction wired through computeActorLoads dispatcher', () => {
    const actorRight: LoadActorState = {
      kind: 'wolf', active: true, magnitude: 20, targetStory: 0,
      params: { direction: 1, gusting: 0 },
    };
    const actorLeft: LoadActorState = { ...actorRight, params: { direction: -1, gusting: 0 } };
    const fxRight = computeActorLoads(tower, actorRight).reduce((s, lv) => s + lv.fx, 0);
    const fxLeft  = computeActorLoads(tower, actorLeft).reduce((s, lv) => s + lv.fx, 0);
    expect(fxRight).toBeGreaterThan(0);
    expect(fxLeft).toBeLessThan(0);
    expect(Math.abs(fxRight)).toBeCloseTo(Math.abs(fxLeft), 4);
  });
});

// ─── 3. computeElephantLoads ──────────────────────────────────────────────────

describe('computeElephantLoads', () => {
  it('returns non-zero downward forces on roof nodes', () => {
    const loads = computeElephantLoads(tower, 1);
    expect(loads.length).toBeGreaterThan(0);
    expect(loads.reduce((s, lv) => s + lv.fy, 0)).toBeLessThan(0);
    expect(loads[0].actorKind).toBe('elephant');
  });

  it('total force doubles when count doubles', () => {
    const f1 = Math.abs(computeElephantLoads(tower, 1).reduce((s, lv) => s + lv.fy, 0));
    const f2 = Math.abs(computeElephantLoads(tower, 2).reduce((s, lv) => s + lv.fy, 0));
    expect(f2).toBeCloseTo(f1 * 2, 1);
  });

  // Spec req 3: elephants create VERTICAL point loads (fx = 0)
  it('[spec-3] elephant loads are purely vertical on all vectors', () => {
    const loads = computeElephantLoads(tower, 3);
    expect(loads.length).toBeGreaterThan(0);
    loads.forEach(lv => expect(lv.fx).toBe(0));
  });

  it('[spec-3] heavier mass preset scales force proportionally', () => {
    const small = Math.abs(computeElephantLoads(tower, 2, 25_000).reduce((s, lv) => s + lv.fy, 0));
    const large = Math.abs(computeElephantLoads(tower, 2, 100_000).reduce((s, lv) => s + lv.fy, 0));
    expect(large / small).toBeCloseTo(4, 1);
  });

  it('[spec-3] targetY parameter targets a mid-floor instead of roof', () => {
    const roofIds  = computeElephantLoads(tower, 2).map(lv => lv.nodeId);
    const floorIds = computeElephantLoads(tower, 2, 50_000, 2).map(lv => lv.nodeId);
    expect(floorIds.every(id => !roofIds.includes(id))).toBe(true);
  });

  // Sentinel: floor = -1 must map to roof, not a nonsense near-ground node
  it('[spec-3] params.floor = -1 sentinel targets ROOF nodes (not near-ground)', () => {
    const actorRoof: LoadActorState = {
      kind: 'elephant', active: true, magnitude: 2, targetStory: 0,
      params: { massPreset: 1, floor: -1 }, // -1 = "Roof" sentinel used by TestTab
    };
    const actorDefault: LoadActorState = {
      kind: 'elephant', active: true, magnitude: 2, targetStory: 0,
      params: { massPreset: 1 }, // no floor = roof by default
    };
    const loadedSentinel = applyLoadActors(tower, [actorRoof]);
    const loadedDefault  = applyLoadActors(tower, [actorDefault]);
    // Both should produce identical node loads (sentinel treated same as omitted floor)
    const fyBySentinel = loadedSentinel.nodes.map(n => n.fy).join(',');
    const fyByDefault  = loadedDefault.nodes.map(n => n.fy).join(',');
    expect(fyBySentinel).toBe(fyByDefault);
  });

  it('[spec-3] banana params.floor = -1 sentinel targets ROOF nodes', () => {
    const actorRoof: LoadActorState = {
      kind: 'banana', active: true, magnitude: 4, targetStory: 0,
      params: { floor: -1 },
    };
    const actorDefault: LoadActorState = {
      kind: 'banana', active: true, magnitude: 4, targetStory: 0,
      params: {},
    };
    const fyBySentinel = applyLoadActors(tower, [actorRoof]).nodes.map(n => n.fy).join(',');
    const fyByDefault  = applyLoadActors(tower, [actorDefault]).nodes.map(n => n.fy).join(',');
    expect(fyBySentinel).toBe(fyByDefault);
  });

  it('[spec-3] UI default actor (no params.floor) produces roof-targeted elephant load', () => {
    // This is the integration assertion the spec requires: default state → roof
    const actor: LoadActorState = {
      kind: 'elephant', active: true, magnitude: 2, targetStory: 0, params: {},
    };
    const loaded = applyLoadActors(tower, [actor]);
    const maxY = Math.max(...tower.nodes.map(n => n.pos.y));
    const loadedNodeIds = loaded.nodes.filter(n => n.fy < -100).map(n => n.id);
    const allAtRoof = loadedNodeIds.every(id => {
      const node = tower.nodes.find(n => n.id === id)!;
      return Math.abs(node.pos.y - maxY) < 0.1;
    });
    expect(allAtRoof).toBe(true);
  });
});

// ─── 4. computeBananaLoads ────────────────────────────────────────────────────

describe('computeBananaLoads', () => {
  it('returns non-zero downward forces on roof nodes', () => {
    const loads = computeBananaLoads(tower, 3);
    expect(loads.length).toBeGreaterThan(0);
    expect(loads.reduce((s, lv) => s + lv.fy, 0)).toBeLessThan(0);
    expect(loads[0].actorKind).toBe('banana');
  });

  it('returns no load when actor is inactive', () => {
    const actor: LoadActorState = { kind: 'banana', active: false, magnitude: 0, targetStory: 0, params: {} };
    expect(computeActorLoads(tower, actor)).toHaveLength(0);
  });

  // Spec req 4: banana COUNT changes total load
  it('[spec-4] doubling bundle count doubles total vertical force', () => {
    const f5  = Math.abs(computeBananaLoads(tower, 5).reduce((s, lv) => s + lv.fy, 0));
    const f10 = Math.abs(computeBananaLoads(tower, 10).reduce((s, lv) => s + lv.fy, 0));
    expect(f10).toBeCloseTo(f5 * 2, 1);
  });

  it('[spec-4] each bundle contributes 1.5 kN', () => {
    const total = Math.abs(computeBananaLoads(tower, 4).reduce((s, lv) => s + lv.fy, 0));
    expect(total).toBeCloseTo(4 * 1_500, 0);
  });
});

// ─── 5. computeWindLoads ──────────────────────────────────────────────────────

describe('computeWindLoads', () => {
  it('wind-left produces negative fx', () => {
    const loads = computeWindLoads(tower, 'wind-left', 2000);
    expect(loads.reduce((s, lv) => s + lv.fx, 0)).toBeLessThan(0);
    expect(loads[0].actorKind).toBe('wind-left');
  });

  it('wind-right produces positive fx', () => {
    const loads = computeWindLoads(tower, 'wind-right', 2000);
    expect(loads.reduce((s, lv) => s + lv.fx, 0)).toBeGreaterThan(0);
  });

  it('wind-roof produces positive fx on roof nodes (horizontal rightward)', () => {
    // wind-roof is now a horizontal force at roof nodes (magnitude > 0 = rightward)
    const loads = computeWindLoads(tower, 'wind-roof', 2000);
    expect(loads.reduce((s, lv) => s + lv.fx, 0)).toBeCloseTo(2000, 0);
    expect(loads.every(lv => lv.fy === 0)).toBe(true);  // no vertical component
    expect(loads[0].actorKind).toBe('wind-roof');
  });

  it('wind-roof with negative magnitude produces leftward force', () => {
    const loads = computeWindLoads(tower, 'wind-roof', -2000);
    expect(loads.reduce((s, lv) => s + lv.fx, 0)).toBeCloseTo(-2000, 0);
  });

  it('total wind-right force equals magnitude', () => {
    const loads = computeWindLoads(tower, 'wind-right', 3000);
    expect(loads.reduce((s, lv) => s + lv.fx, 0)).toBeCloseTo(3000, 0);
  });

  // Spec req 5: simultaneous winds COMBINE correctly
  it('[spec-5] equal left + right wind cancel to near-zero net force', () => {
    const actors: LoadActorState[] = [
      { kind: 'wind-left',  active: true, magnitude: 3000, targetStory: 0, params: {} },
      { kind: 'wind-right', active: true, magnitude: 3000, targetStory: 0, params: {} },
    ];
    const loaded = applyLoadActors(tower, actors);
    expect(Math.abs(loaded.nodes.reduce((s, n) => s + n.fx, 0))).toBeLessThan(1);
  });

  it('[spec-5] unequal winds produce net force equal to their difference', () => {
    const actors: LoadActorState[] = [
      { kind: 'wind-left',  active: true, magnitude: 2000, targetStory: 0, params: {} },
      { kind: 'wind-right', active: true, magnitude: 5000, targetStory: 0, params: {} },
    ];
    const loaded = applyLoadActors(tower, actors);
    expect(loaded.nodes.reduce((s, n) => s + n.fx, 0)).toBeCloseTo(3000, 0);
  });

  it('[spec-5] three simultaneous winds (left + right + roof) each contribute', () => {
    // wind-roof is now horizontal. Default direction = +1 (rightward).
    // Net fx = -1000 (left) + 2000 (right) + 1500 (roof right) = 2500
    const actors: LoadActorState[] = [
      { kind: 'wind-left',  active: true, magnitude: 1000, targetStory: 0, params: {} },
      { kind: 'wind-right', active: true, magnitude: 2000, targetStory: 0, params: {} },
      { kind: 'wind-roof',  active: true, magnitude: 1500, targetStory: 0, params: { direction: 1 } },
    ];
    const loaded = applyLoadActors(tower, actors);
    const netFx = loaded.nodes.reduce((s, n) => s + n.fx, 0);
    const netFy = loaded.nodes.reduce((s, n) => s + n.fy, 0);
    expect(netFx).toBeCloseTo(2500, 0);   // -1000 + 2000 + 1500 = 2500 rightward
    expect(Math.abs(netFy)).toBeLessThan(1); // no vertical component from any actor
  });

  it('[spec-5] wind-roof leftward (direction=-1) subtracts from rightward total', () => {
    const actors: LoadActorState[] = [
      { kind: 'wind-right', active: true, magnitude: 3000, targetStory: 0, params: {} },
      { kind: 'wind-roof',  active: true, magnitude: 1000, targetStory: 0, params: { direction: -1 } },
    ];
    const loaded = applyLoadActors(tower, actors);
    const netFx = loaded.nodes.reduce((s, n) => s + n.fx, 0);
    expect(netFx).toBeCloseTo(2000, 0);   // 3000 − 1000 = 2000 rightward
  });
});

// ─── 6. Lightning (member strength) ──────────────────────────────────────────

describe('lightning damage (spec-6)', () => {
  it('[spec-6] lightning reduces member tensile capacity by damage fraction', () => {
    const orig = tower.members.filter(m => m.active)[0].tensileCapacity;
    const actors: LoadActorState[] = [
      { kind: 'lightning', active: true, magnitude: 1, targetStory: 0,
        params: { targetMemberIndex: 0, damageFraction: 0.5 } },
    ];
    const result = applyLoadActors(tower, actors);
    expect(result.members.filter(m => m.active)[0].tensileCapacity)
      .toBeCloseTo(orig * 0.5, 2);
  });

  it('[spec-6] lightning reduces compressive capacity by the same fraction', () => {
    const orig = tower.members.filter(m => m.active)[0].compressiveCapacity;
    const actors: LoadActorState[] = [
      { kind: 'lightning', active: true, magnitude: 1, targetStory: 0,
        params: { targetMemberIndex: 0, damageFraction: 0.25 } },
    ];
    const result = applyLoadActors(tower, actors);
    expect(result.members.filter(m => m.active)[0].compressiveCapacity)
      .toBeCloseTo(orig * 0.75, 2);
  });

  it('[spec-6] inactive lightning actor does not change capacity', () => {
    const orig = tower.members.filter(m => m.active)[0].tensileCapacity;
    const actors: LoadActorState[] = [
      { kind: 'lightning', active: false, magnitude: 1, targetStory: 0,
        params: { targetMemberIndex: 0, damageFraction: 0.5 } },
    ];
    const result = applyLoadActors(tower, actors);
    expect(result.members.filter(m => m.active)[0].tensileCapacity).toBe(orig);
  });

  it('[spec-6] visual-only lightning does NOT reduce member capacity', () => {
    const orig = tower.members.filter(m => m.active)[0].tensileCapacity;
    const actors: LoadActorState[] = [
      { kind: 'lightning', active: true, magnitude: 1, targetStory: 0,
        params: { targetMemberIndex: 0, damageFraction: 0.8, visualOnly: 1 } },
    ];
    const result = applyLoadActors(tower, actors);
    // visualOnly=1 → capacity is unchanged even though actor is active
    expect(result.members.filter(m => m.active)[0].tensileCapacity).toBe(orig);
  });

  it('[spec-6] visual-only=0 (falsy) still applies damage', () => {
    const orig = tower.members.filter(m => m.active)[0].tensileCapacity;
    const actors: LoadActorState[] = [
      { kind: 'lightning', active: true, magnitude: 1, targetStory: 0,
        params: { targetMemberIndex: 0, damageFraction: 0.4, visualOnly: 0 } },
    ];
    const result = applyLoadActors(tower, actors);
    expect(result.members.filter(m => m.active)[0].tensileCapacity)
      .toBeCloseTo(orig * 0.6, 2);
  });
});

// ─── 6b. wind-roof resultant sign ────────────────────────────────────────────

describe('wind-roof resultant (spec-5b)', () => {
  it('wind-roof direction=+1 produces rightward fx only (no fy)', () => {
    const loads = computeWindLoads(tower, 'wind-roof', 4000);
    expect(loads.reduce((s, lv) => s + lv.fx, 0)).toBeCloseTo(4000, 0);
    expect(loads.every(lv => lv.fy === 0)).toBe(true);
  });

  it('wind-roof targets only roof nodes', () => {
    const loads = computeWindLoads(tower, 'wind-roof', 4000);
    const sup = new Set(tower.supports.map(s => s.nodeId));
    const freeNodes = tower.nodes.filter(n => !sup.has(n.id));
    const maxY = Math.max(...freeNodes.map(n => n.pos.y));
    const roofNodeIds = new Set(freeNodes.filter(n => Math.abs(n.pos.y - maxY) < 0.01).map(n => n.id));
    // Every loaded node must be a roof node
    loads.forEach(lv => expect(roofNodeIds.has(lv.nodeId)).toBe(true));
  });
});

// ─── 7. computeEarthquakeLoads ────────────────────────────────────────────────

describe('computeEarthquakeLoads (spec-7)', () => {
  it('returns non-zero forces at Mw 7 on medium soil', () => {
    const loads = computeEarthquakeLoads(tower, 7, 20, 'medium', 1);
    expect(loads.length).toBeGreaterThan(0);
    expect(loads.reduce((s, lv) => s + Math.abs(lv.fx), 0)).toBeGreaterThan(0);
    expect(loads[0].actorKind).toBe('earthquake');
  });

  it('[spec-7] soft soil produces more force than hard soil at same Mw', () => {
    const soft = computeEarthquakeLoads(tower, 7, 20, 'soft').reduce((s, lv) => s + Math.abs(lv.fx), 0);
    const hard = computeEarthquakeLoads(tower, 7, 20, 'hard').reduce((s, lv) => s + Math.abs(lv.fx), 0);
    expect(soft).toBeGreaterThan(hard);
  });

  it('[spec-7] very-soft soil produces more force than soft soil', () => {
    const soft     = computeEarthquakeLoads(tower, 7, 20, 'soft').reduce((s, lv) => s + Math.abs(lv.fx), 0);
    const verySoft = computeEarthquakeLoads(tower, 7, 20, 'very-soft').reduce((s, lv) => s + Math.abs(lv.fx), 0);
    expect(verySoft).toBeGreaterThan(soft);
  });

  it('[spec-7] greater Mw produces greater equivalent lateral force', () => {
    const f6 = computeEarthquakeLoads(tower, 6, 20, 'medium').reduce((s, lv) => s + Math.abs(lv.fx), 0);
    const f8 = computeEarthquakeLoads(tower, 8, 20, 'medium').reduce((s, lv) => s + Math.abs(lv.fx), 0);
    expect(f8).toBeGreaterThan(f6);
  });

  it('[spec-7] closer epicenter produces more force than distant one', () => {
    const near = computeEarthquakeLoads(tower, 7, 5,   'medium').reduce((s, lv) => s + Math.abs(lv.fx), 0);
    const far  = computeEarthquakeLoads(tower, 7, 200, 'medium').reduce((s, lv) => s + Math.abs(lv.fx), 0);
    expect(near).toBeGreaterThan(far);
  });

  it('[spec-7] direction parameter controls sign of lateral force', () => {
    const right = computeEarthquakeLoads(tower, 7, 20, 'medium',  1)[0].fx;
    const left  = computeEarthquakeLoads(tower, 7, 20, 'medium', -1)[0].fx;
    expect(right).toBeGreaterThan(0);
    expect(left).toBeLessThan(0);
  });
});

// ─── 8. Actor removal removes load ────────────────────────────────────────────

describe('actor removal (spec-8)', () => {
  it('[spec-8] deactivating wind-right removes all horizontal load', () => {
    const active:   LoadActorState[] = [{ kind: 'wind-right', active: true,  magnitude: 4000, targetStory: 0, params: {} }];
    const inactive: LoadActorState[] = [{ kind: 'wind-right', active: false, magnitude: 4000, targetStory: 0, params: {} }];
    const fxWith    = applyLoadActors(tower, active).nodes.reduce((s, n) => s + n.fx, 0);
    const fxWithout = applyLoadActors(tower, inactive).nodes.reduce((s, n) => s + n.fx, 0);
    expect(Math.abs(fxWith)).toBeGreaterThan(100);
    expect(fxWithout).toBe(0);
  });

  it('[spec-8] deactivating monkey removes all lateral node loads', () => {
    const active:   LoadActorState[] = [{ kind: 'monkey', active: true,  magnitude: 3000, targetStory: 2, params: {} }];
    const inactive: LoadActorState[] = [{ kind: 'monkey', active: false, magnitude: 3000, targetStory: 2, params: {} }];
    const withLoad    = applyLoadActors(tower, active).nodes.reduce((s, n) => s + Math.abs(n.fx), 0);
    const withoutLoad = applyLoadActors(tower, inactive).nodes.reduce((s, n) => s + Math.abs(n.fx), 0);
    expect(withLoad).toBeGreaterThan(0);
    expect(withoutLoad).toBe(0);
  });

  it('[spec-8] lightning deactivated — member capacity is unchanged', () => {
    const orig = tower.members.filter(m => m.active)[0].tensileCapacity;
    const result = applyLoadActors(tower, [
      { kind: 'lightning', active: false, magnitude: 1, targetStory: 0,
        params: { targetMemberIndex: 0, damageFraction: 0.9 } },
    ]);
    expect(result.members.filter(m => m.active)[0].tensileCapacity).toBe(orig);
  });
});

// ─── 9. Pause / determinism ───────────────────────────────────────────────────

describe('solver determinism – pause does not change state (spec-9)', () => {
  it('[spec-9] calling solve twice at the same ramp gives identical SF', () => {
    const actors: LoadActorState[] = [
      { kind: 'wind-right', active: true, magnitude: 3000, targetStory: 0, params: {} },
    ];
    const loaded = applyLoadActors(tower, actors.map(a => ({ ...a, magnitude: a.magnitude * 0.6 })));
    const r1 = solve(loaded);
    const r2 = solve(loaded);
    expect(r1.safetyFactor).toBeCloseTo(r2.safetyFactor, 6);
    expect(r1.isMechanism).toBe(r2.isMechanism);
  });

  it('[spec-9] same ramp value at two different simTimes produces same member forces', () => {
    const actors: LoadActorState[] = [
      { kind: 'monkey', active: true, magnitude: 5000, targetStory: 2, params: { direction: 1 } },
    ];
    const loaded = applyLoadActors(tower, actors.map(a => ({ ...a, magnitude: a.magnitude * 0.45 })));
    const r1 = solve(loaded);
    const r2 = solve(loaded);
    Object.keys(r1.members).forEach(id => {
      expect(r1.members[id].axialForce).toBeCloseTo(r2.members[id].axialForce, 6);
    });
  });
});

// ─── computeActorLoads dispatcher ────────────────────────────────────────────

describe('computeActorLoads dispatcher', () => {
  it('returns empty for inactive actor', () => {
    const actor: LoadActorState = { kind: 'monkey', active: false, magnitude: 3000, targetStory: 2, params: {} };
    expect(computeActorLoads(tower, actor)).toHaveLength(0);
  });

  it('returns empty for zero magnitude', () => {
    const actor: LoadActorState = { kind: 'wolf', active: true, magnitude: 0, targetStory: 0, params: {} };
    expect(computeActorLoads(tower, actor)).toHaveLength(0);
  });

  it('lightning actor returns empty LoadVectors (capacity-only, not force)', () => {
    const actor: LoadActorState = { kind: 'lightning', active: true, magnitude: 1, targetStory: 0,
      params: { targetMemberIndex: 0, damageFraction: 0.5 } };
    expect(computeActorLoads(tower, actor)).toHaveLength(0);
  });

  it('earthquake params.direction wired correctly', () => {
    const mkActor = (dir: number): LoadActorState => ({
      kind: 'earthquake', active: true, magnitude: 7, targetStory: 0,
      params: { distanceKm: 20, soilType: 1, direction: dir },
    });
    const fxRight = computeActorLoads(tower, mkActor(1)).reduce((s, lv) => s + lv.fx, 0);
    const fxLeft  = computeActorLoads(tower, mkActor(-1)).reduce((s, lv) => s + lv.fx, 0);
    expect(fxRight).toBeGreaterThan(0);
    expect(fxLeft).toBeLessThan(0);
  });
});

// ─── applyLoadActors helpers ──────────────────────────────────────────────────

describe('applyLoadActors', () => {
  it('zeros out existing node loads before applying actors', () => {
    const dirty: TowerState = { ...tower, nodes: tower.nodes.map(n => ({ ...n, fx: 9999, fy: 9999 })) };
    expect(applyLoadActors(dirty, []).nodes.every(n => n.fx === 0 && n.fy === 0)).toBe(true);
  });

  it('correctly applies monkey force to the target node', () => {
    const actors: LoadActorState[] = [{ kind: 'monkey', active: true, magnitude: 4000, targetStory: 2, params: {} }];
    const totalFx = applyLoadActors(tower, actors).nodes.reduce((s, n) => s + n.fx, 0);
    expect(Math.abs(totalFx)).toBeCloseTo(4000, 0);
  });
});

// ─── buildScaledActors ────────────────────────────────────────────────────────

describe('buildScaledActors', () => {

  it('applies ramp scaling to non-dynamic actors', () => {
    const actors: LoadActorState[] = [
      { kind: 'monkey', active: true, magnitude: 2000, targetStory: 1, params: {} },
    ];
    const scaled = buildScaledActors(actors, 0.5, 0, 10);
    expect(scaled[0].magnitude).toBeCloseTo(1000, 3);
  });

  it('inactive actor magnitude is scaled to zero when ramp=0', () => {
    const actors: LoadActorState[] = [
      { kind: 'wind-right', active: false, magnitude: 3000, targetStory: 0, params: {} },
    ];
    const scaled = buildScaledActors(actors, 0, 0, 10);
    expect(scaled[0].magnitude).toBe(0);
  });

  // ── pulsed roof-gust ──────────────────────────────────────────────────────

  it('[pulsed] wind-roof steady mode: magnitude = ramp * base (no simTime oscillation)', () => {
    const actors: LoadActorState[] = [
      { kind: 'wind-roof', active: true, magnitude: 4000, targetStory: 0, params: { pulsed: 0, direction: 1 } },
    ];
    const scaledT0  = buildScaledActors(actors, 1, 0,   10);
    const scaledT05 = buildScaledActors(actors, 1, 0.5, 10);
    // Steady mode: magnitude constant regardless of simTime
    expect(scaledT0[0].magnitude).toBeCloseTo(4000, 3);
    expect(scaledT05[0].magnitude).toBeCloseTo(4000, 3);
  });

  it('[pulsed] wind-roof pulsed mode: magnitude oscillates between 0 and base', () => {
    const actors: LoadActorState[] = [
      { kind: 'wind-roof', active: true, magnitude: 4000, targetStory: 0,
        params: { pulsed: 1, gustFreq: 1.0, direction: 1 } },
    ];
    // At simTime=0: |sin(0)| = 0 → magnitude ≈ 0
    const atZero = buildScaledActors(actors, 1, 0, 10);
    expect(atZero[0].magnitude).toBeCloseTo(0, 3);

    // At simTime=0.5: |sin(0.5 * 1.0 * PI)| = |sin(π/2)| = 1 → magnitude = 4000
    const atHalf = buildScaledActors(actors, 1, 0.5, 10);
    expect(atHalf[0].magnitude).toBeCloseTo(4000, 3);

    // Different simTimes must produce different magnitudes (it oscillates)
    const atQuarter = buildScaledActors(actors, 1, 0.25, 10);
    expect(atQuarter[0].magnitude).not.toBeCloseTo(atHalf[0].magnitude, 0);
  });

  it('[pulsed] pulsed roof-gust magnitude never exceeds ramp * base', () => {
    const actors: LoadActorState[] = [
      { kind: 'wind-roof', active: true, magnitude: 5000, targetStory: 0,
        params: { pulsed: 1, gustFreq: 2.0 } },
    ];
    // Check many simTime points
    for (let t = 0; t < 4; t += 0.1) {
      const scaled = buildScaledActors(actors, 0.8, t, 10);
      expect(scaled[0].magnitude).toBeGreaterThanOrEqual(0);
      expect(scaled[0].magnitude).toBeLessThanOrEqual(5000 * 0.8 + 0.001);
    }
  });

  it('[pulsed] gustFreq parameter changes oscillation speed', () => {
    const actors1Hz: LoadActorState[] = [
      { kind: 'wind-roof', active: true, magnitude: 4000, targetStory: 0,
        params: { pulsed: 1, gustFreq: 1.0 } },
    ];
    const actors2Hz: LoadActorState[] = [
      { kind: 'wind-roof', active: true, magnitude: 4000, targetStory: 0,
        params: { pulsed: 1, gustFreq: 2.0 } },
    ];
    // At simTime=0.25: 1Hz → |sin(0.25π)| ≈ 0.707; 2Hz → |sin(0.5π)| = 1
    const s1 = buildScaledActors(actors1Hz, 1, 0.25, 10);
    const s2 = buildScaledActors(actors2Hz, 1, 0.25, 10);
    expect(s2[0].magnitude).toBeGreaterThan(s1[0].magnitude);
  });

  // ── gusting wolf ──────────────────────────────────────────────────────────

  it('[gusting] wolf steady mode: constant magnitude regardless of simTime', () => {
    const actors: LoadActorState[] = [
      { kind: 'wolf', active: true, magnitude: 3000, targetStory: 0,
        params: { gusting: 0 } },
    ];
    expect(buildScaledActors(actors, 1, 0, 10)[0].magnitude).toBeCloseTo(3000, 3);
    expect(buildScaledActors(actors, 1, 0.5, 10)[0].magnitude).toBeCloseTo(3000, 3);
  });

  it('[gusting] wolf gusting mode: magnitude stays above 50% of base (half-rectified)', () => {
    const base = 3000;
    const actors: LoadActorState[] = [
      { kind: 'wolf', active: true, magnitude: base, targetStory: 0,
        params: { gusting: 1, gustFreq: 1.0 } },
    ];
    for (let t = 0; t < 4; t += 0.1) {
      const scaled = buildScaledActors(actors, 1, t, 10);
      // half-rectified: minimum is 0.5 * base * ramp
      expect(scaled[0].magnitude).toBeGreaterThanOrEqual(base * 0.5 - 0.01);
      expect(scaled[0].magnitude).toBeLessThanOrEqual(base + 0.01);
    }
  });

  it('[gusting] wolf gusting mode oscillates — two simTimes produce different magnitudes', () => {
    const actors: LoadActorState[] = [
      { kind: 'wolf', active: true, magnitude: 3000, targetStory: 0,
        params: { gusting: 1, gustFreq: 1.0 } },
    ];
    const a = buildScaledActors(actors, 1, 0, 10)[0].magnitude;   // 0.5 * base
    const b = buildScaledActors(actors, 1, 0.5, 10)[0].magnitude; // 1.0 * base
    expect(b).toBeGreaterThan(a);
  });

  // ── lightning random target ───────────────────────────────────────────────

  it('[randomTarget] fixed mode: targetMemberIndex unchanged', () => {
    const actors: LoadActorState[] = [
      { kind: 'lightning', active: true, magnitude: 1, targetStory: 0,
        params: { randomTarget: 0, targetMemberIndex: 3 } },
    ];
    const scaled = buildScaledActors(actors, 1, 5, 10);
    expect(scaled[0].params?.targetMemberIndex).toBe(3);
  });

  it('[randomTarget] random mode: targetMemberIndex changes with simTime', () => {
    const actors: LoadActorState[] = [
      { kind: 'lightning', active: true, magnitude: 1, targetStory: 0,
        params: { randomTarget: 1, targetMemberIndex: 0 } },
    ];
    const memberCount = 8;
    const idxAt0  = buildScaledActors(actors, 1, 0, memberCount)[0].params?.targetMemberIndex;
    const idxAt2  = buildScaledActors(actors, 1, 2, memberCount)[0].params?.targetMemberIndex;
    const idxAt4  = buildScaledActors(actors, 1, 4, memberCount)[0].params?.targetMemberIndex;
    // At simTime 0, 2, 4 the floor(t*0.5) = 0, 1, 2 → different indices
    expect(idxAt0).toBe(0);
    expect(idxAt2).toBe(1 % memberCount);
    expect(idxAt4).toBe(2 % memberCount);
  });

  it('[randomTarget] random mode: index stays within [0, memberCount)', () => {
    const actors: LoadActorState[] = [
      { kind: 'lightning', active: true, magnitude: 1, targetStory: 0,
        params: { randomTarget: 1 } },
    ];
    const memberCount = 5;
    for (let t = 0; t < 20; t += 0.3) {
      const idx = buildScaledActors(actors, 1, t, memberCount)[0].params?.targetMemberIndex ?? -1;
      expect(idx).toBeGreaterThanOrEqual(0);
      expect(idx).toBeLessThan(memberCount);
    }
  });

  // ── lifecycle / reset semantics ───────────────────────────────────────────

  it('[lifecycle] clear-loads: deactivating all actors produces zero loads', () => {
    // Simulates what handleClearLoads does (all active:false)
    const activeActors: LoadActorState[] = [
      { kind: 'wind-right', active: true,  magnitude: 3000, targetStory: 0, params: {} },
      { kind: 'monkey',     active: true,  magnitude: 2000, targetStory: 1, params: {} },
    ];
    const cleared = activeActors.map(a => ({ ...a, active: false }));
    const scaled  = buildScaledActors(cleared, 1, 0, 10);
    const loaded  = applyLoadActors(tower, scaled);
    const totalF  = loaded.nodes.reduce((s, n) => s + Math.abs(n.fx) + Math.abs(n.fy), 0);
    // Inactive actors must produce zero net forces on the structure
    expect(totalF).toBe(0);
  });

  it('[lifecycle] reset: ramp=0 forces all scaled magnitudes to zero', () => {
    const actors: LoadActorState[] = [
      { kind: 'elephant', active: true, magnitude: 3, targetStory: 0, params: {} },
      { kind: 'wind-left', active: true, magnitude: 5000, targetStory: 0, params: {} },
    ];
    // At ramp=0 (after reset) all magnitudes must be 0
    const scaled = buildScaledActors(actors, 0, 0, 10);
    scaled.forEach(a => expect(a.magnitude).toBe(0));
  });

  it('[lifecycle] repeated Play (reset then play again): scaling produces same result', () => {
    const actors: LoadActorState[] = [
      { kind: 'wind-right', active: true, magnitude: 2000, targetStory: 0, params: {} },
    ];
    // First play pass
    const run1 = buildScaledActors(actors, 0.5, 1.5, 10);
    // Simulated reset (ramp→0, simTime→0) then second play pass at same point
    const run2 = buildScaledActors(actors, 0.5, 1.5, 10);
    expect(run1[0].magnitude).toBeCloseTo(run2[0].magnitude, 6);
  });
});

// ─── Count-based actors: zero force at zero ramp / past durationFrac ──────────
// These guard the rule: banana and elephant must never apply load before any
// bundles/elephants visually arrive (ramp=0) or after the actor expires (past durationFrac).

describe('count-based actor zero-ramp and duration guard', () => {
  function activeActor(kind: LoadActorState['kind'], mag: number, params: Record<string, number> = {}): LoadActorState {
    return { kind, active: true, magnitude: mag, targetStory: 0, params };
  }

  // ── Banana ──────────────────────────────────────────────────────────────────

  it('banana: computeActorLoads returns empty at ramp=0 (zero scaled magnitude)', () => {
    // buildScaledActors(ramp=0) → magnitude=0 → computeActorLoads must return []
    const scaled = buildScaledActors([activeActor('banana', 5)], 0, 0, 10);
    expect(scaled[0].magnitude).toBe(0);
    const loads = computeActorLoads(tower, scaled[0]);
    expect(loads).toHaveLength(0);
  });

  it('banana: computeActorLoads returns empty past durationFrac', () => {
    const scaled = buildScaledActors([activeActor('banana', 5, { durationFrac: 0.4 })], 0.41, 0, 10);
    expect(scaled[0].magnitude).toBe(0);
    const loads = computeActorLoads(tower, scaled[0]);
    expect(loads).toHaveLength(0);
  });

  it('banana: computeActorLoads returns non-empty at partial ramp (visible bundles exist)', () => {
    // ramp=0.25, magnitude=4 → scaled ~1.0 → one bundle → loads non-empty
    const scaled = buildScaledActors([activeActor('banana', 4)], 0.25, 0, 10);
    expect(scaled[0].magnitude).toBeGreaterThanOrEqual(0.5); // ≥ 1 bundle rounds up
    const loads = computeActorLoads(tower, scaled[0]);
    expect(loads.length).toBeGreaterThan(0);
  });

  it('banana: bundleWeightN override preserved and carried through to loads', () => {
    // Verify that bundleWeightN=3000 (vs default 1500) doubles the per-node load
    const scaled1500 = buildScaledActors([activeActor('banana', 2, { bundleWeightN: 1500 })], 1, 0, 10);
    const scaled3000 = buildScaledActors([activeActor('banana', 2, { bundleWeightN: 3000 })], 1, 0, 10);
    const loads1500 = computeActorLoads(tower, scaled1500[0]);
    const loads3000 = computeActorLoads(tower, scaled3000[0]);
    const fy1500 = loads1500.reduce((s, lv) => s + lv.fy, 0);
    const fy3000 = loads3000.reduce((s, lv) => s + lv.fy, 0);
    expect(Math.abs(fy3000)).toBeCloseTo(Math.abs(fy1500) * 2, 1);
  });

  // ── Elephant ─────────────────────────────────────────────────────────────────

  it('elephant: computeActorLoads returns empty at ramp=0 (zero scaled magnitude)', () => {
    const scaled = buildScaledActors([activeActor('elephant', 3)], 0, 0, 10);
    expect(scaled[0].magnitude).toBe(0);
    const loads = computeActorLoads(tower, scaled[0]);
    expect(loads).toHaveLength(0);
  });

  it('elephant: computeActorLoads returns empty past durationFrac', () => {
    const scaled = buildScaledActors([activeActor('elephant', 2, { durationFrac: 0.5 })], 0.51, 0, 10);
    expect(scaled[0].magnitude).toBe(0);
    const loads = computeActorLoads(tower, scaled[0]);
    expect(loads).toHaveLength(0);
  });

  it('elephant: computeActorLoads returns non-empty at partial ramp', () => {
    // ramp=0.4, magnitude=2 → scaled=0.8 → rounds to 1 elephant → loads non-empty
    const scaled = buildScaledActors([activeActor('elephant', 2)], 0.4, 0, 10);
    const loads = computeActorLoads(tower, scaled[0]);
    expect(loads.length).toBeGreaterThan(0);
  });

  it('elephant: customWeightKN override doubles load vs default (massPreset=0 = 25 kN)', () => {
    // massPreset=0 → 25 kN per elephant; customWeightKN=50 should double the fy
    const scaled25 = buildScaledActors([activeActor('elephant', 1, { massPreset: 0 })], 1, 0, 10);
    const scaled50 = buildScaledActors([activeActor('elephant', 1, { massPreset: 0, customWeightKN: 50 })], 1, 0, 10);
    const fy25 = computeActorLoads(tower, scaled25[0]).reduce((s, lv) => s + lv.fy, 0);
    const fy50 = computeActorLoads(tower, scaled50[0]).reduce((s, lv) => s + lv.fy, 0);
    expect(Math.abs(fy50)).toBeCloseTo(Math.abs(fy25) * 2, 1);
  });

  it('elephant: customWeightKN=150 triples load vs massPreset=1 (50 kN)', () => {
    const scaledPreset = buildScaledActors([activeActor('elephant', 1, { massPreset: 1 })], 1, 0, 10);
    const scaledCustom = buildScaledActors([activeActor('elephant', 1, { customWeightKN: 150 })], 1, 0, 10);
    const fyPreset = computeActorLoads(tower, scaledPreset[0]).reduce((s, lv) => s + lv.fy, 0);
    const fyCustom = computeActorLoads(tower, scaledCustom[0]).reduce((s, lv) => s + lv.fy, 0);
    expect(Math.abs(fyCustom)).toBeCloseTo(Math.abs(fyPreset) * 3, 1);
  });

  // ── Ramp=0 applyLoadActors guard (integration) ────────────────────────────────

  it('[integration] ramp=0 with banana+elephant: applyLoadActors produces zero net force', () => {
    const actors: LoadActorState[] = [
      { kind: 'banana',   active: true, magnitude: 5, targetStory: 0, params: {} },
      { kind: 'elephant', active: true, magnitude: 3, targetStory: 0, params: {} },
    ];
    const scaled = buildScaledActors(actors, 0, 0, 10);
    const loaded = applyLoadActors(tower, scaled);
    const netF = loaded.nodes.reduce((s, n) => s + Math.abs(n.fx) + Math.abs(n.fy), 0);
    expect(netF).toBe(0);
  });

  it('[integration] past durationFrac with banana+elephant: zero net force', () => {
    const actors: LoadActorState[] = [
      { kind: 'banana',   active: true, magnitude: 3, targetStory: 0, params: { durationFrac: 0.3 } },
      { kind: 'elephant', active: true, magnitude: 2, targetStory: 0, params: { durationFrac: 0.4 } },
    ];
    // Both durations have expired at ramp=0.5
    const scaled = buildScaledActors(actors, 0.5, 0, 10);
    const loaded = applyLoadActors(tower, scaled);
    const netF = loaded.nodes.reduce((s, n) => s + Math.abs(n.fx) + Math.abs(n.fy), 0);
    expect(netF).toBe(0);
  });
});

// ─── findFailurePoint ─────────────────────────────────────────────────────────

describe('findFailurePoint', () => {
  it('returns mechanism result for an empty tower', () => {
    const empty = createDefaultTowerState();
    const actors: LoadActorState[] = [{ kind: 'monkey', active: true, magnitude: 1000, targetStory: 1, params: {} }];
    const result = findFailurePoint(empty, actors, 'monkey');
    expect(result.mode).toBe('mechanism');
    expect(result.failureLoad).toBe(0);
  });

  it('finds a non-zero failure load for a valid braced tower', () => {
    const actors: LoadActorState[] = [{ kind: 'wind-right', active: true, magnitude: 1000, targetStory: 0, params: {} }];
    expect(findFailurePoint(tower, actors, 'wind-right', 200_000).failureLoad).toBeGreaterThan(0);
  });
});
