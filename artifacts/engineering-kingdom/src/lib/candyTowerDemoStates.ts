/**
 * candyTowerDemoStates.ts — Pre-built tower states for demonstration screenshots.
 * Loaded only when ?demo=N is present in the URL.
 */
import { createDefaultTowerState, DEFAULT_MATERIALS } from './engines/towerModel';
import type { TowerState, MemberKind } from './engines/towerModel';

const CANDY = DEFAULT_MATERIALS.find(m => m.id === 'candy-cane')!;
const CHOC  = DEFAULT_MATERIALS.find(m => m.id === 'chocolate')!;

function n(id: string, x: number, y: number) {
  return { id, pos: { x, y }, fx: 0, fy: 0 };
}

function mb(id: string, aId: string, bId: string, kind: MemberKind, mat = CANDY, layers = 2) {
  const area = 0.04 * layers;
  return {
    id, nodeAId: aId, nodeBId: bId, kind, area,
    modulus: mat.modulus,
    tensileCapacity: mat.tensileStrength * area,
    compressiveCapacity: mat.compressiveStrength * area,
    layers, materialId: mat.id,
    costPerMetre: mat.costPerMetrePerLayer,
    active: true, isGhost: false,
  };
}

const BASE = createDefaultTowerState();

/** Two-story braced tower — safe at default wind. */
export const DEMO_SAFE: TowerState = {
  ...BASE,
  nodes: [
    n('n00', -1, 0), n('n10', 1, 0),
    n('n01', -1, 1), n('n11', 1, 1),
    n('n02', -1, 2), n('n12', 1, 2),
  ],
  members: [
    mb('col-L1', 'n00', 'n01', 'column',   CANDY, 2),
    mb('col-R1', 'n10', 'n11', 'column',   CANDY, 2),
    mb('flr',    'n00', 'n10', 'foundation', CHOC, 2),
    mb('bm1',    'n01', 'n11', 'beam',     CHOC, 2),
    mb('brc1',   'n00', 'n11', 'diagonal-right', CANDY, 2),
    mb('col-L2', 'n01', 'n02', 'column',   CANDY, 2),
    mb('col-R2', 'n11', 'n12', 'column',   CANDY, 2),
    mb('bm2',    'n02', 'n12', 'beam',     CHOC, 2),
    mb('brc2',   'n01', 'n12', 'diagonal-right', CANDY, 2),
  ],
  supports: [
    { id: 'sL', nodeId: 'n00', type: 'pin' },
    { id: 'sR', nodeId: 'n10', type: 'roller-y' },
  ],
};

/** Mechanism: same tower with brace removed from story 1. */
export const DEMO_MECHANISM: TowerState = {
  ...DEMO_SAFE,
  members: DEMO_SAFE.members.map(m =>
    m.id === 'brc1' ? { ...m, active: false } : m,
  ),
};

export const DEMO_STATES: Record<string, TowerState> = {
  '1': DEMO_SAFE,
  '2': DEMO_MECHANISM,
};
