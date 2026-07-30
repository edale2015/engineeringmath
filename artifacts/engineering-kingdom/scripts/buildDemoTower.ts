/**
 * Builds a valid two-story braced candy tower and outputs the JSON to stdout.
 * Run: tsx scripts/buildDemoTower.ts
 */
import { createDefaultTowerState, DEFAULT_MATERIALS } from '../src/lib/engines/towerModel.ts';
import { solve, applyWindLoad } from '../src/lib/engines/trussEngine.ts';

const CANDY = DEFAULT_MATERIALS.find(m => m.id === 'candy-cane')!;

function n(id: string, x: number, y: number) {
  return { id, pos: { x, y }, fx: 0, fy: 0 };
}
function m(id: string, aId: string, bId: string, kind: string) {
  return {
    id, nodeAId: aId, nodeBId: bId, kind,
    area: 0.04, modulus: CANDY.modulus,
    tensileCapacity: CANDY.tensileStrength * 0.04,
    compressiveCapacity: CANDY.compressiveStrength * 0.04,
    layers: 2, materialId: CANDY.id,
    costPerMetre: CANDY.costPerMetrePerLayer,
    active: true, isGhost: false,
  };
}

const base = createDefaultTowerState();
const tower = {
  ...base,
  nodes: [
    // Foundation row
    n('n00', -1, 0), n('n10', 1, 0),
    // Story 1 top
    n('n01', -1, 1), n('n11', 1, 1),
    // Story 2 top
    n('n02', -1, 2), n('n12', 1, 2),
  ],
  members: [
    // Story 1
    m('col-L1', 'n00', 'n01', 'column'),
    m('col-R1', 'n10', 'n11', 'column'),
    m('flr-0',  'n00', 'n10', 'foundation'),
    m('beam-1', 'n01', 'n11', 'beam'),
    m('brc-1',  'n00', 'n11', 'diagonal-right'), // 45° diagonal
    // Story 2
    m('col-L2', 'n01', 'n02', 'column'),
    m('col-R2', 'n11', 'n12', 'column'),
    m('beam-2', 'n02', 'n12', 'beam'),
    m('brc-2',  'n01', 'n12', 'diagonal-right'), // 45° diagonal
  ],
  supports: [
    { id: 'sup-L', nodeId: 'n00', type: 'pin' as const },
    { id: 'sup-R', nodeId: 'n10', type: 'roller-y' as const },
  ],
};

// Quick verify: run the solver
const loaded = applyWindLoad(tower, 2000);
const result = solve(loaded);
console.error('isMechanism:', result.isMechanism, '| SF:', result.safetyFactor.toFixed(2), '| cost:', result.totalCost.toFixed(0));

// Output for browser injection
console.log(JSON.stringify(tower));
