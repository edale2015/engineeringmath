/**
 * optimizerEngine.ts — Greedy cost optimizer for the Candy Tower.
 * Pure TypeScript; no React imports.
 *
 * Strategy (two passes):
 *   Pass 1 — member removal: for each active member (lowest-utilization first),
 *             try removing it. Keep the removal if SF ≥ target AND not a mechanism.
 *   Pass 2 — layer thinning: for each remaining member with > 1 layer,
 *             try reducing to (layers − 1). Keep if SF ≥ target.
 */

import type { TowerState, TowerMember, SolverResult } from './towerModel';
import { solve, applyWindLoad } from './trussEngine';
import { memberLengthM, totalCost } from './trussHelpers';

// ─── Types ────────────────────────────────────────────────────────────────────

export interface OptimizerChange {
  memberId: string;
  memberKind: string;
  action: 'removed' | 'thinned' | 'kept';
  fromLayers: number;
  toLayers: number;
  lengthM: number;
  costSaved: number;
  reason: string;
}

export interface OptimizerResult {
  optimizedState: TowerState;
  originalCost: number;
  optimizedCost: number;
  savings: number;
  achievedSF: number;
  changes: OptimizerChange[];
  isCancelled: boolean;
  isMechanism: boolean;
}

export interface CancelToken {
  cancelled: boolean;
}

export function makeCancelToken(): CancelToken {
  return { cancelled: false };
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

/** Rebuild member capacity when layers change. */
function scaleMember(m: TowerMember, newLayers: number): TowerMember {
  const scaleFactor = newLayers / m.layers;
  return {
    ...m,
    layers: newLayers,
    area: m.area * scaleFactor,
    tensileCapacity: m.tensileCapacity * scaleFactor,
    compressiveCapacity: m.compressiveCapacity * scaleFactor,
    costPerMetre: m.costPerMetre, // per-layer cost stays the same; layers × length drives total
  };
}

function solveWithWind(state: TowerState, windForce: number): SolverResult {
  return solve(applyWindLoad(state, windForce));
}

function memberLength(state: TowerState, m: TowerMember): number {
  const nA = state.nodes.find(n => n.id === m.nodeAId);
  const nB = state.nodes.find(n => n.id === m.nodeBId);
  if (!nA || !nB) return 1;
  return memberLengthM(nA, nB);
}

// ─── Main optimizer ───────────────────────────────────────────────────────────

export function runOptimizer(
  base: TowerState,
  options: {
    targetSF: number;
    /** Wind force (N) to use for every solve. Defaults to 2000 N if omitted. */
    windForce?: number;
    cancel?: CancelToken;
  },
): OptimizerResult {
  const { targetSF, windForce = 2000, cancel } = options;

  const baseline = solveWithWind(base, windForce);
  if (baseline.isMechanism) {
    return {
      optimizedState: base,
      originalCost: totalCost(base),
      optimizedCost: totalCost(base),
      savings: 0,
      achievedSF: 0,
      changes: [],
      isCancelled: false,
      isMechanism: true,
    };
  }

  const originalCost = totalCost(base);
  const changes: OptimizerChange[] = [];
  let current = base;

  // ── Pass 1: try removing members ────────────────────────────────────────────
  // Sort by utilization ascending (lowest first — most likely safe to remove).
  const active = current.members
    .filter(m => m.active && !m.isGhost)
    .map(m => ({ m, util: baseline.members[m.id]?.utilization ?? 0 }))
    .sort((a, b) => a.util - b.util);

  for (const { m } of active) {
    if (cancel?.cancelled) break;

    const candidate: TowerState = {
      ...current,
      members: current.members.map(mb =>
        mb.id === m.id ? { ...mb, active: false } : mb,
      ),
    };

    const result = solveWithWind(candidate, windForce);
    if (!result.isMechanism && result.safetyFactor >= targetSF) {
      const len = memberLength(current, m);
      const saved = m.costPerMetre * m.layers * len;
      changes.push({
        memberId: m.id,
        memberKind: m.kind,
        action: 'removed',
        fromLayers: m.layers,
        toLayers: 0,
        lengthM: len,
        costSaved: saved,
        reason: `Utilization only ${((baseline.members[m.id]?.utilization ?? 0) * 100).toFixed(0)}% — not needed`,
      });
      current = candidate;
    }
  }

  // ── Pass 2: try thinning (reduce layers) ────────────────────────────────────
  const remaining = current.members.filter(m => m.active && !m.isGhost && m.layers > 1);
  for (const m of remaining) {
    if (cancel?.cancelled) break;

    const thinned = scaleMember(m, m.layers - 1);
    const candidate: TowerState = {
      ...current,
      members: current.members.map(mb => mb.id === m.id ? thinned : mb),
    };

    const result = solveWithWind(candidate, windForce);
    if (!result.isMechanism && result.safetyFactor >= targetSF) {
      const len = memberLength(current, m);
      const saved = m.costPerMetre * len; // 1 fewer layer
      changes.push({
        memberId: m.id,
        memberKind: m.kind,
        action: 'thinned',
        fromLayers: m.layers,
        toLayers: m.layers - 1,
        lengthM: len,
        costSaved: saved,
        reason: `Reduced from ${m.layers} to ${m.layers - 1} candy layers`,
      });
      current = candidate;
    }
  }

  // Mark kept members
  base.members
    .filter(m => m.active && !m.isGhost)
    .forEach(m => {
      if (!changes.some(c => c.memberId === m.id)) {
        const len = memberLength(base, m);
        changes.push({
          memberId: m.id,
          memberKind: m.kind,
          action: 'kept',
          fromLayers: m.layers,
          toLayers: m.layers,
          lengthM: len,
          costSaved: 0,
          reason: `Needed for SF ≥ ${targetSF.toFixed(1)}`,
        });
      }
    });

  const finalResult = solveWithWind(current, windForce);
  const optimizedCost = totalCost(current);

  return {
    optimizedState: current,
    originalCost,
    optimizedCost,
    savings: originalCost - optimizedCost,
    achievedSF: finalResult.isMechanism ? 0 : finalResult.safetyFactor,
    changes,
    isCancelled: cancel?.cancelled ?? false,
    isMechanism: finalResult.isMechanism,
  };
}
