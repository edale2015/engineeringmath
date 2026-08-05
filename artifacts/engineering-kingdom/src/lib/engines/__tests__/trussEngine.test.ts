// @vitest-environment node
/**
 * trussEngine.test.ts — 8 required solver tests.
 *
 * Test structure helpers build minimal TowerState objects so the solver
 * can run without any React or DOM environment.
 */
import { describe, it, expect } from 'vitest';
import { solve, applyWindLoad } from '../trussEngine';
import { braceAngleDeg, memberLengthM } from '../trussHelpers';
import type {
  TowerState, TowerNode, TowerMember, TowerSupport,
} from '../towerModel';
import { createDefaultTowerState, DEFAULT_MATERIALS } from '../towerModel';

// ─── Test helpers ─────────────────────────────────────────────────────────────

const CANDY = DEFAULT_MATERIALS[0]; // candy-cane: E=1GPa

function node(id: string, x: number, y: number, fx = 0, fy = 0): TowerNode {
  return { id, pos: { x, y }, fx, fy };
}

function member(id: string, aId: string, bId: string, area = 0.04, mat = CANDY): TowerMember {
  return {
    id, nodeAId: aId, nodeBId: bId,
    kind: 'column', area,
    modulus: mat.modulus,
    tensileCapacity: mat.tensileStrength * area,
    compressiveCapacity: mat.compressiveStrength * area,
    layers: 1, materialId: mat.id,
    costPerMetre: mat.costPerMetrePerLayer,
    active: true, isGhost: false,
  };
}

function pin(id: string, nodeId: string): TowerSupport {
  return { id, nodeId, type: 'pin' };
}
function rollerY(id: string, nodeId: string): TowerSupport {
  return { id, nodeId, type: 'roller-y' };
}
function rollerX(id: string, nodeId: string): TowerSupport {
  return { id, nodeId, type: 'roller-x' };
}

function state(
  nodes: TowerNode[],
  members: TowerMember[],
  supports: TowerSupport[],
): TowerState {
  return { ...createDefaultTowerState(), nodes, members, supports };
}

// ─── Test 1: 3-4-5 right-angle brace geometry ────────────────────────────────
//
// Verified using Pythagorean theorem: a 3-4-5 triangle has hypotenuse 5 and
// the angle at the 3-4 corner is atan2(4,3) ≈ 53.13°.
//
// (This also validates the geometry helpers used by the solver for member
//  direction cosines.)

describe('Test 1 — 3-4-5 brace geometry', () => {
  const nA = node('a', 0, 0);
  const nB = node('b', 3, 4);

  it('member length = 5', () => {
    expect(memberLengthM(nA, nB)).toBeCloseTo(5, 5);
  });

  it('angle ≈ 53.13° (atan2 of 4/3)', () => {
    expect(braceAngleDeg(nA, nB)).toBeCloseTo(53.13, 1);
  });

  it('force components: Fx = 0.6·Fd, Fy = 0.8·Fd', () => {
    const L = memberLengthM(nA, nB);
    const Fd = 1000;
    const dx = nB.pos.x - nA.pos.x;
    const dy = nB.pos.y - nA.pos.y;
    expect(Fd * dx / L).toBeCloseTo(600, 1);
    expect(Fd * dy / L).toBeCloseTo(800, 1);
  });
});

// ─── Test 2: Symmetric triangle equilibrium ───────────────────────────────────
//
// Symmetric Warren truss: A=(0,0), B=(2,0), C=(1,1).
// Pin at A, roller-y at B. Vertical load 2 kN downward at C.
//
// By symmetry: R_A_y = R_B_y = 1 kN (upward).
// Sum of vertical reactions = applied load (equilibrium).

