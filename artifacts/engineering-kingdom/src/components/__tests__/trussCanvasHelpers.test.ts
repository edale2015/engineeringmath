// @vitest-environment node
import { describe, it, expect } from 'vitest';
import {
  modelToSVG, svgToModel, snapToGrid, posEq,
  memberLengthM, braceAngleDeg, isBraceValid,
  memberCostCalc, totalCost,
  detectUnstableStories,
  amplifiedModelPos,
  GRID_PX, CANVAS_W, CANVAS_H, GROUND_SVG_Y, ORIGIN_SVG_X,
} from '@/lib/engines/trussHelpers';
import type { TowerNode, TowerState, TowerMember } from '@/lib/engines/towerModel';
import { createDefaultTowerState } from '@/lib/engines/towerModel';

// ── Helpers ──────────────────────────────────────────────────────────────────

function makeNode(id: string, x: number, y: number): TowerNode {
  return { id, pos: { x, y }, fx: 0, fy: 0 };
}

function makeState(nodes: TowerNode[], members: TowerMember[]): TowerState {
  return { ...createDefaultTowerState(), nodes, members };
}

// ─── Coordinate transforms ───────────────────────────────────────────────────

describe('modelToSVG', () => {
  it('origin maps to (ORIGIN_SVG_X, GROUND_SVG_Y)', () => {
    const { x, y } = modelToSVG({ x: 0, y: 0 });
    expect(x).toBe(ORIGIN_SVG_X);
    expect(y).toBe(GROUND_SVG_Y);
  });

  it('model (1, 0) shifts right by GRID_PX', () => {
    const { x } = modelToSVG({ x: 1, y: 0 });
    expect(x).toBe(ORIGIN_SVG_X + GRID_PX);
  });

  it('model (0, 1) shifts upward (lower SVG y)', () => {
    const { y } = modelToSVG({ x: 0, y: 1 });
    expect(y).toBe(GROUND_SVG_Y - GRID_PX);
  });

  it('round-trips with svgToModel', () => {
    const model = { x: 2, y: 3 };
    const { x: sx, y: sy } = modelToSVG(model);
    const back = svgToModel(sx, sy);
    expect(back.x).toBeCloseTo(model.x);
    expect(back.y).toBeCloseTo(model.y);
  });
});

describe('snapToGrid', () => {
  it('rounds to nearest integer', () => {
    expect(snapToGrid({ x: 1.4, y: 0.6 })).toEqual({ x: 1, y: 1 });
  });

  it('clamps to grid extents', () => {
    const s = snapToGrid({ x: 100, y: -5 });
    expect(s.x).toBe(3);
    expect(s.y).toBe(0);
  });
});

// ─── Brace geometry ──────────────────────────────────────────────────────────

describe('braceAngleDeg — Pythagorean 3-4-5 check', () => {
  it('3-4-5 triangle gives atan2(4,3) ≈ 53.13°', () => {
    const nA = makeNode('a', 0, 0);
    const nB = makeNode('b', 3, 4);
    expect(braceAngleDeg(nA, nB)).toBeCloseTo(53.13, 1);
  });

  it('unit diagonal (1,1) gives 45°', () => {
    const nA = makeNode('a', 0, 0);
    const nB = makeNode('b', 1, 1);
    expect(braceAngleDeg(nA, nB)).toBeCloseTo(45, 0);
  });

  it('is symmetric — angle same regardless of A/B order', () => {
    const nA = makeNode('a', 0, 0);
    const nB = makeNode('b', 1, 2);
    expect(braceAngleDeg(nA, nB)).toBeCloseTo(braceAngleDeg(nB, nA), 5);
  });
});

describe('isBraceValid', () => {
  it('45° is valid', () => expect(isBraceValid(45)).toBe(true));
  it('80° is valid', () => expect(isBraceValid(80)).toBe(true));
  it('44° is invalid', () => expect(isBraceValid(44)).toBe(false));
  it('81° is invalid', () => expect(isBraceValid(81)).toBe(false));
  it('0° (horizontal) is invalid', () => expect(isBraceValid(0)).toBe(false));
  it('90° (vertical) is invalid', () => expect(isBraceValid(90)).toBe(false));
});

// ─── Force component identity ────────────────────────────────────────────────

