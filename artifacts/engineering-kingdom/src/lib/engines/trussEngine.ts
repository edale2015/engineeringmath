/**
 * trussEngine.ts — 2D pin-jointed stiffness method truss solver.
 * Pure TypeScript: no React imports, no DOM dependencies.
 *
 * Theory:
 *   Each node has 2 DOFs (x-displacement, y-displacement).
 *   For n nodes, the global stiffness matrix K is (2n × 2n).
 *   For each member i–j: assemble the local 4×4 axial stiffness into K.
 *   Apply boundary conditions (pin/roller supports).
 *   Solve: K_ff · u_f = F_f for free DOFs via Gaussian elimination (partial pivot).
 *   Post-process: per-member elongation, axial force, stress, utilization.
 *   Buckling: Euler critical load Pcr = π²EI / L² (pin–pin, K_eff=1).
 */

import type {
  TowerState, TowerMember, MemberResult, SolverResult, Vec2,
} from './towerModel';
import { totalCost } from './trussHelpers';

// ─── Constants ────────────────────────────────────────────────────────────────

/** Pivot below this magnitude → structure is a mechanism. */
const SINGULARITY_TOL = 1e-8;

// ─── Helpers ─────────────────────────────────────────────────────────────────

function v(x: number, y: number): Vec2 { return { x, y }; }

/**
 * Second moment of area for a square cross-section.
 * side a = √area → I = a⁴/12
 */
function momentOfArea(area: number): number {
  const a = Math.sqrt(area);
  return (a * a * a * a) / 12;
}

function zeroMemberResult(m: TowerMember, L: number): MemberResult {
  return {
    memberId: m.id, axialForce: 0, isTension: true, isCompression: false,
    stress: 0, utilization: 0, safetyFactor: 999,
    deformation: 0, bucklingCapacity: (Math.PI ** 2 * m.modulus * momentOfArea(m.area)) / (L * L || 1),
    hasBuckled: false,
  };
}

function stubResult(state: TowerState, mechanismReason: string): SolverResult {
  const ms: Record<string, MemberResult> = {};
  for (const m of state.members.filter(x => x.active && !x.isGhost)) {
    const nA = state.nodes.find(n => n.id === m.nodeAId);
    const nB = state.nodes.find(n => n.id === m.nodeBId);
    const L = nA && nB ? Math.hypot(nB.pos.x - nA.pos.x, nB.pos.y - nA.pos.y) : 1;
    ms[m.id] = zeroMemberResult(m, L);
  }
  return {
    isStable: false, isMechanism: true, mechanismReason,
    members: ms, displacements: {}, reactions: {},
    maxDisplacement: 0, overturningMoment: 0, resistingMoment: 0,
    safetyFactor: 0, totalCost: totalCost(state),
    firstFailedMemberId: null, failureReason: '',
    repairSuggestion: 'Add diagonal bracing to prevent the structure from swaying',
  };
}

// ─── Gaussian elimination with partial pivoting ───────────────────────────────

interface GaussResult {
  x: number[];
  isSingular: boolean;
  reason: string;
}

function gaussElim(A: number[], b: number[], n: number): GaussResult {
  // Augmented matrix [A | b], row-major, n rows × (n+1) cols
  const m = n + 1;
  const aug = A.slice(); // will be modified in-place via a copy
  // Build augmented array
  const M: number[] = new Array(n * m).fill(0);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) M[i * m + j] = A[i * n + j];
    M[i * m + n] = b[i];
  }

  for (let col = 0; col < n; col++) {
    // Find max-magnitude pivot in this column (partial pivoting)
    let maxRow = col;
    let maxVal = Math.abs(M[col * m + col]);
    for (let row = col + 1; row < n; row++) {
      const val = Math.abs(M[row * m + col]);
      if (val > maxVal) { maxVal = val; maxRow = row; }
    }

    if (maxVal < SINGULARITY_TOL) {
      return {
        x: [], isSingular: true,
        reason: 'Structure is a mechanism — it can sway freely. Add diagonal bracing! 🏗️',
      };
    }

    // Swap rows
    if (maxRow !== col) {
      for (let j = 0; j < m; j++) {
        const tmp = M[col * m + j];
        M[col * m + j] = M[maxRow * m + j];
        M[maxRow * m + j] = tmp;
      }
    }

    // Eliminate below
    const pivot = M[col * m + col];
    for (let row = col + 1; row < n; row++) {
      const factor = M[row * m + col] / pivot;
      if (factor === 0) continue;
      for (let j = col; j < m; j++) {
        M[row * m + j] -= factor * M[col * m + j];
      }
    }
  }

  // Back-substitution
  const x: number[] = new Array(n).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    x[i] = M[i * m + n];
    for (let j = i + 1; j < n; j++) x[i] -= M[i * m + j] * x[j];
    x[i] /= M[i * m + i];
  }

  return { x, isSingular: false, reason: '' };
}