describe('Test 2 — symmetric triangle equilibrium', () => {
  // Nodes
  const nA = node('A', 0, 0);
  const nB = node('B', 2, 0);
  const nC = node('C', 1, 1, 0, -2000); // 2 kN downward

  // Members: AB (bottom), AC (left), BC (right)
  const mAB = member('AB', 'A', 'B');
  const mAC = member('AC', 'A', 'C');
  const mBC = member('BC', 'B', 'C');

  // Supports: pin at A, roller-y at B (B can slide left-right freely)
  const sA = pin('sA', 'A');
  const sB = rollerY('sB', 'B'); // constrains B_y

  const st = state([nA, nB, nC], [mAB, mAC, mBC], [sA, sB]);

  it('structure solves as stable (not a mechanism)', () => {
    const r = solve(st);
    expect(r.isStable).toBe(true);
    expect(r.isMechanism).toBe(false);
  });

  it('vertical reactions sum to applied load (global equilibrium ΣF_y=0)', () => {
    const r = solve(st);
    const R_Ay = r.reactions['sA']?.y ?? 0;
    const R_By = r.reactions['sB']?.y ?? 0;
    // Sum of reactions + external load = 0
    expect(R_Ay + R_By + (-2000)).toBeCloseTo(0, 1);
  });

  it('by symmetry each vertical reaction ≈ 1000 N', () => {
    const r = solve(st);
    const R_Ay = r.reactions['sA']?.y ?? 0;
    const R_By = r.reactions['sB']?.y ?? 0;
    expect(R_Ay).toBeCloseTo(1000, -1);
    expect(R_By).toBeCloseTo(1000, -1);
  });

  it('member forces: AC and BC are equal (by symmetry)', () => {
    const r = solve(st);
    const fAC = r.members['AC']?.axialForce ?? 0;
    const fBC = r.members['BC']?.axialForce ?? 0;
    expect(Math.abs(fAC)).toBeCloseTo(Math.abs(fBC), 1);
  });
});

// ─── Test 3: Unbraced rectangle → mechanism ───────────────────────────────────
//
// 4 nodes forming a rectangle with only 4 perimeter members (no diagonal).
// Under lateral load, the frame can sway — K is singular → isMechanism = true.

describe('Test 3 — unbraced rectangle detected as mechanism', () => {
  const nA = node('A', 0, 0);
  const nB = node('B', 1, 0);
  const nC = node('C', 0, 1, 500, 0); // lateral load at C
  const nD = node('D', 1, 1);

  const mAB = member('AB', 'A', 'B'); // bottom
  const mAC = member('AC', 'A', 'C'); // left column
  const mBD = member('BD', 'B', 'D'); // right column
  const mCD = member('CD', 'C', 'D'); // top beam

  const sA = pin('sA', 'A');
  const sB = rollerY('sB', 'B'); // constrains B_y

  const st = state([nA, nB, nC, nD], [mAB, mAC, mBD, mCD], [sA, sB]);

  it('isMechanism = true for unbraced rectangle', () => {
    const r = solve(st);
    expect(r.isMechanism).toBe(true);
  });

  it('safetyFactor = 0 for mechanism', () => {
    const r = solve(st);
    expect(r.safetyFactor).toBe(0);
  });

  it('mechanismReason is a non-empty string', () => {
    const r = solve(st);
    expect(r.mechanismReason.length).toBeGreaterThan(5);
  });
});

// ─── Test 4: Braced rectangle → stable ───────────────────────────────────────
//
// Same rectangle but with a diagonal brace from A=(0,0) to D=(1,1).
// Diagonal stabilises the frame under lateral load.

describe('Test 4 — braced rectangle solves correctly', () => {
  const nA = node('A', 0, 0);
  const nB = node('B', 1, 0);
  const nC = node('C', 0, 1, 500, 0); // 500 N lateral load
  const nD = node('D', 1, 1);

  const mAB = member('AB', 'A', 'B');
  const mAC = member('AC', 'A', 'C');
  const mBD = member('BD', 'B', 'D');
  const mCD = member('CD', 'C', 'D');
  // Diagonal brace (makes frame stable)
  const mAD = { ...member('AD', 'A', 'D'), kind: 'diagonal-left' as const };

  const sA = pin('sA', 'A');
  const sB = rollerY('sB', 'B');

  const st = state([nA, nB, nC, nD], [mAB, mAC, mBD, mCD, mAD], [sA, sB]);

  it('braced frame is stable', () => {
    const r = solve(st);
    expect(r.isStable).toBe(true);
    expect(r.isMechanism).toBe(false);
  });

  it('safetyFactor > 0', () => {
    const r = solve(st);
    expect(r.safetyFactor).toBeGreaterThan(0);
  });

  it('diagonal brace carries load (non-zero axial force)', () => {
    const r = solve(st);
    expect(Math.abs(r.members['AD']?.axialForce ?? 0)).toBeGreaterThan(0);
  });

  it('vertical equilibrium: sum of reactions ≈ applied vertical load (0 here)', () => {
    const r = solve(st);
    const totalVertical = Object.values(r.reactions).reduce((s, rx) => s + rx.y, 0);
    // No vertical load applied → total vertical reaction ≈ 0
    expect(totalVertical).toBeCloseTo(0, 0);
  });
});

// ─── Test 5: Force components Fx = Fd·dx/L, Fy = Fd·dy/L ────────────────────
//
// Validates the direction-cosine decomposition used in stiffness assembly.
// For a unit diagonal brace (45°): Fx = Fy = Fd/√2.

