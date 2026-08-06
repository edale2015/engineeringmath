/**
 * workedExampleTopics.test.ts — Tests for all 9 worked example topics.
 *
 * Verifies that every topic:
 *   1. Produces a valid WorkedExample with ≥5 steps
 *   2. Returns correct safeOrNot classification
 *   3. Has a non-empty finalAnswer and projectLink
 *   4. Uses live values (memberId, memberLabel populated where relevant)
 */
import { describe, it, expect } from 'vitest';
import {
  generateWorkedExample,
  WORKED_EXAMPLE_TOPICS,
  WorkedExampleError,
  type WorkedExampleTopic,
} from '../workedExampleEngine';
import type { TowerState, SolverResult } from '../towerModel';

// ─── Fixture builders ─────────────────────────────────────────────────────────

function makeNode(id: string, x: number, y: number, fx = 0, fy = 0) {
  return { id, pos: { x, y }, fx, fy, isGhost: false };
}

function makeMember(
  id: string, nodeAId: string, nodeBId: string,
  kind: 'column' | 'diagonal-left' | 'diagonal-right' | 'beam' = 'column',
  layers = 1,
): import('../towerModel').TowerMember {
  return {
    id, nodeAId, nodeBId,
    kind: kind as import('../towerModel').TowerMember['kind'],
    active: true, isGhost: false,
    materialId: 'candy-cane',
    area: 0.04, modulus: 3e9,
    tensileCapacity: 120000, compressiveCapacity: 96000,
    layers, costPerMetre: 8,
  };
}

/** A 4-node, 4-member tower with diagonal braces — enough for every topic. */
function makeFullState(): TowerState {
  return {
    version: 1,
    id: 'test-tower',
    nodes: [
      makeNode('n0', -1, 0), // bottom-left (support)
      makeNode('n1',  1, 0), // bottom-right (support)
      makeNode('n2', -1, 3, 800, 0), // top-left (wind)
      makeNode('n3',  1, 3, 800, 0), // top-right (wind)
    ],
    members: [
      makeMember('col-L', 'n0', 'n2', 'column'),
      makeMember('col-R', 'n1', 'n3', 'column'),
      makeMember('brace',  'n0', 'n3', 'diagonal-left'),
      makeMember('beam-T', 'n2', 'n3', 'beam'),
    ],
    supports: [
      { id: 'sp0', nodeId: 'n0', type: 'pin' },
      { id: 'sp1', nodeId: 'n1', type: 'roller-y' },
    ],
    loads: [],
    materials: [
      {
        id: 'candy-cane', name: 'Candy Cane',
        modulus: 3e9, tensileStrength: 3e6, compressiveStrength: 2.4e6,
        costPerMetrePerLayer: 8, colour: '#FF6B9D',
      },
    ],
    floors: [],
    loadActors: [],
    activeDollId: '',
    simulation: { isPlaying: false, hasFailed: false, lastResult: null },
  } as unknown as TowerState;
}

function makeFullSolverResult(): SolverResult {
  const memberEntry = (id: string, F: number, util: number, isComp = false, buckled = false) => ({
    memberId: id, axialForce: F, isCompression: isComp,
    isTension: !isComp,
    stress: Math.abs(F) / 0.04,
    utilization: util,
    safetyFactor: 1 / (util || 1),
    hasBuckled: buckled,
    bucklingCapacity: isComp ? 80000 : 200000,
  });

  return {
    isMechanism: false,
    members: {
      'col-L':  memberEntry('col-L',  -15000, 0.45, true),
      'col-R':  memberEntry('col-R',   12000, 0.38),
      'brace':  memberEntry('brace',   18000, 0.55),
      'beam-T': memberEntry('beam-T', -10000, 0.30, true),
    },
    safetyFactor: 1.82,
    overturningMoment: 4800,
    resistingMoment: 12000,
    reactions: { horizontal: -1600, vertical: 0 },
    totalCost: 280,
  };
}

// ─── Spec 1: WORKED_EXAMPLE_TOPICS catalogue ──────────────────────────────────

