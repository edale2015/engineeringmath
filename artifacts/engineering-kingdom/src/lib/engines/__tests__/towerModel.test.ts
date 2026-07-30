import { describe, it, expect } from 'vitest';
import {
  createDefaultTowerState,
  DEFAULT_MATERIALS,
  TowerState,
  TowerNode,
  TowerMember,
  TowerSupport,
} from '../towerModel';

describe('createDefaultTowerState', () => {
  it('returns version 1', () => {
    const s = createDefaultTowerState();
    expect(s.version).toBe(1);
  });

  it('starts with empty nodes, members, supports, loads', () => {
    const s = createDefaultTowerState();
    expect(s.nodes).toHaveLength(0);
    expect(s.members).toHaveLength(0);
    expect(s.supports).toHaveLength(0);
    expect(s.loads).toHaveLength(0);
  });

  it('includes default materials', () => {
    const s = createDefaultTowerState();
    expect(s.materials.length).toBeGreaterThanOrEqual(4);
    const ids = s.materials.map(m => m.id);
    expect(ids).toContain('candy-cane');
    expect(ids).toContain('chocolate');
    expect(ids).toContain('marshmallow');
    expect(ids).toContain('gummy-bear');
  });

  it('simulation starts paused', () => {
    const s = createDefaultTowerState();
    expect(s.simulation.isPlaying).toBe(false);
    expect(s.simulation.hasFailed).toBe(false);
    expect(s.simulation.lastResult).toBeNull();
  });

  it('two calls return independent objects', () => {
    const a = createDefaultTowerState();
    const b = createDefaultTowerState();
    a.nodes.push({ id: 'x', pos: { x: 0, y: 0 }, fx: 0, fy: 0 });
    expect(b.nodes).toHaveLength(0);
  });
});

describe('DEFAULT_MATERIALS', () => {
  it('every material has positive modulus, strengths, and cost', () => {
    for (const m of DEFAULT_MATERIALS) {
      expect(m.modulus).toBeGreaterThan(0);
      expect(m.tensileStrength).toBeGreaterThan(0);
      expect(m.compressiveStrength).toBeGreaterThan(0);
      expect(m.costPerMetrePerLayer).toBeGreaterThan(0);
    }
  });

  it('candy-cane is stiffer than marshmallow', () => {
    const cc = DEFAULT_MATERIALS.find(m => m.id === 'candy-cane')!;
    const mm = DEFAULT_MATERIALS.find(m => m.id === 'marshmallow')!;
    expect(cc.modulus).toBeGreaterThan(mm.modulus);
  });
});

describe('TowerState serialisation round-trip', () => {
  it('survives JSON.parse(JSON.stringify(...))', () => {
    const s = createDefaultTowerState();
    const node: TowerNode = { id: 'n1', pos: { x: 1, y: 2 }, fx: 100, fy: -200 };
    s.nodes.push(node);
    const round = JSON.parse(JSON.stringify(s)) as TowerState;
    expect(round.nodes[0].pos.x).toBe(1);
    expect(round.nodes[0].fy).toBe(-200);
  });
});
