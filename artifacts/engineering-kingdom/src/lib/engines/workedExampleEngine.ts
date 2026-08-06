/**
 * workedExampleEngine.ts — Generates step-by-step worked examples from the
 * current tower state and solver result.
 * Pure TypeScript; no React imports.
 *
 * Supports 9 selectable topics:
 *   1. member-stress      — σ = F/A on the most-loaded member
 *   2. diagonal-length    — Pythagoras: c = √(x² + y²)
 *   3. brace-angle        — θ = atan2(y, x), then component table
 *   4. force-components   — Fx = F·dx/L, Fy = F·dy/L for main diagonal
 *   5. buckling-limit     — Euler Pcr = π²EI/L²
 *   6. support-reaction   — ΣFy=0: total vertical reaction from supports
 *   7. overturning-moment — M_o = ΣF·h vs M_r = ΣR·|x|
 *   8. material-cost      — cost = layers × length × $/m/layer
 *   9. max-safe-load      — max wind = SF × actual wind
 */

import type { TowerState, SolverResult, MemberResult, TowerMember } from './towerModel';
import { memberLengthM } from './trussHelpers';

// ─── Shared types ─────────────────────────────────────────────────────────────

export type WorkedExampleTopic =
  | 'member-stress'
  | 'diagonal-length'
  | 'brace-angle'
  | 'force-components'
  | 'buckling-limit'
  | 'support-reaction'
  | 'overturning-moment'
  | 'material-cost'
  | 'max-safe-load';

export const WORKED_EXAMPLE_TOPICS: Array<{ id: WorkedExampleTopic; label: string; emoji: string }> = [
  { id: 'member-stress',      label: 'Member Stress Check',      emoji: '💪' },
  { id: 'diagonal-length',    label: 'Diagonal Brace Length',     emoji: '📐' },
  { id: 'brace-angle',        label: 'Brace Angle',               emoji: '📏' },
  { id: 'force-components',   label: 'Force Components',          emoji: '↗️' },
  { id: 'buckling-limit',     label: 'Euler Buckling Limit',      emoji: '🏛️' },
  { id: 'support-reaction',   label: 'Support Reactions',         emoji: '🔩' },
  { id: 'overturning-moment', label: 'Overturning Moment',        emoji: '🌀' },
  { id: 'material-cost',      label: 'Member Cost Calculation',   emoji: '💰' },
  { id: 'max-safe-load',      label: 'Maximum Safe Wind Load',    emoji: '🌬️' },
];

