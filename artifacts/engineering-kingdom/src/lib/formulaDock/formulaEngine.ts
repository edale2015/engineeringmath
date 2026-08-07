/**
 * formulaDock/formulaEngine.ts — Pure computation for all 8 Live Formula cards.
 *
 * No React imports. All functions are pure — same inputs always yield same outputs.
 * Called by FormulaDock.tsx and by the unit test suite.
 *
 * Each formula follows the spec variable classification:
 *   DESIGN_INPUT | LOAD_INPUT | MATERIAL_INPUT | SOLVER_RESULT | DERIVED_RESULT
 */

import type { TowerNode, TowerMember, TowerState, SolverResult } from '../engines/towerModel';
import { memberLengthM, memberCostCalc } from '../engines/trussHelpers';
import type { FormulaId, FormulaComputedValues, FormulaInputs } from './types';

// ─── Shared helpers ───────────────────────────────────────────────────────────

function f2(n: number) { return n.toFixed(2); }
function f1(n: number) { return n.toFixed(1); }
function kN(n: number) { return `${(n / 1000).toFixed(2)} kN`; }
function MPa(n: number) { return `${(n / 1e6).toFixed(2)} MPa`; }
function cm2(a: number) { return `${(a * 10_000).toFixed(0)} cm²`; }

function momentOfInertia(area: number): number {
  const a = Math.sqrt(area);
  return (a ** 4) / 12;
}

/** Picks the "best" diagonal or most-loaded member for formula display. */
function pickDiagonal(
  state: TowerState,
  solverResult: SolverResult | null,
  selectedMemberId?: string | null,
): TowerMember | undefined {
  const active = state.members.filter(m => m.active && !m.isGhost);
  if (selectedMemberId) {
    const sel = active.find(m => m.id === selectedMemberId);
    if (sel) return sel;
  }
  const diagonals = active.filter(m =>
    m.kind === 'diagonal-left' || m.kind === 'diagonal-right',
  );
  if (diagonals.length === 0) return active[0];
  if (!solverResult) return diagonals[0];
  return diagonals.reduce((best, m) =>
    (solverResult.members[m.id]?.utilization ?? 0) > (solverResult.members[best.id]?.utilization ?? 0)
      ? m : best,
    diagonals[0],
  );
}

function emptyValues(explanation: string): FormulaComputedValues {
  return {
    variables: {},
    substitution: [],
    answer: '—',
    explanation,
    status: 'empty',
  };
}

// ─── 1. Pythagorean Theorem: c² = x² + y² ────────────────────────────────────

export function computePythag(inputs: FormulaInputs): FormulaComputedValues {
  const { towerState, solverResult, selectedMemberId } = inputs;
  const active = towerState.members.filter(m => m.active && !m.isGhost);
  if (active.length === 0) return emptyValues('Build a tower first, then select a diagonal brace.');

  const member = pickDiagonal(towerState, solverResult, selectedMemberId);
  if (!member) return emptyValues('No members yet — add a diagonal brace to see its geometry.');

  const nA = towerState.nodes.find(n => n.id === member.nodeAId);
  const nB = towerState.nodes.find(n => n.id === member.nodeBId);
  if (!nA || !nB) return emptyValues('Member nodes not found.');

  const dx = Math.abs(nB.pos.x - nA.pos.x);
  const dy = Math.abs(nB.pos.y - nA.pos.y);
  const L = memberLengthM(nA, nB);
  const theta = (Math.atan2(dy, dx) * 180) / Math.PI;

  return {
    variables: { x: dx, y: dy, c: L, theta, xSq: dx * dx, ySq: dy * dy, cSq: L * L },
    substitution: [
      `c² = x² + y²`,
      `c² = ${f2(dx)}² + ${f2(dy)}²`,
      `c² = ${f2(dx * dx)} + ${f2(dy * dy)}`,
      `c² = ${f2(L * L)}`,
      `c  = √${f2(L * L)} = ${f2(L)} m`,
      `θ  = atan2(${f2(dy)}, ${f2(dx)}) = ${f1(theta)}°`,
    ],
    answer: `c = ${f2(L)} m,  θ = ${f1(theta)}°`,
    explanation: `The brace spans ${f2(dx)} m sideways and ${f2(dy)} m upward, making it ${f2(L)} m long at ${f1(theta)}° from horizontal. Longer braces cost more but can carry diagonal loads.`,
    status: L > 0 ? 'ok' : 'warning',
    relatedMemberId: member.id,
    extra: { memberId: member.id, nodeAId: member.nodeAId, nodeBId: member.nodeBId },
  };
}