describe('force component identities Fx = Fd·dx/L and Fy = Fd·dy/L', () => {
  it('unit diagonal: Fx = Fy = Fd / sqrt(2)', () => {
    const nA = makeNode('a', 0, 0);
    const nB = makeNode('b', 1, 1);
    const len = memberLengthM(nA, nB);
    const Fd = 1000;
    const dx = nB.pos.x - nA.pos.x;
    const dy = nB.pos.y - nA.pos.y;
    const Fx = Fd * dx / len;
    const Fy = Fd * dy / len;
    expect(Fx).toBeCloseTo(Fd / Math.sqrt(2), 5);
    expect(Fy).toBeCloseTo(Fd / Math.sqrt(2), 5);
  });

  it('3-4-5 brace: Fx = 0.6·Fd, Fy = 0.8·Fd', () => {
    const nA = makeNode('a', 0, 0);
    const nB = makeNode('b', 3, 4);
    const len = memberLengthM(nA, nB);
    const Fd = 1000;
    const dx = nB.pos.x - nA.pos.x;
    const dy = nB.pos.y - nA.pos.y;
    expect(Fd * dx / len).toBeCloseTo(600, 1);
    expect(Fd * dy / len).toBeCloseTo(800, 1);
  });
});

// ─── Member length ───────────────────────────────────────────────────────────

describe('memberLengthM', () => {
  it('unit column has length 1', () => {
    const nA = makeNode('a', 0, 0);
    const nB = makeNode('b', 0, 1);
    expect(memberLengthM(nA, nB)).toBeCloseTo(1);
  });

  it('3-4-5 triangle has hypotenuse 5', () => {
    const nA = makeNode('a', 0, 0);
    const nB = makeNode('b', 3, 4);
    expect(memberLengthM(nA, nB)).toBeCloseTo(5);
  });
});

// ─── Cost model ──────────────────────────────────────────────────────────────

describe('memberCostCalc — increasing brace length increases cost', () => {
  function cheapMember(id: string): TowerMember {
    return {
      id, nodeAId: 'a', nodeBId: 'b',
      kind: 'diagonal-left', area: 0.04, modulus: 1e9,
      tensileCapacity: 1e6, compressiveCapacity: 1e6,
      layers: 1, materialId: 'candy-cane', costPerMetre: 10,
      active: true, isGhost: false,
    };
  }

  it('longer brace costs more', () => {
    const m = cheapMember('m1');
    const nA = makeNode('a', 0, 0);
    const nB1 = makeNode('b1', 1, 1);
    const nB2 = makeNode('b2', 1, 2);
    expect(memberCostCalc(m, nA, nB2)).toBeGreaterThan(memberCostCalc(m, nA, nB1));
  });

  it('more layers increases cost proportionally', () => {
    const m1 = { ...cheapMember('m1'), layers: 1, costPerMetre: 10 };
    // costPerMetre is per-layer rate; 2 layers at same rate → 2× cost
    const m2 = { ...cheapMember('m2'), layers: 2, costPerMetre: 10 };
    const nA = makeNode('a', 0, 0);
    const nB = makeNode('b', 1, 1);
    expect(memberCostCalc(m2, nA, nB)).toBeCloseTo(memberCostCalc(m1, nA, nB) * 2, 5);
  });
});

describe('totalCost sums only active non-ghost members', () => {
  function mkMember(id: string, active: boolean, isGhost: boolean): TowerMember {
    return {
      id, nodeAId: `${id}-a`, nodeBId: `${id}-b`,
      kind: 'column', area: 0.04, modulus: 1e9,
      tensileCapacity: 1e6, compressiveCapacity: 1e6,
      layers: 1, materialId: 'candy-cane', costPerMetre: 10,
      active, isGhost,
    };
  }

  it('ghost members are excluded from total cost', () => {
    const nA1 = makeNode('a1', 0, 0);
    const nB1 = makeNode('b1', 0, 1);
    const nA2 = makeNode('a2', 1, 0);
    const nB2 = makeNode('b2', 1, 1);
    const members: TowerMember[] = [
      { ...mkMember('m1', true, false),  nodeAId: 'a1', nodeBId: 'b1' },
      { ...mkMember('m2', false, true),  nodeAId: 'a2', nodeBId: 'b2' },
    ];
    const state = makeState([nA1, nB1, nA2, nB2], members);
    const c = totalCost(state);
    expect(c).toBeCloseTo(10 * memberLengthM(nA1, nB1), 5); // only m1 counted
  });
});