export interface WorkedStep {
  label: string;
  emoji: string;
  content: string;
  math?: string;
  result?: string;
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
  | 'member_not_found'
  | 'no_diagonal';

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

function momentOfArea(area: number): number {
  const a = Math.sqrt(area);
  return (a ** 4) / 12;
}

function pickWorstMember(solverResult: SolverResult): MemberResult | null {
  const results = Object.values(solverResult.members);
  if (results.length === 0) return null;
  return results.sort((a, b) => b.utilization - a.utilization)[0];
}

function pickMainDiagonal(state: TowerState, solverResult: SolverResult): TowerMember | null {
  const diagonals = state.members.filter(
    m => m.active && !m.isGhost && (m.kind === 'diagonal-left' || m.kind === 'diagonal-right'),
  );
  if (diagonals.length === 0) return null;
  return diagonals.reduce((best, m) =>
    (solverResult.members[m.id]?.utilization ?? 0) > (solverResult.members[best.id]?.utilization ?? 0)
      ? m : best, diagonals[0]);
}

function guardBasics(state: TowerState, solverResult: SolverResult) {
  if (solverResult.isMechanism) {
    throw new WorkedExampleError(
      'Tower is a mechanism',
      'Your tower is unstable — add a diagonal brace to every rectangular bay in the Build tab.',
      'no_members',
    );
  }
  const activeMembers = state.members.filter(m => m.active && !m.isGhost);
  if (activeMembers.length === 0) {
    throw new WorkedExampleError('No active members',
      'Head to the Build tab and add some columns and diagonal braces.', 'no_members');
  }
  if (activeMembers.length === 1) {
    throw new WorkedExampleError('Single-member tower',
      'Add at least one column and one diagonal brace.', 'single_member');
  }
}

// ─── Topic generators ─────────────────────────────────────────────────────────

function genMemberStress(state: TowerState, solverResult: SolverResult, windForceN: number): WorkedExample {
  guardBasics(state, solverResult);
  const worst = pickWorstMember(solverResult);
  if (!worst) throw new WorkedExampleError('No member results', 'Try adding more members.', 'no_members');

  const allZero = Object.values(solverResult.members).every(r => r.axialForce === 0);
  if (allZero) throw new WorkedExampleError('All zero force',
    'All members are carrying zero force — make sure your tower has diagonal braces and a wind load.', 'all_zero_force');

  const member = state.members.find(m => m.id === worst.memberId);
  if (!member) throw new WorkedExampleError('Member not found', 'Try rebuilding your tower.', 'member_not_found');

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
  const activeCount = state.members.filter(m => m.active && !m.isGhost).length;
  const mLabel = `${kindLabel(member.kind)} (${member.id.slice(0, 6)})`;

  const capacityPa = isComp
    ? Math.min(member.compressiveCapacity / area, worst.bucklingCapacity / area)
    : member.tensileCapacity / area;

  const steps: WorkedStep[] = [
    {
      label: '① Given',
      emoji: '📋',
      content: `Your tower has ${activeCount} active members. Wind load = ${windForceN / 1000} kN applied horizontally.`,
      math: `Wind = ${windForceN / 1000} kN   Members = ${activeCount}`,
    },
    member.kind === 'diagonal-left' || member.kind === 'diagonal-right'
      ? {
          label: '② Brace geometry (Pythagoras)',
          emoji: '📐',
          content: `The brace has horizontal run x = ${fmt(dx)} m, vertical rise y = ${fmt(dy)} m.`,
          math: `c = √(${fmt(dx)}² + ${fmt(dy)}²) = ${fmt(L)} m`,
          result: `L = ${fmt(L)} m`,
          highlight: 'force',
        }
      : {
          label: '② Member length',
          emoji: '📏',
          content: `The ${kindLabel(member.kind)} runs ${fmt(L)} m.`,
          math: `L = ${fmt(L)} m`,
          result: `L = ${fmt(L)} m`,
        },
    {
      label: '③ Axial force (from solver)',
      emoji: '⚡',
      content: `The truss solver found this member carries ${kN(forceN)} in ${isComp ? 'compression (squashed)' : 'tension (stretched)'}.`,
      math: `F = ${kN(forceN)}   (${isComp ? 'compression' : 'tension'})`,
      result: kN(forceN),
      highlight: 'force',
    },
    {
      label: '④ Stress  σ = F / A',
      emoji: '🔬',
      content: `Stress = force ÷ cross-section area. Area = ${m2(area)}.`,
      math: `σ = F / A = ${kN(forceN)} / ${m2(area)} = ${MPa(stressPa)}`,
      result: MPa(stressPa),
      highlight: 'stress',
    },
    {
      label: '⑤ Capacity check',
      emoji: '💪',
      content: `${member.materialId} can take up to ${MPa(capacityPa)} before failing. ${worst.hasBuckled ? '⚠️ Euler buckling governs!' : 'No buckling issue.'}`,
      math: `Strength = ${MPa(capacityPa)}\nStress   = ${MPa(stressPa)}${worst.hasBuckled ? `\n⚠️ Pcr = ${kN(worst.bucklingCapacity)}` : ''}`,
      highlight: worst.hasBuckled ? 'buckling' : 'stress',
    },
    {
      label: '⑥ Safety factor  SF = capacity / demand',
      emoji: '🛡️',
      content: 'Safety Factor = how many times stronger than needed. Engineers need SF ≥ 1.5.',
      math: `SF = ${MPa(capacityPa)} / ${MPa(stressPa)} = ${fmt(sf)}`,
      result: `SF = ${fmt(sf)}`,
      highlight: 'SF',
    },
  ];

  const check = sf >= 2.0 ? 'Very strong — you may be able to thin this member.'
    : sf >= 1.5 ? 'Passes the engineering standard of 1.5 — great work!'
    : sf >= 1.0 ? 'Structurally OK but below 1.5 — add a candy layer!'
    : 'Fails! The member would break under this wind load.';

  steps.push({
    label: '⑦ Reasonableness check',
    emoji: sf >= 1.5 ? '✅' : sf >= 1.0 ? '⚠️' : '❌',
    content: check,
    math: `SF = ${fmt(sf)}  (need ≥ 1.5)`,
    result: sf >= 1.5 ? 'PASSES ✅' : sf >= 1.0 ? 'WARNING ⚠️' : 'FAILS ❌',
    highlight: 'SF',
  });

  const safeOrNot: WorkedExample['safeOrNot'] = sf >= 1.5 ? 'safe' : sf >= 1.0 ? 'warning' : 'failed';
  return {
    title: 'Stress check on the most-loaded member',
    scenario: `A ${windForceN / 1000}-kN wind blows against your ${activeCount}-member Candy Tower. The ${kindLabel(member.kind)} carries the most load — let's check if it's safe.`,
    memberId: member.id,
    memberLabel: mLabel,
    memberKind: member.kind,
    steps,
    finalAnswer: `The ${kindLabel(member.kind)} carries ${kN(forceN)} with a safety factor of ${fmt(sf)}.`,
    safeOrNot,
    safetyMessage: check,
    projectLink: util > 0.8
      ? 'Try adding a candy layer to the highlighted member to increase its safety factor.'
      : 'Your design looks good! Try the Optimize tab to see if you can reduce cost further.',
  };
}

function genDiagonalLength(state: TowerState, solverResult: SolverResult, windForceN: number): WorkedExample {
  guardBasics(state, solverResult);
  const diag = pickMainDiagonal(state, solverResult);
  if (!diag) throw new WorkedExampleError('No diagonal', 'Add a diagonal brace to your tower first.', 'no_diagonal');

  const nA = state.nodes.find(n => n.id === diag.nodeAId)!;
  const nB = state.nodes.find(n => n.id === diag.nodeBId)!;
  const dx = Math.abs(nB.pos.x - nA.pos.x);
  const dy = Math.abs(nB.pos.y - nA.pos.y);
  const L = memberLengthM(nA, nB);
  const mLabel = `${kindLabel(diag.kind)} (${diag.id.slice(0, 6)})`;

  const steps: WorkedStep[] = [
    {
      label: '① What do we want to find?',
      emoji: '🎯',
      content: `The length of the diagonal brace so we can calculate its cost and strength.`,
      math: `Need: c = ? m`,
    },
    {
      label: '② Measure the two legs',
      emoji: '📏',
      content: `Count grid squares: the brace spans ${fmt(dx)} m sideways and ${fmt(dy)} m upward.`,
      math: `x = ${fmt(dx)} m  (horizontal run)\ny = ${fmt(dy)} m  (vertical rise)`,
      result: `x = ${fmt(dx)} m, y = ${fmt(dy)} m`,
    },
    {
      label: '③ Apply Pythagoras',
      emoji: '📐',
      content: `Pythagoras says: the hypotenuse squared equals the sum of the squares of both legs.`,
      math: `c² = x² + y²\nc² = ${fmt(dx)}² + ${fmt(dy)}²\nc² = ${fmt(dx * dx, 3)} + ${fmt(dy * dy, 3)}\nc² = ${fmt(L * L, 3)}`,
      result: `c² = ${fmt(L * L, 3)} m²`,
      highlight: 'force',
    },
    {
      label: '④ Take the square root',
      emoji: '🔢',
      content: `To get c from c², take the square root of both sides.`,
      math: `c = √${fmt(L * L, 3)}\nc = ${fmt(L, 4)} m`,
      result: `c = ${fmt(L)} m`,
    },
    {
      label: '⑤ Check with Pythagoras',
      emoji: '✅',
      content: `Let's verify: does x² + y² really equal c²?`,
      math: `${fmt(dx)}² + ${fmt(dy)}² = ${fmt(dx * dx, 3)} + ${fmt(dy * dy, 3)}\n= ${fmt(L * L, 3)}\n= ${fmt(L)}² ✓`,
      result: 'Verified ✓',
    },
    {
      label: '⑥ Why does length matter?',
      emoji: '💡',
      content: `Longer members cost more and are more prone to buckling under compression. Cost = length × $/metre × layers.`,
      math: `Cost = ${fmt(L)} m × $${diag.costPerMetre}/m × ${diag.layers} layers = $${(L * diag.costPerMetre * diag.layers).toFixed(0)}`,
      result: `$${(L * diag.costPerMetre * diag.layers).toFixed(0)}`,
    },
  ];

  return {
    title: 'Calculate the diagonal brace length using Pythagoras',
    scenario: `Your ${kindLabel(diag.kind)} spans ${fmt(dx)} m across and ${fmt(dy)} m up. How long is it? Pythagoras to the rescue!`,
    memberId: diag.id,
    memberLabel: mLabel,
    memberKind: diag.kind,
    steps,
    finalAnswer: `The diagonal brace is ${fmt(L)} m long (from Pythagoras: c = √(${fmt(dx)}² + ${fmt(dy)}²)).`,
    safeOrNot: 'safe',
    safetyMessage: `A shorter brace costs less and resists buckling better. Your brace is ${fmt(L)} m long.`,
    projectLink: `The cost of this brace is $${(L * diag.costPerMetre * diag.layers).toFixed(0)}. Could you redesign to make it shorter?`,
  };
}

function genBraceAngle(state: TowerState, solverResult: SolverResult, windForceN: number): WorkedExample {
  guardBasics(state, solverResult);
  const diag = pickMainDiagonal(state, solverResult);
  if (!diag) throw new WorkedExampleError('No diagonal', 'Add a diagonal brace to your tower first.', 'no_diagonal');

  const nA = state.nodes.find(n => n.id === diag.nodeAId)!;
  const nB = state.nodes.find(n => n.id === diag.nodeBId)!;
  const dx = Math.abs(nB.pos.x - nA.pos.x);
  const dy = Math.abs(nB.pos.y - nA.pos.y);
  const L = memberLengthM(nA, nB);
  const thetaDeg = (Math.atan2(dy, dx) * 180) / Math.PI;
  const sinTheta = dy / L;
  const cosTheta = dx / L;
  const mLabel = `${kindLabel(diag.kind)} (${diag.id.slice(0, 6)})`;
  const isValid = thetaDeg >= 45 && thetaDeg <= 80;

  const steps: WorkedStep[] = [
    {
      label: '① Set up the triangle',
      emoji: '📐',
      content: `The brace forms a right triangle with horizontal run x = ${fmt(dx)} m and vertical rise y = ${fmt(dy)} m.`,
      math: `x = ${fmt(dx)} m  (adjacent side)\ny = ${fmt(dy)} m  (opposite side)`,
    },
    {
      label: '② Find brace length (Pythagoras first)',
      emoji: '🔢',
      content: `We need the hypotenuse to compute the angle.`,
      math: `L = √(x² + y²) = √(${fmt(dx * dx, 3)} + ${fmt(dy * dy, 3)}) = ${fmt(L)} m`,
      result: `L = ${fmt(L)} m`,
    },
    {
      label: '③ Calculate angle from horizontal (atan2)',
      emoji: '📏',
      content: `The angle θ is measured from the horizontal. We use tan(θ) = opposite / adjacent = y/x.`,
      math: `θ = atan2(y, x)\n  = atan2(${fmt(dy)}, ${fmt(dx)})\n  = ${fmt(thetaDeg, 1)}°`,
      result: `θ = ${fmt(thetaDeg, 1)}°`,
      highlight: 'force',
    },
    {
      label: '④ Check sin and cos',
      emoji: '🔬',
      content: `sin(θ) and cos(θ) give the proportion of force in each direction.`,
      math: `sin θ = y/L = ${fmt(dy)}/${fmt(L)} = ${fmt(sinTheta, 4)}\ncos θ = x/L = ${fmt(dx)}/${fmt(L)} = ${fmt(cosTheta, 4)}\nsin²θ + cos²θ = ${fmt(sinTheta**2 + cosTheta**2, 4)} ≈ 1 ✓`,
      result: `sin = ${fmt(sinTheta, 3)}, cos = ${fmt(cosTheta, 3)}`,
    },
    {
      label: '⑤ Is the angle valid?',
      emoji: isValid ? '✅' : '⚠️',
      content: isValid
        ? `${fmt(thetaDeg, 1)}° is between 45° and 80° — this brace angle efficiently transfers both horizontal and vertical forces.`
        : `${fmt(thetaDeg, 1)}° is outside the 45°–80° range. Angles below 45° make weak, expensive braces; above 80° they barely contribute horizontally.`,
      math: `Required: 45° ≤ θ ≤ 80°\nActual: θ = ${fmt(thetaDeg, 1)}°`,
      result: isValid ? 'Valid ✓' : 'Out of range ⚠️',
    },
    {
      label: '⑥ Apply to force decomposition',
      emoji: '↗️',
      content: `If the brace carries force F, its horizontal and vertical components are F·cos θ and F·sin θ.`,
      math: `Fx = F × cos θ = F × ${fmt(cosTheta, 3)}\nFy = F × sin θ = F × ${fmt(sinTheta, 3)}`,
    },
  ];

  const safeOrNot: WorkedExample['safeOrNot'] = isValid ? 'safe' : 'warning';
  return {
    title: `Brace angle calculation: θ = atan2(y, x)`,
    scenario: `Your ${kindLabel(diag.kind)} rises ${fmt(dy)} m over a ${fmt(dx)} m horizontal span. What angle does it make with the horizontal?`,
    memberId: diag.id,
    memberLabel: mLabel,
    memberKind: diag.kind,
    steps,
    finalAnswer: `The brace makes a ${fmt(thetaDeg, 1)}° angle with the horizontal. ${isValid ? 'This is within the efficient 45°–80° range.' : 'Try adjusting the brace to be between 45° and 80°.'}`,
    safeOrNot,
    safetyMessage: isValid ? 'Good brace angle — efficient force transfer!' : 'Adjust the brace angle to between 45° and 80°.',
    projectLink: `Brace angle affects both cost and strength. A 45°–80° angle is optimal for wind loading.`,
  };
}

function genForceComponents(state: TowerState, solverResult: SolverResult, windForceN: number): WorkedExample {
  guardBasics(state, solverResult);
  const diag = pickMainDiagonal(state, solverResult);
  if (!diag) throw new WorkedExampleError('No diagonal', 'Add a diagonal brace to your tower first.', 'no_diagonal');

  const nA = state.nodes.find(n => n.id === diag.nodeAId)!;
  const nB = state.nodes.find(n => n.id === diag.nodeBId)!;
  const dx = Math.abs(nB.pos.x - nA.pos.x);
  const dy = Math.abs(nB.pos.y - nA.pos.y);
  const L = memberLengthM(nA, nB);
  const diagResult = solverResult.members[diag.id];
  const F = diagResult?.axialForce ?? 0;
  const Fx = L > 0 ? F * (dx / L) : 0;
  const Fy = L > 0 ? F * (dy / L) : 0;
  const mLabel = `${kindLabel(diag.kind)} (${diag.id.slice(0, 6)})`;

  const steps: WorkedStep[] = [
    {
      label: '① The total force in the brace',
      emoji: '⚡',
      content: `The solver computed that this diagonal brace carries ${kN(F)} of ${F < 0 ? 'compressive' : 'tensile'} force along its length.`,
      math: `F = ${kN(F)}  (${diagResult?.isCompression ? 'compression' : 'tension'})`,
      result: kN(F),
      highlight: 'force',
    },
    {
      label: '② Brace geometry',
      emoji: '📐',
      content: `The brace spans ${fmt(dx)} m horizontally and ${fmt(dy)} m vertically. Length = ${fmt(L)} m.`,
      math: `dx = ${fmt(dx)} m\ndy = ${fmt(dy)} m\nL  = ${fmt(L)} m`,
    },
    {
      label: '③ Horizontal component  Fx = F × dx/L',
      emoji: '→',
      content: `The horizontal component tells us how much force this brace contributes to resisting the wind.`,
      math: `Fx = F × (dx/L)\n   = ${kN(F)} × (${fmt(dx)}/${fmt(L)})\n   = ${kN(F)} × ${fmt(dx / L, 4)}\n   = ${kN(Fx)}`,
      result: `Fx = ${kN(Fx)}`,
      highlight: 'force',
    },
    {
      label: '④ Vertical component  Fy = F × dy/L',
      emoji: '↑',
      content: `The vertical component tells us how much force this brace transfers to the supports.`,
      math: `Fy = F × (dy/L)\n   = ${kN(F)} × (${fmt(dy)}/${fmt(L)})\n   = ${kN(F)} × ${fmt(dy / L, 4)}\n   = ${kN(Fy)}`,
      result: `Fy = ${kN(Fy)}`,
      highlight: 'force',
    },
    {
      label: '⑤ Verify: Fx² + Fy² = F²',
      emoji: '✅',
      content: `The Pythagorean theorem confirms our decomposition is correct.`,
      math: `√(Fx² + Fy²) = √(${kN(Fx)}² + ${kN(Fy)}²)\n= ${kN(Math.hypot(Fx, Fy))}\n≈ ${kN(F)} ✓`,
      result: 'Verified ✓',
    },
    {
      label: '⑥ Physical meaning',
      emoji: '🏗️',
      content: `At each joint, all the Fx contributions from connected members must sum to zero (ΣFx=0) to keep the joint in place.`,
      math: `Fx = ${kN(Fx)} →  counteracts wind\nFy = ${kN(Fy)} →  goes to supports`,
    },
  ];

  return {
    title: `Force component decomposition: Fx = F·dx/L`,
    scenario: `The diagonal brace carries ${kN(F)}. Let's split it into the horizontal push and vertical pull that keep your tower in equilibrium.`,
    memberId: diag.id,
    memberLabel: mLabel,
    memberKind: diag.kind,
    steps,
    finalAnswer: `The brace carrying ${kN(F)} provides ${kN(Fx)} horizontally and ${kN(Fy)} vertically.`,
    safeOrNot: (diagResult?.safetyFactor ?? 1) >= 1.5 ? 'safe' : (diagResult?.safetyFactor ?? 1) >= 1 ? 'warning' : 'failed',
    safetyMessage: `Force components determine joint equilibrium — a balanced tower stays standing!`,
    projectLink: `The horizontal component ${kN(Fx)} must balance the applied wind load at that level.`,
  };
}

function genBucklingLimit(state: TowerState, solverResult: SolverResult, windForceN: number): WorkedExample {
  guardBasics(state, solverResult);
  const active = state.members.filter(m => m.active && !m.isGhost);
  const compResults = Object.values(solverResult.members).filter(r => r.isCompression);
  const bR = compResults.sort((a, b) => b.utilization - a.utilization)[0]
    ?? Object.values(solverResult.members)[0];
  const bM = active.find(m => m.id === bR?.memberId) ?? active[0];
  const bNA = state.nodes.find(n => n.id === bM?.nodeAId)!;
  const bNB = state.nodes.find(n => n.id === bM?.nodeBId)!;
  const L = bNA && bNB ? memberLengthM(bNA, bNB) : 1;
  const E = bM?.modulus ?? 1e9;
  const A = bM?.area ?? 0.04;
  const I = momentOfArea(A);
  const Pcr = (Math.PI ** 2 * E * I) / (L * L);
  const F = Math.abs(bR?.axialForce ?? 0);
  const hasBuckled = bR?.hasBuckled ?? false;
  const mLabel = `${kindLabel(bM?.kind ?? 'column')} (${bM?.id?.slice(0, 6) ?? '?'})`;

  const steps: WorkedStep[] = [
    {
      label: '① What is buckling?',
      emoji: '🏛️',
      content: `Buckling is when a slender column suddenly bends sideways under compression, even before the material reaches its strength limit. Euler (1744) found the critical load.`,
      math: `Pcr = π² × E × I / L²`,
    },
    {
      label: '② Material stiffness (E)',
      emoji: '🧱',
      content: `${bM?.materialId ?? 'Material'} has a Young's modulus of E = ${(E / 1e9).toFixed(1)} GPa — how stiff the candy is.`,
      math: `E = ${(E / 1e9).toFixed(1)} GPa = ${E.toExponential(2)} N/m²`,
      result: `E = ${(E / 1e9).toFixed(1)} GPa`,
    },
    {
      label: '③ Second moment of area (I)',
      emoji: '🔲',
      content: `I measures resistance to bending. For a square cross-section with side a: I = a⁴/12.`,
      math: `A = ${m2(A)}\na = √A = ${fmt(Math.sqrt(A), 4)} m\nI = a⁴/12 = ${(I * 1e8).toFixed(2)} cm⁴`,
      result: `I = ${(I * 1e8).toFixed(2)} cm⁴`,
    },
    {
      label: '④ Member length (L)',
      emoji: '📏',
      content: `The longer the member, the more likely it is to buckle. This ${kindLabel(bM?.kind ?? 'column')} is ${fmt(L)} m long.`,
      math: `L = ${fmt(L)} m`,
      result: `L = ${fmt(L)} m`,
    },
    {
      label: '⑤ Euler buckling load (Pcr)',
      emoji: '📐',
      content: `This is the maximum axial load before the member buckles sideways like a ruler.`,
      math: `Pcr = π² × E × I / L²\n    = π² × ${(E / 1e9).toFixed(1)}GPa × ${(I * 1e8).toFixed(2)}cm⁴ / ${fmt(L)}²\n    = ${kN(Pcr)}`,
      result: `Pcr = ${kN(Pcr)}`,
      highlight: 'buckling',
    },
    {
      label: '⑥ Compare to actual force',
      emoji: hasBuckled ? '💥' : '✅',
      content: hasBuckled
        ? `The actual compressive force ${kN(F)} exceeds Pcr = ${kN(Pcr)} — the member has buckled!`
        : `The actual compressive force ${kN(F)} is less than Pcr = ${kN(Pcr)} — safe from buckling.`,
      math: `F = ${kN(F)}\nPcr = ${kN(Pcr)}\n${hasBuckled ? 'F > Pcr ❌ BUCKLED' : 'F < Pcr ✅ Safe'}`,
      result: hasBuckled ? 'BUCKLED ❌' : 'Safe ✅',
      highlight: hasBuckled ? 'buckling' : 'SF',
    },
  ];

  const safeOrNot: WorkedExample['safeOrNot'] = hasBuckled ? 'failed' : F / Pcr > 0.67 ? 'warning' : 'safe';
  return {
    title: `Euler buckling limit: Pcr = π²EI/L²`,
    scenario: `The most-loaded compression member carries ${kN(F)}. Does it buckle like a ruler? Let's find the Euler critical load.`,
    memberId: bM?.id ?? '',
    memberLabel: mLabel,
    memberKind: bM?.kind ?? 'column',
    steps,
    finalAnswer: `Pcr = ${kN(Pcr)}. The member carries ${kN(F)}. ${hasBuckled ? '⚠️ It has buckled — add layers or shorten it!' : '✅ Safe from buckling.'}`,
    safeOrNot,
    safetyMessage: hasBuckled ? 'Shorten the member or add candy layers to prevent buckling.' : 'Buckling is not a problem for this design.',
    projectLink: hasBuckled ? 'Add a candy layer to the highlighted member or shorten it to fix buckling.' : 'Good — no buckling risk. Check the stress safety factor too.',
  };
}

function genSupportReaction(state: TowerState, solverResult: SolverResult, windForceN: number): WorkedExample {
  guardBasics(state, solverResult);
  const supNodeIds = new Set(state.supports.map(s => s.nodeId));
  const supNodes = state.nodes.filter(n => supNodeIds.has(n.id));
  const freeNodes = state.nodes.filter(n => !supNodeIds.has(n.id));
  const totalWindLoad = freeNodes.reduce((s, n) => s + Math.max(0, n.fx), 0);
  const totalVerticalLoad = freeNodes.reduce((s, n) => s + n.fy, 0);
  const reactionFx = solverResult.reactions?.horizontal ?? -totalWindLoad;
  const reactionFy = solverResult.reactions?.vertical ?? -totalVerticalLoad;
  const SF = solverResult.safetyFactor;
  const activeCount = state.members.filter(m => m.active && !m.isGhost).length;

  const steps: WorkedStep[] = [
    {
      label: '① What are support reactions?',
      emoji: '🔩',
      content: `Support reactions are the forces the ground pushes back on the tower to keep it from sliding or tipping. Newton's 3rd Law: action = reaction.`,
    },
    {
      label: '② Count the external loads',
      emoji: '🌬️',
      content: `The wind applies horizontal forces to the free (non-support) nodes of your ${activeCount}-member tower.`,
      math: `Total horizontal wind = ${(totalWindLoad / 1000).toFixed(2)} kN\nApplied at ${freeNodes.filter(n => n.fx > 0).length} node(s)`,
      result: `${(totalWindLoad / 1000).toFixed(2)} kN`,
    },
    {
      label: '③ Horizontal equilibrium  ΣFx = 0',
      emoji: '⚖️',
      content: `For the tower not to slide, the ground must push back with an equal and opposite horizontal force.`,
      math: `ΣFx = 0:\nWind (→) + Support reaction (←) = 0\n${(totalWindLoad / 1000).toFixed(2)} kN + R_horizontal = 0\nR_horizontal = −${(totalWindLoad / 1000).toFixed(2)} kN ←`,
      result: `R_h = ${(totalWindLoad / 1000).toFixed(2)} kN`,
      highlight: 'force',
    },
    {
      label: '④ Vertical equilibrium  ΣFy = 0',
      emoji: '⬆️',
      content: `The weight of the candy tower pushes down; the foundation pushes up. The net result is zero vertical movement.`,
      math: `ΣFy = 0:\nWeight (↓) + Support reaction (↑) = 0\nR_vertical ≈ ${(Math.abs(totalVerticalLoad) / 1000).toFixed(2)} kN ↑`,
      result: `R_v = ${(Math.abs(totalVerticalLoad) / 1000).toFixed(2)} kN`,
    },
    {
      label: '⑤ Overturning check',
      emoji: '🌀',
      content: `The horizontal reaction creates an overturning moment. The support spacing creates a resisting moment.`,
      math: `M_overturning = ${(solverResult.overturningMoment / 1000).toFixed(1)} kN·m\nM_resisting   = ${(solverResult.resistingMoment / 1000).toFixed(1)} kN·m\nStability ratio = ${solverResult.overturningMoment > 0 ? (solverResult.resistingMoment / solverResult.overturningMoment).toFixed(2) : '∞'}`,
      result: solverResult.resistingMoment >= solverResult.overturningMoment ? 'STABLE ✅' : 'UNSTABLE ❌',
      highlight: 'SF',
    },
    {
      label: '⑥ Safety factor from reactions',
      emoji: '🛡️',
      content: `The overall safety factor accounts for both member strength and stability. SF = ${SF.toFixed(2)}.`,
      math: `SF = ${SF.toFixed(2)}  (need ≥ 1.5 for public structures)`,
      result: `SF = ${SF.toFixed(2)}`,
      highlight: 'SF',
    },
  ];

  const safeOrNot: WorkedExample['safeOrNot'] = SF >= 1.5 ? 'safe' : SF >= 1.0 ? 'warning' : 'failed';
  return {
    title: 'Support reactions — how the ground holds the tower',
    scenario: `A ${(totalWindLoad / 1000).toFixed(1)}-kN wind tries to push your tower over. The ground pushes back! Let's find those reactions.`,
    memberId: state.members.find(m => m.active && !m.isGhost)?.id ?? '',
    memberLabel: `Foundation support`,
    memberKind: 'foundation',
    steps,
    finalAnswer: `Horizontal reaction = ${(totalWindLoad / 1000).toFixed(2)} kN ←, Vertical reaction ≈ ${(Math.abs(totalVerticalLoad) / 1000).toFixed(2)} kN ↑. Tower is ${SF >= 1 ? 'stable' : 'unstable'}.`,
    safeOrNot,
    safetyMessage: SF >= 1.5 ? 'Reactions are balanced — great foundation design!' : 'The support reactions suggest the tower needs more stability.',
    projectLink: `Widen your tower base to increase the resisting moment and improve stability.`,
  };
}

function genOverturningMoment(state: TowerState, solverResult: SolverResult, windForceN: number): WorkedExample {
  guardBasics(state, solverResult);
  const supNodeIds = new Set(state.supports.map(s => s.nodeId));
  const freeNodes = state.nodes.filter(n => !supNodeIds.has(n.id));
  const Mo = solverResult.overturningMoment;
  const Mr = solverResult.resistingMoment;
  const momentTerms = freeNodes
    .filter(n => Math.abs(n.fx) > 1)
    .map(n => ({ F: Math.abs(n.fx), h: Math.max(0, n.pos.y), label: `(${n.pos.x.toFixed(0)},${n.pos.y.toFixed(0)})m` }))
    .sort((a, b) => a.h - b.h);
  const totalSumStr = momentTerms.map(t => `${(t.F / 1000).toFixed(1)}kN × ${t.h.toFixed(1)}m`).join(' + ');
  const stable = Mr >= Mo;
  const SF = solverResult.safetyFactor;

  const steps: WorkedStep[] = [
    {
      label: '① What is an overturning moment?',
      emoji: '🌀',
      content: `Wind pushes sideways on your tower. Each gust at height h creates a turning force (moment) M = F × h about the base. Like a see-saw — the higher the force, the bigger the turning effect.`,
      math: `M_o = Σ(F_i × h_i)`,
    },
    {
      label: '② Wind forces at each height',
      emoji: '🌬️',
      content: `Each node at height h receives a portion of the wind load. Higher nodes get more wind (triangular distribution).`,
      math: momentTerms.length > 0
        ? momentTerms.map(t => `  F=${( t.F / 1000).toFixed(1)} kN at h=${t.h.toFixed(1)} m`).join('\n')
        : `  Wind force = ${(windForceN / 1000).toFixed(1)} kN at height H`,
    },
    {
      label: '③ Calculate overturning moment',
      emoji: '⚖️',
      content: `Multiply each force by its height and add them up.`,
      math: `M_o = ${totalSumStr || `${(windForceN / 1000).toFixed(1)}kN × H`}\n    = ${(Mo / 1000).toFixed(2)} kN·m`,
      result: `M_o = ${(Mo / 1000).toFixed(2)} kN·m`,
      highlight: 'force',
    },
    {
      label: '④ Resisting moment from supports',
      emoji: '🔩',
      content: `The support reactions push up at the base. The wider the base, the larger the resisting moment M_r = R × |x|.`,
      math: `M_r = ${(Mr / 1000).toFixed(2)} kN·m`,
      result: `M_r = ${(Mr / 1000).toFixed(2)} kN·m`,
      highlight: 'force',
    },
    {
      label: '⑤ Stability check  M_r / M_o',
      emoji: stable ? '✅' : '❌',
      content: `For the tower to stay upright, the resisting moment must exceed the overturning moment.`,
      math: `Stability ratio = M_r / M_o\n               = ${(Mr / 1000).toFixed(2)} / ${(Mo / 1000).toFixed(2)}\n               = ${Mo > 0 ? (Mr / Mo).toFixed(2) : '∞'}\n${stable ? '✅ Tower stays upright' : '❌ Tower would tip!'}`,
      result: stable ? `Ratio = ${Mo > 0 ? (Mr / Mo).toFixed(2) : '∞'} ✅` : `Ratio = ${Mo > 0 ? (Mr / Mo).toFixed(2) : '0'} ❌`,
      highlight: 'SF',
    },
    {
      label: '⑥ How to improve stability',
      emoji: '💡',
      content: stable
        ? `Your tower resists overturning well. To save material, you could narrow the base slightly, but keep M_r/M_o ≥ 1.5.`
        : `Widen the base (spread the supports further apart) or reduce the tower height to improve overturning resistance.`,
      math: `M_r / M_o ≥ 1.5 for public structures`,
    },
  ];

  const ratio = Mo > 0 ? Mr / Mo : 999;
  const safeOrNot: WorkedExample['safeOrNot'] = ratio >= 1.5 ? 'safe' : ratio >= 1.0 ? 'warning' : 'failed';
  return {
    title: 'Overturning moment: M_o = Σ(F·h)',
    scenario: `Wind tries to tip your tower over by creating an overturning moment at the base. The foundation fights back with a resisting moment. Who wins?`,
    memberId: state.members.find(m => m.active && !m.isGhost)?.id ?? '',
    memberLabel: 'Tower base',
    memberKind: 'foundation',
    steps,
    finalAnswer: `M_overturning = ${(Mo / 1000).toFixed(2)} kN·m vs M_resisting = ${(Mr / 1000).toFixed(2)} kN·m. ${stable ? 'Tower is stable ✅' : 'Tower would tip ❌'}`,
    safeOrNot,
    safetyMessage: stable ? 'Good overturning resistance — widen your base further for extra safety.' : 'Widen the tower base to increase the resisting moment.',
    projectLink: 'A wider base spreads supports further apart, multiplying the resisting moment without adding many members.',
  };
}

function genMaterialCost(state: TowerState, solverResult: SolverResult, windForceN: number): WorkedExample {
  guardBasics(state, solverResult);
  const active = state.members.filter(m => m.active && !m.isGhost);
  const worstResult = pickWorstMember(solverResult);
  const featureMember = active.find(m => m.id === worstResult?.memberId) ?? active[0];
  const nA = state.nodes.find(n => n.id === featureMember.nodeAId)!;
  const nB = state.nodes.find(n => n.id === featureMember.nodeBId)!;
  const L = memberLengthM(nA, nB);
  const memberCost = featureMember.costPerMetre * featureMember.layers * L;
  const totalCost = active.reduce((sum, m) => {
    const mA = state.nodes.find(n => n.id === m.nodeAId);
    const mB = state.nodes.find(n => n.id === m.nodeBId);
    if (!mA || !mB) return sum;
    return sum + m.costPerMetre * m.layers * memberLengthM(mA, mB);
  }, 0);
  const SF = solverResult.safetyFactor;
  const mLabel = `${kindLabel(featureMember.kind)} (${featureMember.id.slice(0, 6)})`;

  const steps: WorkedStep[] = [
    {
      label: '① Cost formula',
      emoji: '💰',
      content: `Each candy member costs: Cost = rate × layers × length. Thicker and longer members cost more.`,
      math: `Cost = $/m/layer × layers × length (m)`,
    },
    {
      label: '② Feature member dimensions',
      emoji: '📏',
      content: `The most-loaded member (${kindLabel(featureMember.kind)}) has length ${fmt(L)} m and ${featureMember.layers} candy layer(s).`,
      math: `Length = ${fmt(L)} m\nLayers = ${featureMember.layers}\nRate   = $${featureMember.costPerMetre}/m/layer`,
    },
    {
      label: '③ Cost of this member',
      emoji: '🧮',
      content: `Multiply rate × layers × length.`,
      math: `Cost = $${featureMember.costPerMetre}/m × ${featureMember.layers} × ${fmt(L)} m\n     = $${memberCost.toFixed(2)}`,
      result: `$${memberCost.toFixed(2)}`,
    },
    {
      label: '④ Total tower cost',
      emoji: '🏗️',
      content: `Add up the cost of all ${active.length} active members.`,
      math: active.slice(0, 5).map(m => {
        const mA = state.nodes.find(n => n.id === m.nodeAId);
        const mB = state.nodes.find(n => n.id === m.nodeBId);
        const mL = mA && mB ? memberLengthM(mA, mB) : 1;
        return `  ${kindLabel(m.kind)}: $${(m.costPerMetre * m.layers * mL).toFixed(1)}`;
      }).join('\n') + (active.length > 5 ? `\n  ... (${active.length - 5} more)` : '')
        + `\nTotal: $${totalCost.toFixed(0)}`,
      result: `$${totalCost.toFixed(0)}`,
      highlight: 'force',
    },
    {
      label: '⑤ Cost vs safety trade-off',
      emoji: '⚖️',
      content: `A higher safety factor usually means more material and higher cost. Finding the minimum-cost design that still passes SF ≥ 1.5 is the engineering challenge.`,
      math: `SF = ${SF.toFixed(2)}\nCost = $${totalCost.toFixed(0)}\nCost per SF unit = $${(totalCost / Math.max(SF, 0.01)).toFixed(0)}`,
    },
    {
      label: '⑥ Optimization goal',
      emoji: '🏆',
      content: `The Optimize tab will suggest removing or thinning members that are overbuilt. Your challenge: beat the computer's cost while keeping SF ≥ 1.5!`,
      math: `Target: minimum cost with SF ≥ 1.5\nYour cost: $${totalCost.toFixed(0)}\nYour SF:   ${SF.toFixed(2)}`,
    },
  ];

  const safeOrNot: WorkedExample['safeOrNot'] = SF >= 1.5 ? 'safe' : SF >= 1.0 ? 'warning' : 'failed';
  return {
    title: 'Material cost: Cost = $/m/layer × layers × length',
    scenario: `Your Candy Tower costs $${totalCost.toFixed(0)} total. Let's break down where every dollar goes and learn how to design cheaper without sacrificing safety.`,
    memberId: featureMember.id,
    memberLabel: mLabel,
    memberKind: featureMember.kind,
    steps,
    finalAnswer: `Tower total cost = $${totalCost.toFixed(0)} with SF = ${SF.toFixed(2)}. The most-loaded member alone costs $${memberCost.toFixed(2)}.`,
    safeOrNot,
    safetyMessage: SF >= 1.5 ? 'Good safety factor! Try the Optimize tab to reduce cost.' : 'Strengthen the tower first (SF ≥ 1.5), then optimize for cost.',
    projectLink: 'Click "Run Optimizer" in the Optimize tab to see where candy can be saved.',
  };
}

function genMaxSafeLoad(state: TowerState, solverResult: SolverResult, windForceN: number): WorkedExample {
  guardBasics(state, solverResult);
  const SF = solverResult.safetyFactor;
  const maxWind = SF > 0 && !solverResult.isMechanism ? windForceN * SF : 0;
  const worstResult = pickWorstMember(solverResult);
  const active = state.members.filter(m => m.active && !m.isGhost);
  const featureMember = active.find(m => m.id === worstResult?.memberId) ?? active[0];
  const mLabel = `${kindLabel(featureMember?.kind ?? 'member')} (${featureMember?.id?.slice(0, 6) ?? '?'})`;
  const safeOrNot: WorkedExample['safeOrNot'] = SF >= 1.5 ? 'safe' : SF >= 1.0 ? 'warning' : 'failed';

  const steps: WorkedStep[] = [
    {
      label: '① Current design and load',
      emoji: '📋',
      content: `Your tower is carrying ${(windForceN / 1000).toFixed(1)} kN of wind right now. The most-loaded member has safety factor SF = ${SF.toFixed(2)}.`,
      math: `Applied wind = ${(windForceN / 1000).toFixed(1)} kN\nSF = ${SF.toFixed(2)}`,
    },
    {
      label: '② What does safety factor mean?',
      emoji: '🛡️',
      content: `SF = capacity / demand. If SF = 2.0, the structure could handle twice the current load before the first member fails.`,
      math: `SF = capacity / demand\n   = ${SF.toFixed(2)}\nMeaning: can hold ${SF.toFixed(2)}× the current load`,
    },
    {
      label: '③ Maximum safe wind load',
      emoji: '🌬️',
      content: `The maximum wind the tower can survive is the current wind multiplied by the safety factor.`,
      math: `Max wind = Applied wind × SF\n         = ${(windForceN / 1000).toFixed(1)} kN × ${SF.toFixed(2)}\n         = ${(maxWind / 1000).toFixed(2)} kN`,
      result: `Max = ${(maxWind / 1000).toFixed(2)} kN`,
      highlight: 'SF',
    },
    {
      label: '④ Which member fails first?',
      emoji: '⚡',
      content: `The most-loaded member (${kindLabel(featureMember?.kind ?? 'member')}) reaches 100% utilization first. Adding wind beyond the maximum causes it to fail.`,
      math: `${kindLabel(featureMember?.kind ?? 'member')}: utilization = ${((worstResult?.utilization ?? 0) * 100).toFixed(0)}%\nAt max wind: utilization = 100%`,
      highlight: 'stress',
    },
    {
      label: '⑤ Interpretation',
      emoji: SF >= 1.5 ? '✅' : SF >= 1.0 ? '⚠️' : '❌',
      content: SF >= 1.5
        ? `Great! Your tower can handle ${(maxWind / 1000).toFixed(1)} kN — ${SF.toFixed(1)}× the applied load.`
        : SF >= 1.0
          ? `Your tower survives ${(windForceN / 1000).toFixed(1)} kN but the margin is thin. Add candy layers to increase capacity.`
          : `The tower is already over capacity! Reduce the load or strengthen members.`,
      math: `Max safe wind = ${(maxWind / 1000).toFixed(2)} kN\nRequired SF ≥ 1.5 for public structures`,
      result: SF >= 1.5 ? 'SAFE ✅' : SF >= 1.0 ? 'MARGINAL ⚠️' : 'FAILED ❌',
      highlight: 'SF',
    },
    {
      label: '⑥ How to increase max load',
      emoji: '💡',
      content: `To handle stronger winds: add candy layers to the most-loaded member, add diagonal braces, or widen the base.`,
      math: `Doubling layers → roughly doubles capacity\nWidening base → increases stability ratio`,
    },
  ];

  return {
    title: `Maximum safe wind load = SF × applied wind`,
    scenario: `Your tower currently faces ${(windForceN / 1000).toFixed(1)} kN of wind with SF = ${SF.toFixed(2)}. What's the maximum wind it can survive?`,
    memberId: featureMember?.id ?? '',
    memberLabel: mLabel,
    memberKind: featureMember?.kind ?? 'column',
    steps,
    finalAnswer: `Maximum safe wind = ${(maxWind / 1000).toFixed(2)} kN (= ${SF.toFixed(2)} × ${(windForceN / 1000).toFixed(1)} kN). First failure at the ${kindLabel(featureMember?.kind ?? 'member')}.`,
    safeOrNot,
    safetyMessage: SF >= 1.5 ? `Your tower can handle ${(maxWind / 1000).toFixed(1)} kN max wind — nicely overbuilt!` : 'Add candy layers to the most-loaded member to increase the maximum safe wind.',
    projectLink: SF >= 1.5 ? 'Try the Optimize tab to see if you can reduce cost while keeping this safety margin.' : 'Add candy layers in the Build tab to increase the maximum safe wind load.',
  };
}

// ─── Main dispatcher ───────────────────────────────────────────────────────────

export function generateWorkedExample(
  state: TowerState,
  solverResult: SolverResult,
  windForceN = 2000,
  topic: WorkedExampleTopic = 'member-stress',
): WorkedExample {
  switch (topic) {
    case 'member-stress':      return genMemberStress(state, solverResult, windForceN);
    case 'diagonal-length':    return genDiagonalLength(state, solverResult, windForceN);
    case 'brace-angle':        return genBraceAngle(state, solverResult, windForceN);
    case 'force-components':   return genForceComponents(state, solverResult, windForceN);
    case 'buckling-limit':     return genBucklingLimit(state, solverResult, windForceN);
    case 'support-reaction':   return genSupportReaction(state, solverResult, windForceN);
    case 'overturning-moment': return genOverturningMoment(state, solverResult, windForceN);
    case 'material-cost':      return genMaterialCost(state, solverResult, windForceN);
    case 'max-safe-load':      return genMaxSafeLoad(state, solverResult, windForceN);
  }
}