// ─── 2. Force Components: Fx = Fd·x/c,  Fy = Fd·y/c ─────────────────────────

export function computeForce(inputs: FormulaInputs): FormulaComputedValues {
  const { towerState, solverResult, selectedMemberId } = inputs;
  const active = towerState.members.filter(m => m.active && !m.isGhost);
  if (active.length === 0 || !solverResult) {
    return emptyValues('Need a built tower with a solver result to show force components.');
  }

  const member = pickDiagonal(towerState, solverResult, selectedMemberId);
  if (!member) return emptyValues('No diagonal member found for force decomposition.');

  const nA = towerState.nodes.find(n => n.id === member.nodeAId);
  const nB = towerState.nodes.find(n => n.id === member.nodeBId);
  if (!nA || !nB) return emptyValues('Member nodes not found.');

  const dx = Math.abs(nB.pos.x - nA.pos.x);
  const dy = Math.abs(nB.pos.y - nA.pos.y);
  const L = memberLengthM(nA, nB);

  const mRes = solverResult.members[member.id];
  const Fd = mRes?.axialForce ?? 0;
  const Fx = L > 0 ? Fd * (dx / L) : 0;
  const Fy = L > 0 ? Fd * (dy / L) : 0;
  const theta = L > 0 ? Math.atan2(dy, dx) * (180 / Math.PI) : 0;
  const forceType = (mRes?.isTension ?? true) ? 'tension' : 'compression';

  const verify = Math.hypot(Fx, Fy);
  const status = mRes ? (mRes.utilization < 1 ? 'ok' : 'failed') : 'empty';

  return {
    variables: { Fd, Fx, Fy, dx, dy, L, theta, wind: inputs.windForce },
    substitution: [
      `Fx = Fd × (x / c)`,
      `Fx = ${kN(Fd)} × (${f2(dx)} / ${f2(L)}) = ${kN(Fx)}`,
      `Fy = Fd × (y / c)`,
      `Fy = ${kN(Fd)} × (${f2(dy)} / ${f2(L)}) = ${kN(Fy)}`,
      `✓  √(Fx² + Fy²) = ${kN(verify)} ≈ ${kN(Math.abs(Fd))}`,
    ],
    answer: `Fx = ${kN(Fx)},  Fy = ${kN(Fy)}`,
    explanation: `The diagonal member carries ${kN(Math.abs(Fd))} in ${forceType}. That force splits into a ${kN(Math.abs(Fx))} horizontal component and a ${kN(Math.abs(Fy))} vertical component using the brace angle (${f1(theta)}°).`,
    status,
    relatedMemberId: member.id,
    extra: { forceType, utilization: ((mRes?.utilization ?? 0) * 100).toFixed(0) + '%' },
  };
}

// ─── 3. Equilibrium: ΣFx = 0,  ΣFy = 0 ──────────────────────────────────────

