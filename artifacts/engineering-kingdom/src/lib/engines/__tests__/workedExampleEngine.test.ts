import { describe, it, expect } from 'vitest';
import { generateWorkedExample, WorkedExampleError } from '../workedExampleEngine';
import type { TowerState, SolverResult } from '../towerModel';

// ─── Minimal fixture builders ─────────────────────────────────────────────────

function makeNode(id: string, x: number, y: number) {
  return { id, pos: { x, y }, fx: 0, fy: 0, isGhost: false };
}

function makeMember(
  id: string,
  nodeAId: string,
  nodeBId: string,
  kind = 'column',
): import('../towerModel').TowerMember {
  return {
    id,
    nodeAId,
    nodeBId,
    kind: kind as import('../towerModel').TowerMember['kind'],
    active: true,
    isGhost: false,
    materialId: 'candy-cane',
    area: 0.001,
    tensileCapacity: 10000,
    compressiveCapacity: 8000,
  };
}

function makeResult(
  memberId: string,
  axialForce = 5000,
  utilization = 0.5,
): SolverResult {
  return {
    isMechanism: false,
    members: {
      [memberId]: {
        memberId,
        axialForce,
        isCompression: axialForce < 0,
        stress: axialForce / 0.001,
        utilization,
        safetyFactor: 1 / (utilization || 1),
        hasBuckled: false,
        bucklingCapacity: 50000,
      },
    },
  };
}

function makeMinimalState(memberIds: string[]): TowerState {
  const nodes = [
    makeNode('n0', 0, 0),
    makeNode('n1', 0, 1),
    makeNode('n2', 1, 0),
    makeNode('n3', 1, 1),
  ];
  const members = memberIds.map((id, i) =>
    makeMember(id, `n${i % 4}`, `n${(i + 1) % 4}`),
  );
  return {
    version: 1,
    nodes,
    members,
    supports: [],
    loads: [],
    materials: [],
    simulation: { isPlaying: false, hasFailed: false, lastResult: null },
  } as unknown as TowerState;
}

// ─── Tests ────────────────────────────────────────────────────────────────────

describe('generateWorkedExample — happy path', () => {
  it('returns a WorkedExample for a valid two-member tower', () => {
    const state = makeMinimalState(['m1', 'm2']);
    const result = makeResult('m1');
    const ex = generateWorkedExample(state, result, 2000);
    expect(ex.steps.length).toBeGreaterThanOrEqual(6);
    expect(ex.memberId).toBe('m1');
    expect(['safe', 'warning', 'failed']).toContain(ex.safeOrNot);
  });

  it('picks the member with highest utilization', () => {
    const state = makeMinimalState(['m1', 'm2', 'm3']);
    const result: SolverResult = {
      isMechanism: false,
      members: {
        m1: { memberId: 'm1', axialForce: 1000, isCompression: false, stress: 1e6, utilization: 0.2, safetyFactor: 5, hasBuckled: false, bucklingCapacity: 50000 },
        m2: { memberId: 'm2', axialForce: 4000, isCompression: false, stress: 4e6, utilization: 0.8, safetyFactor: 1.25, hasBuckled: false, bucklingCapacity: 50000 },
        m3: { memberId: 'm3', axialForce: 2000, isCompression: false, stress: 2e6, utilization: 0.4, safetyFactor: 2.5, hasBuckled: false, bucklingCapacity: 50000 },
      },
    };
    const ex = generateWorkedExample(state, result, 2000);
    expect(ex.memberId).toBe('m2');
  });
});

describe('generateWorkedExample — edge cases throw WorkedExampleError', () => {
  it('throws with code "no_members" when tower has no active members', () => {
    const state: TowerState = {
      version: 1,
      nodes: [],
      members: [],
      supports: [],
      loads: [],
      materials: [],
      simulation: { isPlaying: false, hasFailed: false, lastResult: null },
    } as unknown as TowerState;
    const result: SolverResult = { isMechanism: false, members: {} };

    expect(() => generateWorkedExample(state, result)).toThrow(WorkedExampleError);
    try { generateWorkedExample(state, result); } catch (e) {
      expect(e instanceof WorkedExampleError).toBe(true);
      if (e instanceof WorkedExampleError) expect(e.code).toBe('no_members');
    }
  });

  it('throws with code "single_member" when tower has exactly one member', () => {
    const state = makeMinimalState(['m1']);
    const result = makeResult('m1');
    expect(() => generateWorkedExample(state, result)).toThrow(WorkedExampleError);
    try { generateWorkedExample(state, result); } catch (e) {
      if (e instanceof WorkedExampleError) expect(e.code).toBe('single_member');
    }
  });

  it('throws with code "all_zero_force" when every member has zero axial force', () => {
    const state = makeMinimalState(['m1', 'm2']);
    const result: SolverResult = {
      isMechanism: false,
      members: {
        m1: { memberId: 'm1', axialForce: 0, isCompression: false, stress: 0, utilization: 0, safetyFactor: Infinity, hasBuckled: false, bucklingCapacity: 0 },
        m2: { memberId: 'm2', axialForce: 0, isCompression: false, stress: 0, utilization: 0, safetyFactor: Infinity, hasBuckled: false, bucklingCapacity: 0 },
      },
    };
    expect(() => generateWorkedExample(state, result)).toThrow(WorkedExampleError);
    try { generateWorkedExample(state, result); } catch (e) {
      if (e instanceof WorkedExampleError) expect(e.code).toBe('all_zero_force');
    }
  });

  it('error hint is a non-empty, child-friendly string', () => {
    const state = makeMinimalState(['m1']);
    const result = makeResult('m1');
    try { generateWorkedExample(state, result); } catch (e) {
      if (e instanceof WorkedExampleError) {
        expect(typeof e.hint).toBe('string');
        expect(e.hint.length).toBeGreaterThan(10);
      }
    }
  });
});
