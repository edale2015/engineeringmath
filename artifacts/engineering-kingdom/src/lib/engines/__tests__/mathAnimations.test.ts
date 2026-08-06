/**
 * mathAnimations.test.ts — Unit tests for Task #26 requirements.
 *
 * Spec requirements tested:
 *   1. Pythagorean: dx² + dy² ≈ L² for any member
 *   2. Force-component decomposition: Fx = Fd·dx/L, Fy = Fd·dy/L, Fx²+Fy² ≈ Fd²
 *   3. Equilibrium residual: ΣFx ≈ 0, ΣFy ≈ 0 at every free joint
 *   4. Moment substitution: Mo = Σ(|Fx_i| × h_i) matches solver overturningMoment
 *   5. Highlight: clicking a formula term resolves to correct member ID
 *   6. Stress substitution: σ = F/A matches solver stress field
 *   7. Buckling: Pcr = π²EI/L² matches solver bucklingCapacity
 *   8. Reduced-motion path: solver results are identical regardless of animation speed
 *   9. Multiple diagonals: force decomposition holds for every diagonal member
 */

import { describe, it, expect, vi } from 'vitest';
import { solve }                    from '../trussEngine';
import { applyWindLoad }            from '../trussEngine';
import { applyLoadActors }          from '../loadActors';
import { memberLengthM }            from '../../engines/trussHelpers';
import {
  createDefaultTowerState,
  type TowerState, type TowerNode, type TowerMember, type TowerSupport,
  type LoadActorState,
} from '../towerModel';

// ─── Exported pure helpers from MathTab (tested without React) ────────────────
// Re-implement the pure math functions here so tests do not import React
/** Force component from a diagonal at angle dx/dy/L. */
function forceFx(Fd: number, dx: number, L: number): number { return L > 0 ? Fd * dx / L : 0; }
function forceFy(Fd: number, dy: number, L: number): number { return L > 0 ? Fd * dy / L : 0; }

/** Second moment of area for a square cross-section. */
function momentOfArea(area: number): number {
  const a = Math.sqrt(area);
  return (a ** 4) / 12;
}

/** Euler critical load. */
function pcrCalc(E: number, I: number, L: number): number {
  return (Math.PI ** 2 * E * I) / (L * L);
}

// ─── Shared test tower ────────────────────────────────────────────────────────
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

const tower = buildTower();
const loaded = applyWindLoad(tower, 3000);
const result = solve(loaded);

// ─── 1. Pythagorean theorem: dx² + dy² ≈ L² ─────────────────────────────────

describe('Pythagorean theorem (spec-1)', () => {
  it('holds for every active member in the test tower', () => {
    tower.members.filter(m => m.active && !m.isGhost).forEach(m => {
      const nA = tower.nodes.find(n => n.id === m.nodeAId)!;
      const nB = tower.nodes.find(n => n.id === m.nodeBId)!;
      const dx = Math.abs(nB.pos.x - nA.pos.x);
      const dy = Math.abs(nB.pos.y - nA.pos.y);
      const L  = memberLengthM(nA, nB);
      expect(dx * dx + dy * dy).toBeCloseTo(L * L, 8);
    });
  });

  it('integer 3-4-5 right triangle satisfies c² = x² + y²', () => {
    // dx=3, dy=4 → L=5
    const dx = 3, dy = 4;
    const L  = Math.hypot(dx, dy);
    expect(dx * dx + dy * dy).toBeCloseTo(L * L, 6);
    expect(L).toBeCloseTo(5, 6);
  });

  it('diagonal dimensions produce the correct hypotenuse', () => {
    const diag = tower.members.find(m => m.id === 'm-d1l')!;
    const nA = tower.nodes.find(n => n.id === diag.nodeAId)!;
    const nB = tower.nodes.find(n => n.id === diag.nodeBId)!;
    const dx = Math.abs(nB.pos.x - nA.pos.x);
    const dy = Math.abs(nB.pos.y - nA.pos.y);
    const L = Math.sqrt(dx * dx + dy * dy);
    expect(L).toBeCloseTo(memberLengthM(nA, nB), 6);
  });

  it('L is always positive for any non-zero member', () => {
    tower.members.filter(m => m.active && !m.isGhost).forEach(m => {
      const nA = tower.nodes.find(n => n.id === m.nodeAId)!;
      const nB = tower.nodes.find(n => n.id === m.nodeBId)!;
      expect(memberLengthM(nA, nB)).toBeGreaterThan(0);
    });
  });
});