export function computeEquilibrium(inputs: FormulaInputs): FormulaComputedValues {
  const { towerState, solverResult } = inputs;
  const active = towerState.members.filter(m => m.active && !m.isGhost);
  if (active.length === 0 || !solverResult) {
    return emptyValues('Build a tower with loads to see joint equilibrium.');
  }

  // Find the busiest free node (most members attached)
  const supNodeIds = new Set(towerState.supports.map(s => s.nodeId));
  const freeNodes = towerState.nodes.filter(n => !supNodeIds.has(n.id));

  const busyNode = freeNodes.reduce<TowerNode | null>((best, node) => {
    const cnt = active.filter(m => m.nodeAId === node.id || m.nodeBId === node.id).length;
    const bestCnt = best
      ? active.filter(m => m.nodeAId === best.id || m.nodeBId === best.id).length
      : -1;
    return cnt > bestCnt ? node : best;
  }, null);

  if (!busyNode) return emptyValues('No free nodes found — add some members first.');

  let sumFx = 0, sumFy = 0;
  const extFx = busyNode.fx;
  const extFy = busyNode.fy;
  active.forEach(m => {
    const res = solverResult.members[m.id];
    if (!res) return;
    const nA = towerState.nodes.find(n => n.id === m.nodeAId);
    const nB = towerState.nodes.find(n => n.id === m.nodeBId);
    if (!nA || !nB) return;
    const dx = nB.pos.x - nA.pos.x;
    const dy = nB.pos.y - nA.pos.y;
    const L = Math.hypot(dx, dy);
    if (L < 1e-12) return;
    if (m.nodeAId === busyNode.id) { sumFx += res.axialForce * dx / L; sumFy += res.axialForce * dy / L; }
    if (m.nodeBId === busyNode.id) { sumFx -= res.axialForce * dx / L; sumFy -= res.axialForce * dy / L; }
  });
  sumFx += extFx;
  sumFy += extFy;

  const balanced = Math.abs(sumFx) < 1 && Math.abs(sumFy) < 1;

  return {
    variables: { sumFx, sumFy, extFx, extFy, nodeX: busyNode.pos.x, nodeY: busyNode.pos.y },
    substitution: [
      `At node (${f1(busyNode.pos.x)}, ${f1(busyNode.pos.y)}) m:`,
      `ΣFx = ${(extFx / 1000).toFixed(3)} kN (applied) + member forces`,
      `ΣFx = ${(sumFx / 1000).toFixed(4)} kN ${Math.abs(sumFx) < 1 ? '≈ 0 ✅' : '≠ 0 ⚠️'}`,
      `ΣFy = ${(extFy / 1000).toFixed(3)} kN (applied) + member forces`,
      `ΣFy = ${(sumFy / 1000).toFixed(4)} kN ${Math.abs(sumFy) < 1 ? '≈ 0 ✅' : '≠ 0 ⚠️'}`,
    ],
    answer: balanced ? 'ΣFx = 0 ✅  ΣFy = 0 ✅  Balanced!' : `ΣFx = ${kN(sumFx)},  ΣFy = ${kN(sumFy)} ⚠️`,
    explanation: balanced
      ? `Every force at the busiest joint is balanced — the solver satisfied equilibrium perfectly at node (${f1(busyNode.pos.x)}, ${f1(busyNode.pos.y)}) m.`
      : `The forces at node (${f1(busyNode.pos.x)}, ${f1(busyNode.pos.y)}) m are not balanced — the solver residual is ${kN(Math.hypot(sumFx, sumFy))}.`,
    status: balanced ? 'ok' : 'warning',
    extra: { nodeId: busyNode.id },
  };
}

// ─── 4. Member Stress: σ = F / A ─────────────────────────────────────────────