// ─── Instability detection ───────────────────────────────────────────────────

describe('detectUnstableStories', () => {
  function mkCol(id: string, x: number, y: number): [TowerNode, TowerNode, TowerMember] {
    const nA: TowerNode = { id: `${id}-a`, pos: { x, y }, fx: 0, fy: 0 };
    const nB: TowerNode = { id: `${id}-b`, pos: { x, y: y + 1 }, fx: 0, fy: 0 };
    const m: TowerMember = {
      id, nodeAId: nA.id, nodeBId: nB.id, kind: 'column', area: 0.04,
      modulus: 1e9, tensileCapacity: 1e6, compressiveCapacity: 1e6,
      layers: 1, materialId: 'candy-cane', costPerMetre: 10, active: true, isGhost: false,
    };
    return [nA, nB, m];
  }

  function mkDiag(id: string, x1: number, y1: number, x2: number, y2: number): [TowerNode, TowerNode, TowerMember] {
    const nA: TowerNode = { id: `${id}-a`, pos: { x: x1, y: y1 }, fx: 0, fy: 0 };
    const nB: TowerNode = { id: `${id}-b`, pos: { x: x2, y: y2 }, fx: 0, fy: 0 };
    const m: TowerMember = {
      id, nodeAId: nA.id, nodeBId: nB.id, kind: 'diagonal-left', area: 0.04,
      modulus: 1e9, tensileCapacity: 1e6, compressiveCapacity: 1e6,
      layers: 1, materialId: 'candy-cane', costPerMetre: 10, active: true, isGhost: false,
    };
    return [nA, nB, m];
  }

  it('two columns with no diagonal → story 0 is unstable', () => {
    const [nA1, nB1, m1] = mkCol('c1', -1, 0);
    const [nA2, nB2, m2] = mkCol('c2', 1, 0);
    const state = makeState([nA1, nB1, nA2, nB2], [m1, m2]);
    expect(detectUnstableStories(state).has(0)).toBe(true);
  });

  it('two columns + diagonal → story 0 is stable', () => {
    const [nA1, nB1, m1] = mkCol('c1', -1, 0);
    const [nA2, nB2, m2] = mkCol('c2', 1, 0);
    const [dA, dB, dm] = mkDiag('d1', -1, 0, 1, 1);
    // Reuse nA1, nB2 nodes
    const state = makeState(
      [nA1, nB1, nA2, nB2, dA, dB],
      [m1, m2, { ...dm, nodeAId: nA1.id, nodeBId: nB2.id }],
    );
    expect(detectUnstableStories(state).has(0)).toBe(false);
  });

  it('no columns → no unstable stories reported', () => {
    const state = createDefaultTowerState();
    expect(detectUnstableStories(state).size).toBe(0);
  });
});

// ─── amplifiedModelPos ────────────────────────────────────────────────────────

describe('amplifiedModelPos', () => {
  it('returns undeformed pos when disp is undefined', () => {
    const pos = { x: 1, y: 2 };
    expect(amplifiedModelPos(pos, undefined, 300)).toEqual({ x: 1, y: 2 });
  });

  it('returns undeformed pos when ampFactor is 0', () => {
    const pos = { x: 1, y: 2 };
    const disp = { x: 0.01, y: 0.005 };
    expect(amplifiedModelPos(pos, disp, 0)).toEqual({ x: 1, y: 2 });
  });

  it('applies amplification correctly in both axes', () => {
    const pos = { x: 0, y: 1 };
    const disp = { x: 0.001, y: 0.002 };
    const result = amplifiedModelPos(pos, disp, 300);
    expect(result.x).toBeCloseTo(0 + 0.001 * 300, 8);
    expect(result.y).toBeCloseTo(1 + 0.002 * 300, 8);
  });

  it('does not mutate the original modelPos object', () => {
    const pos = { x: 0, y: 0 };
    amplifiedModelPos(pos, { x: 0.01, y: 0.02 }, 100);
    expect(pos).toEqual({ x: 0, y: 0 });
  });

  it('negative displacements move the pos in the correct direction', () => {
    const pos = { x: 2, y: 3 };
    const disp = { x: -0.005, y: -0.003 };
    const result = amplifiedModelPos(pos, disp, 200);
    expect(result.x).toBeCloseTo(2 - 0.005 * 200, 8);
    expect(result.y).toBeCloseTo(3 - 0.003 * 200, 8);
  });
});