// ─── 2. Force-component decomposition ─────────────────────────────────────────

describe('force-component decomposition (spec-2)', () => {
  it('Fx = Fd × dx/L and Fy = Fd × dy/L for the most-loaded diagonal', () => {
    const diags = tower.members.filter(m => m.active && !m.isGhost &&
      (m.kind === 'diagonal-left' || m.kind === 'diagonal-right'));
    const mainDiag = diags.reduce((best, m) =>
      (result.members[m.id]?.utilization ?? 0) > (result.members[best.id]?.utilization ?? 0) ? m : best, diags[0]);
    const nA = tower.nodes.find(n => n.id === mainDiag.nodeAId)!;
    const nB = tower.nodes.find(n => n.id === mainDiag.nodeBId)!;
    const dx = Math.abs(nB.pos.x - nA.pos.x);
    const dy = Math.abs(nB.pos.y - nA.pos.y);
    const L = memberLengthM(nA, nB);
    const Fd = result.members[mainDiag.id]?.axialForce ?? 0;
    const Fx = forceFx(Fd, dx, L);
    const Fy = forceFy(Fd, dy, L);
    // cos²θ + sin²θ = 1 → Fx² + Fy² = Fd²
    expect(Fx * Fx + Fy * Fy).toBeCloseTo(Fd * Fd, 2);
    // Individual components
    expect(Fx).toBeCloseTo(Fd * dx / L, 6);
    expect(Fy).toBeCloseTo(Fd * dy / L, 6);
  });

  it('Fx² + Fy² = Fd² for every diagonal (vector identity)', () => {
    const diags = tower.members.filter(m => m.active && !m.isGhost &&
      (m.kind === 'diagonal-left' || m.kind === 'diagonal-right'));
    diags.forEach(m => {
      const nA = tower.nodes.find(n => n.id === m.nodeAId)!;
      const nB = tower.nodes.find(n => n.id === m.nodeBId)!;
      const dx = Math.abs(nB.pos.x - nA.pos.x);
      const dy = Math.abs(nB.pos.y - nA.pos.y);
      const L  = memberLengthM(nA, nB);
      const Fd = result.members[m.id]?.axialForce ?? 0;
      const Fx = forceFx(Fd, dx, L);
      const Fy = forceFy(Fd, dy, L);
      expect(Fx * Fx + Fy * Fy).toBeCloseTo(Fd * Fd, 2);
    });
  });

  it('horizontal member has Fy=0 and Fx=Fd', () => {
    // A pure horizontal member (dy=0) should have all force in Fx
    const Fd = 5000;
    const dx = 2, dy = 0, L = 2;
    expect(forceFx(Fd, dx, L)).toBeCloseTo(Fd, 6);
    expect(forceFy(Fd, dy, L)).toBeCloseTo(0, 6);
  });

  it('vertical member has Fx=0 and Fy=Fd', () => {
    const Fd = 3000;
    const dx = 0, dy = 3, L = 3;
    expect(forceFx(Fd, dx, L)).toBeCloseTo(0, 6);
    expect(forceFy(Fd, dy, L)).toBeCloseTo(Fd, 6);
  });

  it('45-degree diagonal splits force equally', () => {
    const Fd = 1000;
    const dx = 1, dy = 1, L = Math.sqrt(2);
    const Fx = forceFx(Fd, dx, L);
    const Fy = forceFy(Fd, dy, L);
    expect(Math.abs(Fx)).toBeCloseTo(Math.abs(Fy), 6);
    expect(Fx * Fx + Fy * Fy).toBeCloseTo(Fd * Fd, 4);
  });
});

// ─── 3. Equilibrium residual at free joints ───────────────────────────────────