export function computeStress(inputs: FormulaInputs): FormulaComputedValues {
  const { towerState, solverResult, selectedMemberId } = inputs;
  const active = towerState.members.filter(m => m.active && !m.isGhost);
  if (active.length === 0 || !solverResult) {
    return emptyValues('Build a tower and apply loads to see member stress.');
  }

  const memberResults = Object.values(solverResult.members);
  if (memberResults.length === 0) return emptyValues('No solver results yet.');

  // Pick selected member, or worst-stressed member
  let member: TowerMember | undefined;
  let mRes = memberResults[0];
  if (selectedMemberId) {
    member = active.find(m => m.id === selectedMemberId);
    if (member) mRes = solverResult.members[member.id] ?? mRes;
  }
  if (!member) {
    mRes = memberResults.reduce((b, r) => r.utilization > b.utilization ? r : b, memberResults[0]);
    member = active.find(m => m.id === mRes.memberId);
  }
  if (!member) return emptyValues('Could not identify the critical member.');

  const F = mRes.axialForce;
  const A = member.area;
  const sigma = mRes.stress;
  const forceType = mRes.isTension ? 'tension' : 'compression';
  const util = mRes.utilization;
  const sf = mRes.safetyFactor;
  const matDef = towerState.materials.find(mat => mat.id === member!.materialId);
  const allowable = mRes.isTension
    ? (matDef?.tensileStrength ?? 20e6)
    : (matDef?.compressiveStrength ?? 15e6);

  return {
    variables: { F, A, sigma, utilization: util, safetyFactor: sf, layers: member.layers },
    substitution: [
      `σ = F / A`,
      `σ = ${kN(F)} / ${cm2(A)}`,
      `σ = ${kN(F)} / ${A.toFixed(4)} m²`,
      `σ = ${MPa(Math.abs(sigma))} (${forceType})`,
      `Utilization = σ / σ_max = ${(util * 100).toFixed(0)}%`,
      `Safety Factor = ${sf.toFixed(2)}`,
    ],
    answer: `σ = ${MPa(Math.abs(sigma))}  SF = ${sf.toFixed(2)}`,
    explanation: `The most-stressed member carries ${kN(Math.abs(F))} in ${forceType} across a ${cm2(A)} candy cross-section. Its stress is ${(util * 100).toFixed(0)}% of the allowable ${MPa(allowable)}. ${util >= 1 ? '⚠️ Overstressed! Add layers or shorten this member.' : util >= 0.8 ? '⚠️ Near limit. Consider adding a candy layer.' : '✅ Within safe limits.'}`,
    status: util >= 1 ? 'failed' : util >= 0.8 ? 'warning' : 'ok',
    relatedMemberId: member.id,
    extra: { forceType, materialName: matDef?.name ?? '?' },
  };
}

// ─── 5. Euler Buckling: Pcr = π²EI / (KL)² ──────────────────────────────────