describe('Test 5 — force components Fx = Fd·dx/L, Fy = Fd·dy/L', () => {
  it('unit diagonal (1,1): Fx = Fy = Fd/√2', () => {
    const nA = node('a', 0, 0); const nB = node('b', 1, 1);
    const L = memberLengthM(nA, nB);
    const Fd = 1000;
    const dx = nB.pos.x - nA.pos.x, dy = nB.pos.y - nA.pos.y;
    expect(Fd * dx / L).toBeCloseTo(Fd / Math.SQRT2, 5);
    expect(Fd * dy / L).toBeCloseTo(Fd / Math.SQRT2, 5);
  });

  it('horizontal member (1,0): Fx = Fd, Fy = 0', () => {
    const nA = node('a', 0, 0); const nB = node('b', 1, 0);
    const L = memberLengthM(nA, nB);
    const Fd = 1000;
    const dx = nB.pos.x - nA.pos.x, dy = nB.pos.y - nA.pos.y;
    expect(Fd * dx / L).toBeCloseTo(Fd, 5);
    expect(Fd * dy / L).toBeCloseTo(0, 5);
  });

  it('vertical member (0,1): Fx = 0, Fy = Fd', () => {
    const nA = node('a', 0, 0); const nB = node('b', 0, 1);
    const L = memberLengthM(nA, nB);
    const Fd = 1000;
    const dx = nB.pos.x - nA.pos.x, dy = nB.pos.y - nA.pos.y;
    expect(Fd * dx / L).toBeCloseTo(0, 5);
    expect(Fd * dy / L).toBeCloseTo(Fd, 5);
  });
});

// ─── Test 6: Increasing member area lowers stress ────────────────────────────
//
// Two otherwise identical braced frames, one with double cross-sectional area.
// The thicker member must have lower stress under the same load.

describe('Test 6 — increasing member area lowers stress', () => {
  function bracedFrame(area: number): TowerState {
    // Simple propped column: A=(0,0) [pin], B=(0,1) [roller-x], 500 N horizontal at B
    const nA = node('A', 0, 0);
    const nB = node('B', 0, 1, 500, 0); // 500 N horizontal
    const nC = node('C', 1, 0);
    // Triangle: AB (vertical column), AC (horizontal base), BC (diagonal)
    const mAB = member('AB', 'A', 'B', area);
    const mAC = member('AC', 'A', 'C', area);
    const mBC = member('BC', 'B', 'C', area);
    const sA = pin('sA', 'A');
    const sC = rollerY('sC', 'C');
    return state([nA, nB, nC], [mAB, mAC, mBC], [sA, sC]);
  }

  it('doubling area halves stress in each member', () => {
    const r1 = solve(bracedFrame(0.04));
    const r2 = solve(bracedFrame(0.08));

    // For linear elastic, stress = force/area, and force scales with E×A (but geometry is same)
    // Actually, in statically determinate structures, axial forces are independent of area.
    // stress = force/area, so doubling area halves stress.
    for (const id of ['AB', 'AC', 'BC']) {
      const s1 = Math.abs(r1.members[id]?.stress ?? 0);
      const s2 = Math.abs(r2.members[id]?.stress ?? 0);
      if (s1 > 0) {
        // s2 ≈ s1/2 (stress halved by doubling area)
        expect(s2).toBeCloseTo(s1 / 2, 3);
      }
    }
  });

  it('larger area → lower utilization', () => {
    const r1 = solve(bracedFrame(0.04));
    const r2 = solve(bracedFrame(0.08));

    const util1 = Math.max(...Object.values(r1.members).map(m => m.utilization));
    const util2 = Math.max(...Object.values(r2.members).map(m => m.utilization));
    expect(util2).toBeLessThan(util1);
  });
});

// ─── Test 7: Increasing brace length increases cost ──────────────────────────
//
// Two otherwise identical frames; the one with a longer brace has a higher cost.

describe('Test 7 — increasing brace length increases cost', () => {
  function frameWithBrace(braceLen: number): TowerState {
    // Column AB of height braceLen, propped by a base
    const nA = node('A', 0, 0);
    const nB = node('B', braceLen, braceLen, 500, 0);
    const nC = node('C', braceLen, 0);
    const mAB = member('AB', 'A', 'B');
    const mAC = member('AC', 'A', 'C');
    const mBC = member('BC', 'B', 'C');
    const sA = pin('sA', 'A');
    const sC = rollerY('sC', 'C');
    return state([nA, nB, nC], [mAB, mAC, mBC], [sA, sC]);
  }

  it('longer brace triangle costs more', () => {
    const r1 = solve(frameWithBrace(1));
    const r2 = solve(frameWithBrace(2));
    expect(r2.totalCost).toBeGreaterThan(r1.totalCost);
  });
});