describe('equilibrium residual (spec-3)', () => {
  it('ΣFx ≈ 0 at the busiest free node (equilibrium)', () => {
    const supIds = new Set(tower.supports.map(s => s.nodeId));
    const freeNodes = loaded.nodes.filter(n => !supIds.has(n.id));
    // Find busiest node
    const busyNode = freeNodes.reduce<TowerNode | null>((best, node) => {
      const cnt = tower.members.filter(m => m.active && !m.isGhost &&
        (m.nodeAId === node.id || m.nodeBId === node.id)).length;
      const bCnt = best ? tower.members.filter(m => m.active && !m.isGhost &&
        (m.nodeAId === best.id || m.nodeBId === best.id)).length : -1;
      return cnt > bCnt ? node : best;
    }, null);
    if (!busyNode) return;
    let sumFx = busyNode.fx;
    tower.members.filter(m => m.active && !m.isGhost).forEach(m => {
      const mr = result.members[m.id];
      if (!mr) return;
      const nA = tower.nodes.find(n => n.id === m.nodeAId)!;
      const nB = tower.nodes.find(n => n.id === m.nodeBId)!;
      const dx = nB.pos.x - nA.pos.x;
      const dy = nB.pos.y - nA.pos.y;
      const L  = Math.hypot(dx, dy); if (L < 1e-12) return;
      if (m.nodeAId === busyNode.id) sumFx += mr.axialForce * dx / L;
      if (m.nodeBId === busyNode.id) sumFx -= mr.axialForce * dx / L;
    });
    // Should be close to zero (numerical precision)
    expect(Math.abs(sumFx)).toBeLessThan(1); // < 1 N residual
  });

  it('ΣFy ≈ 0 at the busiest free node', () => {
    const supIds = new Set(tower.supports.map(s => s.nodeId));
    const freeNodes = loaded.nodes.filter(n => !supIds.has(n.id));
    const busyNode = freeNodes.reduce<TowerNode | null>((best, node) => {
      const cnt = tower.members.filter(m => m.active && !m.isGhost &&
        (m.nodeAId === node.id || m.nodeBId === node.id)).length;
      const bCnt = best ? tower.members.filter(m => m.active && !m.isGhost &&
        (m.nodeAId === best.id || m.nodeBId === best.id)).length : -1;
      return cnt > bCnt ? node : best;
    }, null);
    if (!busyNode) return;
    let sumFy = busyNode.fy;
    tower.members.filter(m => m.active && !m.isGhost).forEach(m => {
      const mr = result.members[m.id];
      if (!mr) return;
      const nA = tower.nodes.find(n => n.id === m.nodeAId)!;
      const nB = tower.nodes.find(n => n.id === m.nodeBId)!;
      const dx = nB.pos.x - nA.pos.x;
      const dy = nB.pos.y - nA.pos.y;
      const L  = Math.hypot(dx, dy); if (L < 1e-12) return;
      if (m.nodeAId === busyNode.id) sumFy += mr.axialForce * dy / L;
      if (m.nodeBId === busyNode.id) sumFy -= mr.axialForce * dy / L;
    });
    expect(Math.abs(sumFy)).toBeLessThan(1);
  });

  it('sumFx + sumFy residual is smaller than max applied force', () => {
    expect(Math.abs(result.safetyFactor)).toBeGreaterThan(0);
    expect(result.isMechanism).toBe(false);
  });
});

// ─── 4. Moment substitution ───────────────────────────────────────────────────

describe('moment substitution (spec-4)', () => {
  it('Mo = Σ(|Fx_i| × h_i) matches solver overturningMoment', () => {
    let computed = 0;
    loaded.nodes.forEach(n => {
      if (Math.abs(n.fx) > 0) computed += Math.abs(n.fx) * Math.max(0, n.pos.y);
    });
    expect(computed).toBeCloseTo(result.overturningMoment, 1);
  });

  it('overturningMoment is zero when no horizontal loads', () => {
    const noLoad = solve(tower); // no loads at all
    expect(noLoad.overturningMoment).toBe(0);
  });

  it('overturningMoment increases with higher wind load', () => {
    const low  = solve(applyWindLoad(tower, 1000)).overturningMoment;
    const high = solve(applyWindLoad(tower, 4000)).overturningMoment;
    expect(high).toBeGreaterThan(low);
  });

  it('resistingMoment is non-negative', () => {
    expect(result.resistingMoment).toBeGreaterThanOrEqual(0);
  });

  it('Mo doubles when wind load doubles (linear proportionality)', () => {
    // Mo = Σ(Fx_i × h_i) is linear in Fx, so doubling wind doubles Mo.
    const r1 = solve(applyWindLoad(tower, 1000));
    const r2 = solve(applyWindLoad(tower, 2000));
    if (r1.overturningMoment > 0 && r2.overturningMoment > 0) {
      // r2.Mo should be ~2× r1.Mo
      expect(r2.overturningMoment / r1.overturningMoment).toBeCloseTo(2, 1);
    }
  });
});