export function computeBuckling(inputs: FormulaInputs): FormulaComputedValues {
  const { towerState, solverResult, selectedMemberId } = inputs;
  const active = towerState.members.filter(m => m.active && !m.isGhost);
  if (active.length === 0 || !solverResult) {
    return emptyValues('Build a tower with compression members to see buckling capacity.');
  }

  const memberResults = Object.values(solverResult.members);

  // Pick worst compression member, or selected member
  let member: TowerMember | undefined;
  let mRes = memberResults[0];

  if (selectedMemberId) {
    member = active.find(m => m.id === selectedMemberId);
    if (member) mRes = solverResult.members[member.id] ?? mRes;
  }
  if (!member) {
    const compResults = memberResults
      .filter(r => r.isCompression)
      .sort((a, b) => b.utilization - a.utilization);
    if (compResults.length > 0) {
      mRes = compResults[0];
      member = active.find(m => m.id === mRes.memberId);
    }
    if (!member) {
      mRes = memberResults.reduce((b, r) => r.utilization > b.utilization ? r : b, memberResults[0]);
      member = active.find(m => m.id === mRes.memberId);
    }
  }
  if (!member) return emptyValues('Could not identify a critical member for buckling.');

  const nA = towerState.nodes.find(n => n.id === member!.nodeAId);
  const nB = towerState.nodes.find(n => n.id === member!.nodeBId);
  if (!nA || !nB) return emptyValues('Member nodes not found.');

  const L = memberLengthM(nA, nB);
  const E = member.modulus;
  const A = member.area;
  const I = momentOfInertia(A);
  const Keff = 1; // pinned both ends (conservative)
  const Pcr = (Math.PI ** 2 * E * I) / (Keff * L) ** 2;
  const actualComp = Math.abs(mRes.axialForce);
  const buckSF = actualComp > 0 ? Pcr / actualComp : Infinity;
  const hasBuckled = mRes.hasBuckled;

  return {
    variables: { L, E, I, Pcr, actualComp, buckSF, layers: member.layers, area: A },
    substitution: [
      `Pcr = π²EI / (KL)²`,
      `E   = ${(E / 1e9).toFixed(2)} GPa (${towerState.materials.find(mat => mat.id === member!.materialId)?.name ?? 'candy'})`,
      `I   = a⁴/12 = (√${f2(A)})⁴/12 = ${(I * 1e8).toFixed(3)} cm⁴`,
      `Pcr = π² × ${(E / 1e9).toFixed(2)}GPa × ${(I * 1e8).toFixed(3)}cm⁴ / (1 × ${f2(L)})²`,
      `Pcr = ${kN(Pcr)}`,
      `Actual compression: ${kN(actualComp)}`,
      `Buckling SF = ${buckSF === Infinity ? '∞' : buckSF.toFixed(2)}`,
    ],
    answer: `Pcr = ${kN(Pcr)}  Buckling SF = ${buckSF === Infinity ? '∞' : buckSF.toFixed(2)}`,
    explanation: hasBuckled
      ? `⚠️ This member has buckled! Its ${f2(L)} m length is too long for the compression force of ${kN(actualComp)}. Add layers (increases I) or shorten it.`
      : `The member can handle up to ${kN(Pcr)} before buckling. Its current load is ${kN(actualComp)}, giving a buckling safety factor of ${buckSF === Infinity ? '∞' : buckSF.toFixed(2)}. ${buckSF < 2 ? '⚠️ Marginal — consider a shorter member or more layers.' : '✅ Good buckling resistance.'}`,
    status: hasBuckled ? 'failed' : buckSF < 1.5 ? 'warning' : 'ok',
    relatedMemberId: member.id,
    extra: { hasBuckled, materialName: towerState.materials.find(mat => mat.id === member!.materialId)?.name ?? '?' },
  };
}

// ─── 6. Overturning: Mo = Σ(Fi × hi),  Stability = Mr / Mo ──────────────────

export function computeOverturning(inputs: FormulaInputs): FormulaComputedValues {
  const { towerState, solverResult, windForce } = inputs;
  if (!solverResult) {
    return emptyValues('Build a tower and apply a wind load to see overturning moments.');
  }

  const Mo = solverResult.overturningMoment;
  const Mr = solverResult.resistingMoment;
  const ratio = Mo > 0 ? Mr / Mo : Infinity;
  const stable = ratio >= 1;

  // Build floor-by-floor terms
  const supNodeIds = new Set(towerState.supports.map(s => s.nodeId));
  const momentTerms = towerState.nodes
    .filter(n => !supNodeIds.has(n.id) && Math.abs(n.fx) > 1)
    .map(n => ({ F: Math.abs(n.fx), h: Math.max(0, n.pos.y) }))
    .sort((a, b) => a.h - b.h);

  const termLines = momentTerms.map((t, i) =>
    `  term ${i + 1}: F=${(t.F / 1000).toFixed(2)} kN × h=${t.h.toFixed(1)} m = ${(t.F * t.h / 1000).toFixed(2)} kN·m`,
  );

  return {
    variables: { Mo, Mr, ratio: ratio === Infinity ? 999 : ratio, windForce, towerHeight: Math.max(...towerState.nodes.map(n => n.pos.y), 0) },
    substitution: [
      `M_overturning = Σ(Fi × hi)`,
      ...termLines,
      `M_overturning = ${(Mo / 1000).toFixed(2)} kN·m`,
      `M_resisting   = ${(Mr / 1000).toFixed(2)} kN·m`,
      `Stability     = Mr / Mo = ${ratio === Infinity ? '∞' : ratio.toFixed(2)}`,
    ],
    answer: `Mo = ${(Mo / 1000).toFixed(2)} kN·m  Mr = ${(Mr / 1000).toFixed(2)} kN·m  Ratio = ${ratio === Infinity ? '∞' : ratio.toFixed(2)}`,
    explanation: stable
      ? `The tower's weight and wide base provide ${(Mr / 1000).toFixed(2)} kN·m of resisting moment — ${ratio === Infinity ? 'infinite' : ratio.toFixed(1) + '×'} the ${(Mo / 1000).toFixed(2)} kN·m overturning force from wind. A wider base or heavier tower increases resistance.`
      : `⚠️ Overturning! Wind creates ${(Mo / 1000).toFixed(2)} kN·m of moment but the tower only resists ${(Mr / 1000).toFixed(2)} kN·m. Widen the base or increase the tower weight.`,
    status: stable ? (ratio >= 1.5 ? 'ok' : 'warning') : 'failed',
    extra: { stable, termCount: momentTerms.length },
  };
}