// ─── Test 8: Excessive compression triggers Euler buckling ───────────────────
//
// A long vertical column (4 m) with pin at base and roller-x at top.
// Cross-section: area = 0.04 m² (20 cm × 20 cm square).
// E = 1 GPa (candy-cane).
//
// Pcr = π²EI/L² = π² × 1e9 × (0.2^4/12) / 16 ≈ 82,246 N.
// Apply 90,000 N > Pcr → hasBuckled must be true for that member.

describe('Test 8 — excessive compression triggers Euler buckling', () => {
  // Long column: A (bottom, pinned), B (top, roller-x allows horizontal but not vertical)
  const L_col = 4;
  const nA = node('A', 0, 0);
  const nB = node('B', 0, L_col, 0, -90_000); // 90 kN downward (compressive)

  const mAB = member('col', 'A', 'B');

  // Support: pin at A (constrains x and y), roller-x at B (constrains x only, B can compress in y)
  const sA = pin('sA', 'A');
  const sB = rollerX('sB', 'B');

  const st = state([nA, nB], [mAB], [sA, sB]);

  it('solves without mechanism flag (structure is stable)', () => {
    const r = solve(st);
    expect(r.isStable).toBe(true);
  });

  it('column is in compression', () => {
    const r = solve(st);
    expect(r.members['col']?.isCompression).toBe(true);
  });

  it('axial force ≈ 90,000 N compression', () => {
    const r = solve(st);
    expect(Math.abs(r.members['col']?.axialForce ?? 0)).toBeCloseTo(90_000, -1);
  });

  it('hasBuckled = true (90 kN > Pcr ≈ 82 kN)', () => {
    const r = solve(st);
    const col = r.members['col'];
    expect(col).toBeDefined();
    // Pcr ≈ π²×1e9×(0.2^4/12)/16 ≈ 82,246 N < 90,000 N
    expect(col!.bucklingCapacity).toBeLessThan(90_000);
    expect(col!.hasBuckled).toBe(true);
  });

  it('safetyFactor < 1 (member has failed)', () => {
    const r = solve(st);
    // The governing SF should be < 1 because demand > capacity
    expect(r.members['col']!.safetyFactor).toBeLessThan(1);
  });
});

// ─── Bonus: applyWindLoad ─────────────────────────────────────────────────────

describe('applyWindLoad helper', () => {
  it('does nothing when nodes already have loads', () => {
    const nA = node('A', 0, 0, 100, 0); // already has fx=100
    const nB = node('B', 0, 1);
    const st = state([nA, nB], [], [pin('s', 'A')]);
    const after = applyWindLoad(st, 2000);
    expect(after.nodes[0].fx).toBe(100); // unchanged
  });

  it('distributes wind proportionally with height', () => {
    const nA = node('A', 0, 0);          // y=0 → no wind (ground)
    const nB = node('B', 0, 2);          // y=2
    const nC = node('C', 0, 4);          // y=4 → gets more wind
    const st = state([nA, nB, nC], [], [pin('s', 'A')]);
    const after = applyWindLoad(st, 6000);
    // B and C each get wind; B at y=2, C at y=4 → C gets 2× B
    const fxB = after.nodes[1].fx;
    const fxC = after.nodes[2].fx;
    expect(fxC).toBeGreaterThan(fxB); // higher node gets more
    expect(fxB + fxC).toBeCloseTo(6000, 0);
  });
});

// ─── Test 9: Increasing member layers increases cost ─────────────────────────
//
// Two identical single-column structures: one with 1 layer, one with 2 layers.
// The 2-layer column has double the cost because costPerMetre × layers × length.

import { totalCost } from '../trussHelpers';

describe('Test 9 — increasing member layers increases cost', () => {
  function columnWithLayers(layers: number): TowerState {
    const area = 0.04 * layers;
    const mat = CANDY;
    const nA = node('A', 0, 0);
    const nB = node('B', 0, 1);
    const col: TowerMember = {
      id: 'col', nodeAId: 'A', nodeBId: 'B', kind: 'column',
      area, modulus: mat.modulus,
      tensileCapacity: mat.tensileStrength * area,
      compressiveCapacity: mat.compressiveStrength * area,
      layers, materialId: mat.id,
      costPerMetre: mat.costPerMetrePerLayer,
      active: true, isGhost: false,
    };
    return state([nA, nB], [col], [pin('sA', 'A'), rollerX('sB', 'B')]);
  }

  it('double layers doubles cost', () => {
    const c1 = totalCost(columnWithLayers(1));
    const c2 = totalCost(columnWithLayers(2));
    expect(c2).toBeCloseTo(c1 * 2, 3);
  });

  it('four layers costs four times as much as one layer', () => {
    const c1 = totalCost(columnWithLayers(1));
    const c4 = totalCost(columnWithLayers(4));
    expect(c4).toBeCloseTo(c1 * 4, 3);
  });
});