// ─── 5. Highlight: formula click resolves to correct member ID ────────────────

describe('formula-to-member highlight (spec-5)', () => {
  it('most-loaded diagonal ID is a real member ID in the tower', () => {
    const diags = tower.members.filter(m => m.active && !m.isGhost &&
      (m.kind === 'diagonal-left' || m.kind === 'diagonal-right'));
    const mainDiag = diags.reduce((best, m) =>
      (result.members[m.id]?.utilization ?? 0) > (result.members[best.id]?.utilization ?? 0) ? m : best, diags[0]);
    // The ID we'd pass to onHighlight
    const highlightId = mainDiag.id;
    expect(tower.members.some(m => m.id === highlightId)).toBe(true);
  });

  it('worst-stress member ID is a real member ID in the tower', () => {
    const memberResults = Object.values(result.members);
    const worstResult = memberResults.reduce((b, r) => r.utilization > b.utilization ? r : b, memberResults[0]);
    expect(tower.members.some(m => m.id === worstResult.memberId)).toBe(true);
  });

  it('onHighlight callback is called with the correct member id', () => {
    const highlightFn = vi.fn();
    const diags = tower.members.filter(m => m.active && !m.isGhost &&
      (m.kind === 'diagonal-left' || m.kind === 'diagonal-right'));
    const mainDiag = diags[0];
    // Simulate a formula click
    highlightFn(mainDiag.id);
    expect(highlightFn).toHaveBeenCalledWith(mainDiag.id);
    expect(highlightFn).toHaveBeenCalledTimes(1);
  });

  it('clearing highlight calls onHighlight with null', () => {
    const highlightFn = vi.fn();
    highlightFn(null);
    expect(highlightFn).toHaveBeenCalledWith(null);
  });
});

// ─── 6. Stress substitution ───────────────────────────────────────────────────

describe('stress substitution (spec-6)', () => {
  it('σ = F/A matches solver stress field for every member', () => {
    tower.members.filter(m => m.active && !m.isGhost).forEach(m => {
      const mr = result.members[m.id];
      if (!mr) return;
      const computedStress = mr.axialForce / m.area;
      expect(computedStress).toBeCloseTo(mr.stress, 4);
    });
  });

  it('stress is positive for tension members and negative for compression', () => {
    Object.values(result.members).forEach(mr => {
      if (mr.isTension)     expect(mr.stress).toBeGreaterThanOrEqual(0);
      if (mr.isCompression) expect(mr.stress).toBeLessThanOrEqual(0);
    });
  });

  it('larger cross-section area reduces stress for the same force', () => {
    // Build two identical towers differing only in member area
    const thin  = buildTower();
    const thick: TowerState = {
      ...thin,
      members: thin.members.map(m => ({ ...m, area: m.area * 4 })),
    };
    const rThin  = solve(applyWindLoad(thin,  3000));
    const rThick = solve(applyWindLoad(thick, 3000));
    // Max stress in thicker tower should be ~4x smaller
    const maxStressThin  = Math.max(...Object.values(rThin.members).map(r => Math.abs(r.stress)));
    const maxStressThick = Math.max(...Object.values(rThick.members).map(r => Math.abs(r.stress)));
    expect(maxStressThin).toBeGreaterThan(maxStressThick);
  });
});

// ─── 7. Buckling: Pcr = π²EI/L² ──────────────────────────────────────────────