// ─── 7. Cost: Cost = Σ(length × layers × price) ──────────────────────────────

export function computeCost(inputs: FormulaInputs): FormulaComputedValues {
  const { towerState, selectedMemberId } = inputs;
  const active = towerState.members.filter(m => m.active && !m.isGhost);
  if (active.length === 0) return emptyValues('Build a tower to see its cost breakdown.');

  // Compute total cost and per-member costs
  let total = 0;
  const memberCosts: { id: string; cost: number; name: string }[] = [];

  active.forEach(m => {
    const nA = towerState.nodes.find(n => n.id === m.nodeAId);
    const nB = towerState.nodes.find(n => n.id === m.nodeBId);
    if (!nA || !nB) return;
    const c = memberCostCalc(m, nA, nB);
    total += c;
    const matDef = towerState.materials.find(mat => mat.id === m.materialId);
    memberCosts.push({ id: m.id, cost: c, name: matDef?.name ?? m.materialId });
  });

  const mostExpensive = memberCosts.sort((a, b) => b.cost - a.cost)[0];
  const byMaterial: Record<string, number> = {};
  active.forEach(m => {
    const nA = towerState.nodes.find(n => n.id === m.nodeAId);
    const nB = towerState.nodes.find(n => n.id === m.nodeBId);
    if (!nA || !nB) return;
    const matDef = towerState.materials.find(mat => mat.id === m.materialId);
    const name = matDef?.name ?? m.materialId;
    byMaterial[name] = (byMaterial[name] ?? 0) + memberCostCalc(m, nA, nB);
  });

  const selectedM = selectedMemberId ? active.find(m => m.id === selectedMemberId) : undefined;
  const selectedMCost = selectedM
    ? (() => {
        const nA = towerState.nodes.find(n => n.id === selectedM.nodeAId);
        const nB = towerState.nodes.find(n => n.id === selectedM.nodeBId);
        return nA && nB ? memberCostCalc(selectedM, nA, nB) : 0;
      })()
    : 0;

  const byMatLines = Object.entries(byMaterial).map(([mat, cost]) =>
    `  ${mat}: $${cost.toFixed(0)}`,
  );

  return {
    variables: { total, memberCount: active.length, selectedMCost },
    substitution: [
      `Cost = Σ (length × layers × price/m)`,
      `Total members: ${active.length}`,
      ...byMatLines,
      `Total cost: $${total.toFixed(0)}`,
      ...(mostExpensive ? [`Most expensive: $${mostExpensive.cost.toFixed(0)} (${mostExpensive.name})`] : []),
    ],
    answer: `Total cost: $${total.toFixed(0)}`,
    explanation: `Your tower uses ${active.length} candy members costing $${total.toFixed(0)} in total. ${mostExpensive ? `The priciest member uses ${mostExpensive.name} ($${mostExpensive.cost.toFixed(0)}). ` : ''}Changing to a cheaper candy material or removing short members reduces cost.`,
    status: 'ok',
    relatedMemberId: mostExpensive?.id ?? null,
    extra: { memberCount: active.length },
  };
}

// ─── 8. Safety Factor: SF = min(capacity / demand) ───────────────────────────