// ─── Test 12: Excess tension triggers tension failure ─────────────────────────
//
// Single horizontal bar: pin at A, roller-y at B, large rightward force at B.
// tensileCapacity = tensileStrength × area = 20 MPa × 0.04 m² = 800 kN.
// Apply 1 MN (> 800 kN) → utilization > 1, safetyFactor < 1.

describe('Test 12 — excess tension triggers tension failure', () => {
  function tensionBar(forceN: number): TowerState {
    const nA = node('A', 0, 0);
    const nB = node('B', 1, 0, forceN, 0); // horizontal tensile force
    const mAB = member('bar', 'A', 'B');
    const sA = pin('sA', 'A');
    const sB = rollerY('sB', 'B'); // constrains y, free in x
    return state([nA, nB], [mAB], [sA, sB]);
  }

  it('moderate tension: member is in tension and safetyFactor > 1', () => {
    const r = solve(tensionBar(100_000)); // 100 kN, capacity = 800 kN
    expect(r.members['bar']?.isTension).toBe(true);
    expect(r.safetyFactor).toBeGreaterThan(1);
  });

  it('extreme tension exceeds capacity: utilization > 1 and safetyFactor < 1', () => {
    const r = solve(tensionBar(1_000_000)); // 1 MN > 800 kN capacity
    const bar = r.members['bar'];
    expect(bar).toBeDefined();
    expect(bar!.isTension).toBe(true);
    expect(bar!.utilization).toBeGreaterThan(1);
    expect(bar!.safetyFactor).toBeLessThan(1);
  });

  it('global safetyFactor < 1 when member fails in tension', () => {
    const r = solve(tensionBar(1_000_000));
    expect(r.safetyFactor).toBeLessThan(1);
  });
});

// ─── Test 13: Removing a critical member changes the result ──────────────────
//
// Braced rectangle: removing the diagonal converts a stable frame to a mechanism.

describe('Test 13 — removing a critical member changes the result', () => {
  const nA = node('A', 0, 0);
  const nB = node('B', 1, 0);
  const nC = node('C', 0, 1, 500, 0);
  const nD = node('D', 1, 1);
  const mAB = member('AB', 'A', 'B');
  const mAC = member('AC', 'A', 'C');
  const mBD = member('BD', 'B', 'D');
  const mCD = member('CD', 'C', 'D');
  const mAD = { ...member('AD', 'A', 'D'), kind: 'diagonal-left' as const };
  const sA = pin('sA', 'A');
  const sB = rollerY('sB', 'B');

  const braced   = state([nA, nB, nC, nD], [mAB, mAC, mBD, mCD, mAD], [sA, sB]);
  const unbraced = state([nA, nB, nC, nD], [mAB, mAC, mBD, mCD],       [sA, sB]);

  it('braced frame is stable', () => {
    expect(solve(braced).isMechanism).toBe(false);
  });

  it('removing the diagonal causes a mechanism', () => {
    expect(solve(unbraced).isMechanism).toBe(true);
  });

  it('safetyFactor drops from positive to zero when critical member removed', () => {
    const sfBraced   = solve(braced).safetyFactor;
    const sfUnbraced = solve(unbraced).safetyFactor;
    expect(sfBraced).toBeGreaterThan(0);
    expect(sfUnbraced).toBe(0);
  });
});

// ─── Test 14: Unsupported structure fails clearly ────────────────────────────
//
// Single member with no supports: K is singular → isMechanism = true.

describe('Test 14 — unsupported structure fails clearly', () => {
  const nA = node('A', 0, 0, 0, -1000);
  const nB = node('B', 0, 1);
  const st = state([nA, nB], [member('col', 'A', 'B')], []); // no supports

  it('unsupported structure returns isMechanism = true', () => {
    const r = solve(st);
    expect(r.isMechanism).toBe(true);
  });

  it('safetyFactor = 0 for unsupported structure', () => {
    expect(solve(st).safetyFactor).toBe(0);
  });

  it('mechanismReason is descriptive (non-empty)', () => {
    expect(solve(st).mechanismReason.length).toBeGreaterThan(3);
  });
});