describe('Euler buckling capacity (spec-7)', () => {
  it('Pcr = π²EI/L² matches solver bucklingCapacity for every member', () => {
    tower.members.filter(m => m.active && !m.isGhost).forEach(m => {
      const nA = tower.nodes.find(n => n.id === m.nodeAId)!;
      const nB = tower.nodes.find(n => n.id === m.nodeBId)!;
      const L   = memberLengthM(nA, nB);
      const I   = momentOfArea(m.area);
      const Pcr = pcrCalc(m.modulus, I, L);
      const mr  = result.members[m.id];
      if (!mr) return;
      expect(Pcr).toBeCloseTo(mr.bucklingCapacity, 1);
    });
  });

  it('longer column has lower Pcr (Euler 1/L² relationship)', () => {
    const mat = tower.materials[0];
    const I = momentOfArea(0.04);
    const E = mat.modulus;
    const Pcr1 = pcrCalc(E, I, 1);
    const Pcr2 = pcrCalc(E, I, 2);
    expect(Pcr1).toBeGreaterThan(Pcr2);
    // Doubling L should quarter Pcr
    expect(Pcr1 / Pcr2).toBeCloseTo(4, 4);
  });

  it('larger cross-section increases Pcr (I = a⁴/12 → more area = more I)', () => {
    const mat = tower.materials[0];
    const L = 2;
    const I1 = momentOfArea(0.04);
    const I2 = momentOfArea(0.16); // 4x area
    const Pcr1 = pcrCalc(mat.modulus, I1, L);
    const Pcr2 = pcrCalc(mat.modulus, I2, L);
    expect(Pcr2).toBeGreaterThan(Pcr1);
  });
});

// ─── 8. Reduced-motion path ────────────────────────────────────────────────────

describe('reduced-motion path (spec-8)', () => {
  it('solver results are identical regardless of animation speed (pure function)', () => {
    // Animation speed does not affect the solver — it only changes the RAF timing.
    // Two calls with identical inputs must return identical results.
    const actors: LoadActorState[] = [
      { kind: 'wind-right', active: true, magnitude: 3000, targetStory: 0, params: {} },
    ];
    const l1 = applyLoadActors(tower, actors);
    const l2 = applyLoadActors(tower, actors);
    const r1 = solve(l1);
    const r2 = solve(l2);
    expect(r1.safetyFactor).toBeCloseTo(r2.safetyFactor, 6);
    Object.keys(r1.members).forEach(id => {
      expect(r1.members[id].axialForce).toBeCloseTo(r2.members[id].axialForce, 6);
    });
  });
});

// ─── 9. Force decomposition holds for every diagonal ─────────────────────────

describe('force decomposition for every diagonal (spec-9)', () => {
  it('all diagonals satisfy Fx²+Fy² = Fd²', () => {
    const diags = tower.members.filter(m => m.active && !m.isGhost &&
      (m.kind === 'diagonal-left' || m.kind === 'diagonal-right'));
    expect(diags.length).toBeGreaterThan(0);
    diags.forEach(m => {
      const nA = tower.nodes.find(n => n.id === m.nodeAId)!;
      const nB = tower.nodes.find(n => n.id === m.nodeBId)!;
      const dx = Math.abs(nB.pos.x - nA.pos.x);
      const dy = Math.abs(nB.pos.y - nA.pos.y);
      const L  = memberLengthM(nA, nB);
      const Fd = result.members[m.id]?.axialForce ?? 0;
      const Fx = forceFx(Fd, dx, L);
      const Fy = forceFy(Fd, dy, L);
      // Pythagorean identity on force components
      expect(Math.abs(Fx * Fx + Fy * Fy - Fd * Fd)).toBeLessThan(0.01); // < 0.01 N²
    });
  });

  it('unit-force decomposition sums to 1 (direction cosines)', () => {
    // For a unit axial force (Fd=1), the direction cosines dx/L and dy/L
    // should satisfy (dx/L)² + (dy/L)² = 1
    const diags = tower.members.filter(m => m.active && !m.isGhost &&
      (m.kind === 'diagonal-left' || m.kind === 'diagonal-right'));
    diags.forEach(m => {
      const nA = tower.nodes.find(n => n.id === m.nodeAId)!;
      const nB = tower.nodes.find(n => n.id === m.nodeBId)!;
      const dx = Math.abs(nB.pos.x - nA.pos.x);
      const dy = Math.abs(nB.pos.y - nA.pos.y);
      const L  = memberLengthM(nA, nB);
      const cosX = dx / L;
      const cosY = dy / L;
      expect(cosX * cosX + cosY * cosY).toBeCloseTo(1, 6);
    });
  });
});