export function computeSafetyFactor(inputs: FormulaInputs): FormulaComputedValues {
  const { towerState, solverResult } = inputs;
  if (!solverResult) {
    return emptyValues('Build a tower and solve to see the governing safety factor.');
  }
  if (solverResult.isMechanism) {
    return {
      variables: { safetyFactor: 0 },
      substitution: ['Structure is a mechanism — unstable!'],
      answer: 'SF = 0 — MECHANISM',
      explanation: '⚠️ The structure is a mechanism (it can move freely). Add diagonal braces to every rectangular bay.',
      status: 'failed',
      extra: { reason: solverResult.mechanismReason },
    };
  }

  const memberResults = Object.values(solverResult.members);
  if (memberResults.length === 0) return emptyValues('No member results — solve failed.');

  const govResult = memberResults.reduce((b, r) => r.safetyFactor < b.safetyFactor ? r : b, memberResults[0]);
  const govMember = towerState.members.find(m => m.id === govResult.memberId);
  const mode = govResult.hasBuckled
    ? 'buckling'
    : govResult.isTension
      ? 'tension'
      : 'compression';
  const Mo = solverResult.overturningMoment;
  const Mr = solverResult.resistingMoment;
  const overSF = Mo > 0 ? Mr / Mo : Infinity;

  const globalSF = Math.min(
    govResult.safetyFactor,
    overSF === Infinity ? Infinity : overSF,
  );

  const sfLines = memberResults
    .filter(r => r.safetyFactor < 5)
    .sort((a, b) => a.safetyFactor - b.safetyFactor)
    .slice(0, 3)
    .map(r => `  Member SF = ${r.safetyFactor.toFixed(2)} (${r.isTension ? 'tension' : 'compression'}${r.hasBuckled ? '/buckle' : ''})`);

  return {
    variables: {
      safetyFactor: govResult.safetyFactor,
      overturning: overSF === Infinity ? 999 : overSF,
      globalSF,
    },
    substitution: [
      `SF = Capacity / Demand`,
      ...sfLines,
      `Overturning SF = ${overSF === Infinity ? '∞' : overSF.toFixed(2)}`,
      `Governing SF = ${globalSF === Infinity ? '∞' : globalSF.toFixed(2)} (${mode})`,
    ],
    answer: `Governing SF = ${govResult.safetyFactor.toFixed(2)} in ${mode}`,
    explanation: govResult.safetyFactor >= 1.5
      ? `✅ The tower is safe! The weakest member has a safety factor of ${govResult.safetyFactor.toFixed(2)}, meaning it could handle ${govResult.safetyFactor.toFixed(1)}× the current load. Candy towers need SF ≥ 1.5 for full marks.`
      : govResult.safetyFactor >= 1
        ? `⚠️ Marginal safety — SF ${govResult.safetyFactor.toFixed(2)}. The tower holds but barely. Add candy layers to the governing member or reduce loads.`
        : `❌ Tower fails! SF = ${govResult.safetyFactor.toFixed(2)} — demand exceeds capacity. Reinforce the governing member or change its material.`,
    status: govResult.safetyFactor >= 1.5 ? 'ok' : govResult.safetyFactor >= 1 ? 'warning' : 'failed',
    relatedMemberId: govMember?.id ?? null,
    extra: { mode, memberCount: memberResults.length },
  };
}

// ─── Master compute function ──────────────────────────────────────────────────

export type AllFormulaValues = Record<FormulaId, FormulaComputedValues>;

export function computeAllFormulas(inputs: FormulaInputs): AllFormulaValues {
  return {
    pythag:       computePythag(inputs),
    force:        computeForce(inputs),
    equilibrium:  computeEquilibrium(inputs),
    stress:       computeStress(inputs),
    buckling:     computeBuckling(inputs),
    overturning:  computeOverturning(inputs),
    cost:         computeCost(inputs),
    safetyFactor: computeSafetyFactor(inputs),
  };
}