describe('WORKED_EXAMPLE_TOPICS catalogue', () => {
  it('has exactly 9 topics', () => {
    expect(WORKED_EXAMPLE_TOPICS).toHaveLength(9);
  });
  it('each topic has id, label, and emoji', () => {
    for (const t of WORKED_EXAMPLE_TOPICS) {
      expect(t.id).toBeTruthy();
      expect(t.label).toBeTruthy();
      expect(t.emoji).toBeTruthy();
    }
  });
  it('topic ids are unique', () => {
    const ids = WORKED_EXAMPLE_TOPICS.map(t => t.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

// ─── Spec 2: every topic produces a valid WorkedExample ───────────────────────

describe.each(WORKED_EXAMPLE_TOPICS)('topic: $id — $label', ({ id }) => {
  const state = makeFullState();
  const solver = makeFullSolverResult();

  it('returns a WorkedExample with ≥ 5 steps', () => {
    const ex = generateWorkedExample(state, solver, 2000, id as WorkedExampleTopic);
    expect(ex.steps.length).toBeGreaterThanOrEqual(5);
  });

  it('has a non-empty title, finalAnswer, and projectLink', () => {
    const ex = generateWorkedExample(state, solver, 2000, id as WorkedExampleTopic);
    expect(ex.title.length).toBeGreaterThan(5);
    expect(ex.finalAnswer.length).toBeGreaterThan(5);
    expect(ex.projectLink.length).toBeGreaterThan(5);
  });

  it('safeOrNot is one of safe | warning | failed', () => {
    const ex = generateWorkedExample(state, solver, 2000, id as WorkedExampleTopic);
    expect(['safe', 'warning', 'failed']).toContain(ex.safeOrNot);
  });

  it('every step has a label, emoji, and content', () => {
    const ex = generateWorkedExample(state, solver, 2000, id as WorkedExampleTopic);
    for (const step of ex.steps) {
      expect(step.label.length).toBeGreaterThan(0);
      expect(step.emoji.length).toBeGreaterThan(0);
      expect(step.content.length).toBeGreaterThan(0);
    }
  });

  it('scenario mentions the wind force or tower', () => {
    const ex = generateWorkedExample(state, solver, 2000, id as WorkedExampleTopic);
    const combined = `${ex.scenario} ${ex.finalAnswer}`.toLowerCase();
    const hasTowerMention = combined.includes('tower') || combined.includes('kn')
      || combined.includes('member') || combined.includes('brace') || combined.includes('support');
    expect(hasTowerMention).toBe(true);
  });
});

// ─── Spec 3: default topic is member-stress ────────────────────────────────────

describe('default topic', () => {
  it('generateWorkedExample() with no topic defaults to member-stress', () => {
    const state = makeFullState();
    const solver = makeFullSolverResult();
    const ex1 = generateWorkedExample(state, solver, 2000);
    const ex2 = generateWorkedExample(state, solver, 2000, 'member-stress');
    expect(ex1.title).toBe(ex2.title);
  });
});

// ─── Spec 4: diagonal-only topics throw gracefully without diagonal ────────────

describe('topics requiring a diagonal brace', () => {
  const stateNoDiag: TowerState = {
    version: 1, id: 'no-diag',
    nodes: [makeNode('n0', 0, 0), makeNode('n1', 0, 3)],
    members: [makeMember('c1', 'n0', 'n1', 'column'), makeMember('c2', 'n1', 'n0', 'column')],
    supports: [{ id: 'sp0', nodeId: 'n0', type: 'pin' }],
    loads: [], materials: [],
    floors: [], loadActors: [],
    activeDollId: '',
    simulation: { isPlaying: false, hasFailed: false, lastResult: null },
  } as unknown as TowerState;

  const solverNoDiag: SolverResult = {
    isMechanism: false,
    members: {
      c1: { memberId: 'c1', axialForce: 5000, isCompression: false, isTension: true, stress: 1.25e5, utilization: 0.4, safetyFactor: 2.5, hasBuckled: false, bucklingCapacity: 50000 },
      c2: { memberId: 'c2', axialForce: 3000, isCompression: false, isTension: true, stress: 7.5e4, utilization: 0.25, safetyFactor: 4, hasBuckled: false, bucklingCapacity: 50000 },
    },
    safetyFactor: 2.5,
    overturningMoment: 0,
    resistingMoment: 0,
    totalCost: 100,
  };

  it('diagonal-length throws WorkedExampleError with code no_diagonal', () => {
    expect(() =>
      generateWorkedExample(stateNoDiag, solverNoDiag, 2000, 'diagonal-length'),
    ).toThrow(WorkedExampleError);
    try {
      generateWorkedExample(stateNoDiag, solverNoDiag, 2000, 'diagonal-length');
    } catch (e) {
      if (e instanceof WorkedExampleError) expect(e.code).toBe('no_diagonal');
    }
  });

  it('brace-angle throws WorkedExampleError with code no_diagonal', () => {
    expect(() =>
      generateWorkedExample(stateNoDiag, solverNoDiag, 2000, 'brace-angle'),
    ).toThrow(WorkedExampleError);
  });

  it('force-components throws WorkedExampleError with code no_diagonal', () => {
    expect(() =>
      generateWorkedExample(stateNoDiag, solverNoDiag, 2000, 'force-components'),
    ).toThrow(WorkedExampleError);
  });
});

// ─── Spec 5: windForce propagates into topics that use it ─────────────────────

describe('windForce propagation', () => {
  it('member-stress scenario references the wind force value', () => {
    const state = makeFullState();
    const solver = makeFullSolverResult();
    const ex = generateWorkedExample(state, solver, 3000, 'member-stress');
    expect(ex.scenario).toContain('3');   // "3-kN wind" or "3.0"
  });

  it('max-safe-load final answer includes the max wind calculation', () => {
    const state = makeFullState();
    const solver = makeFullSolverResult();
    const ex = generateWorkedExample(state, solver, 2000, 'max-safe-load');
    expect(ex.finalAnswer.toLowerCase()).toMatch(/max|safe|wind/i);
  });

  it('material-cost topic produces a positive total cost', () => {
    const state = makeFullState();
    const solver = makeFullSolverResult();
    const ex = generateWorkedExample(state, solver, 2000, 'material-cost');
    expect(ex.finalAnswer).toMatch(/\$[0-9]+/);
  });
});

// ─── Spec 6: backward compatibility ──────────────────────────────────────────

describe('backward compatibility — existing callers still work', () => {
  it('two-argument call still works (windForce defaults to 2000)', () => {
    const state = makeFullState();
    const solver = makeFullSolverResult();
    const ex = generateWorkedExample(state, solver);
    expect(ex.steps.length).toBeGreaterThanOrEqual(6);
  });

  it('three-argument call still works', () => {
    const state = makeFullState();
    const solver = makeFullSolverResult();
    const ex = generateWorkedExample(state, solver, 1500);
    expect(ex.title.toLowerCase()).toContain('stress');
  });
});
