/**
 * workedExampleEngine.ts — Generates a structured worked example from the
 * current tower state and solver result.
 * Pure TypeScript; no React imports.
 */

import type { TowerState, SolverResult, MemberResult, TowerMember } from './towerModel';
import { memberLengthM } from './trussHelpers';

// ─── Types ────────────────────────────────────────────────────────────────────

export interface WorkedStep {
  label: string;      // e.g. "① What do we want to find?"
  emoji: string;
  content: string;    // plain-language description
  math?: string;      // formula or substitution (monospace)
  result?: string;    // bold answer for this step
  highlight?: 'stress' | 'force' | 'SF' | 'buckling';
}

export interface WorkedExample {
  title: string;
  scenario: string;
  memberId: string;
  memberLabel: string;
  memberKind: string;
  steps: WorkedStep[];
  finalAnswer: string;
  safeOrNot: 'safe' | 'warning' | 'failed';
  safetyMessage: string;
  projectLink: string;
}

// ─── Error type ──────────────────────────────────────────────────────────────

export type WorkedExampleErrorCode =
  | 'no_members'
  | 'all_zero_force'
  | 'single_member'
  | 'member_not_found';

export class WorkedExampleError extends Error {
  constructor(
    message: string,
    public readonly hint: string,
    public readonly code: WorkedExampleErrorCode,
  ) {
    super(message);
    this.name = 'WorkedExampleError';
  }
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function fmt(n: number, dp = 2): string { return n.toFixed(dp); }
function kN(n: number): string { return `${fmt(Math.abs(n) / 1000)} kN`; }
function MPa(n: number): string { return `${fmt(Math.abs(n) / 1e6)} MPa`; }
function m2(n: number): string { return `${fmt(n * 10000, 0)} cm²`; }

function kindLabel(kind: string): string {
  const map: Record<string, string> = {
    column: 'column', beam: 'horizontal beam', floor: 'floor beam',
    'diagonal-left': 'diagonal brace /', 'diagonal-right': 'diagonal brace \\',
    foundation: 'foundation beam',
  };
  return map[kind] ?? kind;
}

function pickWorstMember(
  solverResult: SolverResult,
): MemberResult | null {
  const results = Object.values(solverResult.members);
  if (results.length === 0) return null;
  return results.sort((a, b) => b.utilization - a.utilization)[0];
}

// ─── Main generator ───────────────────────────────────────────────────────────

export function generateWorkedExample(
  state: TowerState,
  solverResult: SolverResult,
  windForceN = 2000,
): WorkedExample {
  if (solverResult.isMechanism) {
    throw new WorkedExampleError(
      'Tower is a mechanism',
      'Your tower is unstable — add a diagonal brace to every rectangular bay in the Build tab to fix it.',
      'no_members',
    );
  }

  const activeMembers = state.members.filter(m => m.active && !m.isGhost);
  if (activeMembers.length === 0) {
    throw new WorkedExampleError(
      'No active members',
      'Your tower has no members yet — head to the Build tab and add some columns and diagonal braces.',
      'no_members',
    );
  }
  if (activeMembers.length === 1) {
    throw new WorkedExampleError(
      'Single-member tower',
      'Your tower only has one member. Add at least one column and one diagonal brace to generate a worked example.',
      'single_member',
    );
  }

  const worst = pickWorstMember(solverResult);
  if (!worst) {
    throw new WorkedExampleError(
      'No member results from solver',
      'The solver hasn\'t produced any member results yet — try adding more members or applying a wind load.',
      'no_members',
    );
  }

  const allZero = Object.values(solverResult.members).every(r => r.axialForce === 0);
  if (allZero) {
    throw new WorkedExampleError(
      'All members have zero force',
      'All members are carrying zero force — make sure your tower has diagonal braces and an applied wind load.',
      'all_zero_force',
    );
  }

  const member = state.members.find(m => m.id === worst.memberId);
  if (!member) {
    throw new WorkedExampleError(
      'Most-loaded member not found in tower state',
      'The solver referenced a member that no longer exists — try rebuilding your tower.',
      'member_not_found',
    );
  }

  const nA = state.nodes.find(n => n.id === member.nodeAId);
  const nB = state.nodes.find(n => n.id === member.nodeBId);
  const L = nA && nB ? memberLengthM(nA, nB) : 1;

  const dx = nA && nB ? Math.abs(nB.pos.x - nA.pos.x) : L;
  const dy = nA && nB ? Math.abs(nB.pos.y - nA.pos.y) : 0;

  const forceN = worst.axialForce;
  const isComp = worst.isCompression;
  const stressPa = worst.stress;
  const area = member.area;
  const sf = worst.safetyFactor;
  const util = worst.utilization;

  const mLabel = `${kindLabel(member.kind)} (${member.id.slice(0, 6)})`;
  const activeCount = state.members.filter(m => m.active && !m.isGhost).length;

  const scenario =
    `A ${windForceN / 1000}-kN wind blows against your ${activeCount}-member Candy Tower. ` +
    `The ${kindLabel(member.kind)} carries the most load — let's check if it's safe.`;

  const steps: WorkedStep[] = [];

  // Step 1 — given
  steps.push({
    label: '① Given',
    emoji: '📋',
    content: `Your tower has ${activeCount} active members. Wind load = ${windForceN / 1000} kN applied horizontally, increasing with height.`,
    math: `Wind = ${windForceN / 1000} kN   Members = ${activeCount}`,
  });

  // Step 2 — find brace length if diagonal
  if (member.kind === 'diagonal-left' || member.kind === 'diagonal-right') {
    steps.push({
      label: '② Brace geometry (Pythagoras)',
      emoji: '📐',
      content: `The diagonal brace has horizontal run x = ${fmt(dx)} m and vertical rise y = ${fmt(dy)} m.`,
      math: `c² = x² + y²\n  = ${fmt(dx)}² + ${fmt(dy)}²\n  = ${fmt(dx * dx, 2)} + ${fmt(dy * dy, 2)}\n  = ${fmt(L * L, 2)}\nc = ${fmt(L)} m`,
      result: `Length = ${fmt(L)} m`,
      highlight: 'force',
    });
  } else {
    steps.push({
      label: '② Member length',
      emoji: '📏',
      content: `The ${kindLabel(member.kind)} runs ${fmt(L)} m.`,
      math: `L = ${fmt(L)} m`,
      result: `L = ${fmt(L)} m`,
    });
  }

  // Step 3 — force from solver
  steps.push({
    label: `③ Axial force (from solver)`,
    emoji: '⚡',
    content:
      `The truss solver computed the force in every member. ` +
      `This member carries ${kN(forceN)} in ${isComp ? 'compression (being squashed)' : 'tension (being stretched)'}.`,
    math: `F = ${kN(forceN)}   (${isComp ? 'compression' : 'tension'})`,
    result: kN(forceN),
    highlight: 'force',
  });

  // Step 4 — stress
  steps.push({
    label: '④ Stress  σ = F / A',
    emoji: '🔬',
    content:
      `Stress = force ÷ cross-section area. ` +
      `This member has a ${m2(area)} cross-section.`,
    math:
      `σ = F / A\n  = ${kN(forceN)} / ${m2(area)}\n  = ${MPa(stressPa)}`,
    result: MPa(stressPa),
    highlight: 'stress',
  });

  // Step 5 — capacity comparison
  const capacityPa = isComp
    ? Math.min(member.compressiveCapacity / area, worst.bucklingCapacity / area)
    : member.tensileCapacity / area;

  steps.push({
    label: `⑤ Capacity check`,
    emoji: '💪',
    content:
      `${member.materialId} can take up to ${MPa(capacityPa)} before failing. ` +
      `${worst.hasBuckled ? '⚠️ Euler buckling governs — the member is too slender!' : 'No buckling issue.'}`,
    math:
      `Strength = ${MPa(capacityPa)}\n` +
      `Stress   = ${MPa(stressPa)}\n` +
      (worst.hasBuckled ? `⚠️ Pcr = ${kN(worst.bucklingCapacity)} (Euler buckling)` : ''),
    highlight: worst.hasBuckled ? 'buckling' : 'stress',
  });

  // Step 6 — safety factor
  steps.push({
    label: '⑥ Safety factor  SF = capacity / demand',
    emoji: '🛡️',
    content:
      `Safety Factor = how many times stronger the member is than needed. ` +
      `Engineers need SF ≥ 1.5 for public structures.`,
    math: `SF = ${MPa(capacityPa)} / ${MPa(stressPa)}\n   = ${fmt(sf)}`,
    result: `SF = ${fmt(sf)}`,
    highlight: 'SF',
  });

  // Step 7 — reasonableness check
  const check =
    sf >= 2.0 ? 'Very strong — you may be able to use thinner members.'
    : sf >= 1.5 ? 'Passes the engineering standard of 1.5 — great work!'
    : sf >= 1.0 ? 'Structurally OK but below the recommended 1.5 — add a candy layer!'
    : 'Fails! The member would break under this wind load.';

  steps.push({
    label: '⑦ Reasonableness check',
    emoji: sf >= 1.5 ? '✅' : sf >= 1.0 ? '⚠️' : '❌',
    content: check,
    math: `SF = ${fmt(sf)}  (need ≥ 1.5)`,
    result: sf >= 1.5 ? 'PASSES ✅' : sf >= 1.0 ? 'WARNING ⚠️' : 'FAILS ❌',
    highlight: 'SF',
  });

  const safeOrNot: WorkedExample['safeOrNot'] =
    sf >= 1.5 ? 'safe' : sf >= 1.0 ? 'warning' : 'failed';

  return {
    title: `Stress check on the most-loaded member`,
    scenario,
    memberId: member.id,
    memberLabel: mLabel,
    memberKind: member.kind,
    steps,
    finalAnswer: `The ${kindLabel(member.kind)} carries ${kN(forceN)} with a safety factor of ${fmt(sf)}.`,
    safeOrNot,
    safetyMessage: check,
    projectLink:
      util > 0.8
        ? 'Try adding a candy layer to the highlighted member to increase its safety factor.'
        : 'Your design looks good! Try the Optimize tab to see if you can reduce cost further.',
  };
}