// ─── Public API ───────────────────────────────────────────────────────────────

/**
 * solve(state) — run a full stiffness-method solve on the current tower.
 *
 * Loads are taken from node.fx / node.fy.
 * Returns a SolverResult with per-member utilization, safety factor, reactions, etc.
 */
export function solve(state: TowerState): SolverResult {
  const active = state.members.filter(m => m.active && !m.isGhost);

  // ── Guard: nothing to solve ───────────────────────────────────────────────
  if (active.length === 0 || state.nodes.length === 0) {
    return stubResult(state, 'No structural members placed yet');
  }
  if (state.supports.length === 0) {
    return stubResult(state, 'No supports — place a foundation block or add ground connections');
  }

  // ── 1. Node index (id → row number) ──────────────────────────────────────
  const nodeIds = state.nodes.map(n => n.id);
  const idx: Record<string, number> = {};
  nodeIds.forEach((id, i) => { idx[id] = i; });
  const nn = nodeIds.length;
  const nd = 2 * nn;

  // ── 2. Assemble global K and load vector F ────────────────────────────────
  const K: number[] = new Array(nd * nd).fill(0);
  const F: number[] = new Array(nd).fill(0);

  for (const m of active) {
    const i = idx[m.nodeAId], j = idx[m.nodeBId];
    if (i === undefined || j === undefined) continue;

    const nA = state.nodes[i], nB = state.nodes[j];
    const dx = nB.pos.x - nA.pos.x;
    const dy = nB.pos.y - nA.pos.y;
    const L = Math.hypot(dx, dy);
    if (L < 1e-12) continue;

    const c = dx / L, s = dy / L;
    const k = (m.modulus * m.area) / L; // EA/L

    // Local 4×4 stiffness, scattered to global DOFs [2i,2i+1,2j,2j+1]
    const d = [2*i, 2*i+1, 2*j, 2*j+1];
    const cc = c*c, ss = s*s, cs = c*s;
    const loc = [
      [ cc,  cs, -cc, -cs],
      [ cs,  ss, -cs, -ss],
      [-cc, -cs,  cc,  cs],
      [-cs, -ss,  cs,  ss],
    ];
    for (let a = 0; a < 4; a++)
      for (let b = 0; b < 4; b++)
        K[d[a]*nd + d[b]] += k * loc[a][b];
  }

  // External loads from nodes
  for (const node of state.nodes) {
    const i = idx[node.id];
    if (i === undefined) continue;
    F[2*i]   += node.fx;
    F[2*i+1] += node.fy;
  }

  // ── 3. Boundary conditions ────────────────────────────────────────────────
  const constrained = new Set<number>();
  for (const sp of state.supports) {
    const i = idx[sp.nodeId];
    if (i === undefined) continue;
    if (sp.type === 'pin')      { constrained.add(2*i); constrained.add(2*i+1); }
    else if (sp.type === 'roller-x') constrained.add(2*i);
    else if (sp.type === 'roller-y') constrained.add(2*i+1);
  }

  const free: number[] = [];
  for (let i = 0; i < nd; i++) if (!constrained.has(i)) free.push(i);

  if (free.length === 0) {
    // Fully constrained (no free DOFs)
    const ms: Record<string, MemberResult> = {};
    for (const m of active) {
      const nA = state.nodes[idx[m.nodeAId]], nB = state.nodes[idx[m.nodeBId]];
      const L = nA && nB ? Math.hypot(nB.pos.x - nA.pos.x, nB.pos.y - nA.pos.y) : 1;
      ms[m.id] = zeroMemberResult(m, L);
    }
    const disps: Record<string, Vec2> = {};
    nodeIds.forEach(id => { disps[id] = v(0, 0); });
    return {
      isStable: true, isMechanism: false, mechanismReason: '',
      members: ms, displacements: disps, reactions: {},
      maxDisplacement: 0, overturningMoment: 0, resistingMoment: 0,
      safetyFactor: 999, totalCost: totalCost(state),
      firstFailedMemberId: null, failureReason: '', repairSuggestion: '',
    };
  }

  // ── 4. Extract K_ff, F_f ─────────────────────────────────────────────────
  const nf = free.length;
  const Kff: number[] = new Array(nf * nf).fill(0);
  const Ff: number[] = new Array(nf).fill(0);
  for (let a = 0; a < nf; a++) {
    Ff[a] = F[free[a]];
    for (let b = 0; b < nf; b++) Kff[a*nf + b] = K[free[a]*nd + free[b]];
  }

  // ── 5. Solve K_ff · u_f = F_f ────────────────────────────────────────────
  const { x: uf, isSingular, reason } = gaussElim(Kff, Ff, nf);
  if (isSingular) return stubResult(state, reason);

  // ── 6. Full displacement vector ───────────────────────────────────────────
  const u: number[] = new Array(nd).fill(0);
  for (let a = 0; a < nf; a++) u[free[a]] = uf[a];

  // ── 7. Per-member results ─────────────────────────────────────────────────
  const memberResults: Record<string, MemberResult> = {};
  let minSF = Infinity;
  let firstFailedId: string | null = null;
  let failureReason = '';
  let repairSuggestion = '';

  for (const m of active) {
    const i = idx[m.nodeAId], j = idx[m.nodeBId];
    if (i === undefined || j === undefined) continue;

    const nA = state.nodes[i], nB = state.nodes[j];
    const dx = nB.pos.x - nA.pos.x;
    const dy = nB.pos.y - nA.pos.y;
    const L = Math.hypot(dx, dy);
    if (L < 1e-12) { memberResults[m.id] = zeroMemberResult(m, 1); continue; }

    const c = dx/L, s = dy/L;
    // Axial elongation (positive = extension)
    const delta = c*(u[2*j] - u[2*i]) + s*(u[2*j+1] - u[2*i+1]);
    const axialForce = (m.modulus * m.area / L) * delta;
    const isTension     = axialForce >= 0;
    const isCompression = !isTension;
    const stress = axialForce / m.area;

    // Euler buckling (pin–pin, K_eff = 1)
    const I = momentOfArea(m.area);
    const bucklingCapacity = (Math.PI**2 * m.modulus * I) / (L * L);

    // Governing capacity
    let capacity: number;
    let hasBuckled = false;
    if (isCompression) {
      hasBuckled = Math.abs(axialForce) > bucklingCapacity;
      capacity = Math.min(m.compressiveCapacity, bucklingCapacity);
    } else {
      capacity = m.tensileCapacity;
    }

    const demand = Math.abs(axialForce);
    const utilization = (capacity > 0 && demand > 0) ? demand / capacity : 0;
    const sf = (capacity > 0 && demand > 0) ? capacity / demand : Infinity;

    if (isFinite(sf) && sf < minSF) {
      minSF = sf;
      if (sf < 1.0 && !firstFailedId) {
        firstFailedId = m.id;
        if (hasBuckled) {
          failureReason = `Euler buckling: ${(demand/1000).toFixed(1)} kN > Pcr ${(bucklingCapacity/1000).toFixed(1)} kN`;
          repairSuggestion = 'Shorten the member, add candy layers, or add intermediate support';
        } else if (isTension) {
          failureReason = `Tension failure: ${(Math.abs(stress)/1e6).toFixed(1)} MPa exceeds tensile strength`;
          repairSuggestion = 'Add candy layers or switch to a stronger material';
        } else {
          failureReason = `Compression failure: ${(Math.abs(stress)/1e6).toFixed(1)} MPa exceeds compressive strength`;
          repairSuggestion = 'Add candy layers or switch to a stronger material';
        }
      }
    }

    memberResults[m.id] = {
      memberId: m.id, axialForce, isTension, isCompression, stress,
      utilization: Math.min(999, utilization),
      safetyFactor: isFinite(sf) ? Math.min(999, Math.max(0, sf)) : 999,
      deformation: delta, bucklingCapacity, hasBuckled,
    };
  }

  // ── 8. Support reactions: R = (K·u)_constrained − F_constrained ──────────
  const reactions: Record<string, Vec2> = {};
  for (const sp of state.supports) {
    const i = idx[sp.nodeId];
    if (i === undefined) continue;
    let rx = 0, ry = 0;
    for (let k = 0; k < nd; k++) { rx += K[2*i*nd+k]*u[k]; ry += K[(2*i+1)*nd+k]*u[k]; }
    reactions[sp.id] = v(rx - F[2*i], ry - F[2*i+1]);
  }

  // ── 9. Global scalars ─────────────────────────────────────────────────────
  let overturningMoment = 0;
  for (const node of state.nodes) {
    if (Math.abs(node.fx) > 0) overturningMoment += Math.abs(node.fx) * Math.max(0, node.pos.y);
  }

  let resistingMoment = 0;
  for (const sp of state.supports) {
    const r = reactions[sp.id];
    const node = state.nodes[idx[sp.nodeId]];
    if (r && node) resistingMoment += Math.abs(r.y) * Math.abs(node.pos.x);
  }

  let maxDisplacement = 0;
  const displacements: Record<string, Vec2> = {};
  for (let i = 0; i < nn; i++) {
    const ux = u[2*i], uy = u[2*i+1];
    const mag = Math.hypot(ux, uy);
    if (mag > maxDisplacement) maxDisplacement = mag;
    displacements[nodeIds[i]] = v(ux, uy);
  }

  // Overall SF: governed by member capacity.
  // NOTE: overturningSF (resistingMoment / overturningMoment) equals 1.0 by
  // static equilibrium and is kept as an informational metric only — it does NOT
  // govern the overall SF. Real overturning checks require self-weight (gravity
  // loads), which are not yet modelled.
  const governingSF = isFinite(minSF) ? minSF : 999;

  return {
    isStable: true, isMechanism: false, mechanismReason: '',
    members: memberResults, displacements, reactions,
    maxDisplacement, overturningMoment, resistingMoment,
    safetyFactor: Math.max(0, Math.min(999, governingSF)),
    totalCost: totalCost(state),
    firstFailedMemberId: firstFailedId,
    failureReason, repairSuggestion,
  };
}

/**
 * applyWindLoad — inject a default horizontal wind load when no external loads exist.
 * Distributes load linearly with height (higher nodes get more wind).
 * Returns a new state (does not mutate).
 */
export function applyWindLoad(state: TowerState, totalForce = 2000): TowerState {
  // Check if any loads are already applied
  const hasLoads = state.nodes.some(n => n.fx !== 0 || n.fy !== 0);
  if (hasLoads) return state;

  const supportedIds = new Set(state.supports.map(s => s.nodeId));
  const freeNodes = state.nodes.filter(n => !supportedIds.has(n.id));
  if (freeNodes.length === 0) return state;

  const maxY = Math.max(...freeNodes.map(n => n.pos.y));
  if (maxY <= 0) return state;

  // Total force distributed proportional to height
  const totalHeight = freeNodes.reduce((sum, n) => sum + Math.max(0, n.pos.y), 0);
  if (totalHeight === 0) return state;

  const updatedNodes = state.nodes.map(n => {
    if (supportedIds.has(n.id)) return n;
    const fraction = Math.max(0, n.pos.y) / totalHeight;
    return { ...n, fx: n.fx + totalForce * fraction };
  });

  return { ...state, nodes: updatedNodes };
}
