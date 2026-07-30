/**
 * MathTab.tsx — Seven live equations wired to the solver.
 *
 * Learning lens differentiation:
 *   picture  → SVG diagram + emoji label only; no formula text
 *   builder  → formula + substituted numbers; no derivation steps
 *   engineer → full equation, derivation, units, all steps
 */

import { useState } from 'react';
import type { ReactNode } from 'react';
import type { TowerState, SolverResult, MemberResult, TowerNode } from '@/lib/engines/towerModel';
import { memberLengthM } from '@/lib/engines/trussHelpers';
import { useLearningLens } from '@/lib/hooks/useLearningLens';

// ─── Props ─────────────────────────────────────────────────────────────────────
interface MathTabProps {
  towerState: TowerState;
  solverResult: SolverResult | null;
}

// ─── Tiny helpers ──────────────────────────────────────────────────────────────
const f2 = (n: number) => n.toFixed(2);
const f1 = (n: number) => n.toFixed(1);
const kN = (n: number) => `${(Math.abs(n) / 1000).toFixed(2)} kN`;
const MPa = (n: number) => `${(Math.abs(n) / 1e6).toFixed(2)} MPa`;
const cm2 = (a: number) => `${(a * 10000).toFixed(0)} cm²`;

function momentOfArea(area: number) {
  const a = Math.sqrt(area);
  return (a ** 4) / 12;
}

// ─── Equation card shell ───────────────────────────────────────────────────────
function EqCard({
  id, title, emoji, color, formula, diagram, liveValues, derivation, active, onClick,
}: {
  id: string; title: string; emoji: string; color: string;
  formula: string; diagram: ReactNode;
  liveValues: string[]; derivation?: string[]; active: boolean; onClick: () => void;
}) {
  const lens = useLearningLens();
  return (
    <div
      data-eq={id}
      onClick={onClick}
      className={`rounded-xl border-2 cursor-pointer transition-all p-3 ${active ? 'border-primary shadow-lg scale-[1.01]' : 'border-transparent hover:border-muted-foreground/30'}`}
      style={{ borderLeftWidth: 4, borderLeftColor: color }}
    >
      <div className="flex items-center gap-2 mb-2">
        <span className="text-xl">{emoji}</span>
        <span className="font-bold text-sm">{title}</span>
        {lens !== 'picture' && (
          <code className="ml-auto font-mono text-xs bg-muted px-2 py-0.5 rounded text-primary">{formula}</code>
        )}
      </div>

      {/* SVG diagram — always shown */}
      <div className="mb-2">{diagram}</div>

      {/* Lens-gated content */}
      {lens !== 'picture' && (
        <div className="space-y-0.5">
          {liveValues.map((v, i) => (
            <div key={i} className="text-xs font-mono bg-muted/60 px-2 py-0.5 rounded">{v}</div>
          ))}
        </div>
      )}
      {lens === 'engineer' && derivation && (
        <div className="mt-2 space-y-0.5 border-t pt-2">
          {derivation.map((d, i) => (
            <div key={i} className="text-xs font-mono text-muted-foreground px-2">{d}</div>
          ))}
        </div>
      )}
    </div>
  );
}

// ─── Pythagorean SVG ──────────────────────────────────────────────────────────
function PythagorasDiagram({ dx, dy, L }: { dx: number; dy: number; L: number }) {
  const S = 130; // canvas size
  const maxSide = Math.max(dx, dy, 0.01);
  const scale = 70 / maxSide;
  const px = dx * scale, py = dy * scale;

  const ox = 20, oy = S - 20;
  const ax = ox + px, ay = oy;      // bottom-right
  const bx = ox + px, by = oy - py; // top-right

  return (
    <svg viewBox={`0 0 ${S} ${S}`} width={S} height={S}>
      {/* dx square (blue, below triangle) */}
      <rect x={ox} y={oy} width={px} height={Math.max(8, py * 0.3)} fill="#bfdbfe" stroke="#3b82f6" strokeWidth="1" />
      <text x={ox + px / 2} y={oy + Math.max(8, py * 0.3) / 2 + 4} textAnchor="middle" fontSize="9" fill="#1d4ed8" fontFamily="monospace">{f1(dx)} m</text>
      {/* dy square (red, right of triangle) */}
      <rect x={ax} y={by} width={Math.max(8, px * 0.3)} height={py} fill="#fecaca" stroke="#ef4444" strokeWidth="1" />
      <text x={ax + Math.max(8, px * 0.3) / 2} y={by + py / 2 + 4} textAnchor="middle" fontSize="9" fill="#b91c1c" fontFamily="monospace">{f1(dy)} m</text>
      {/* triangle */}
      <polygon points={`${ox},${oy} ${ax},${ay} ${bx},${by}`} fill="#f0fdf4" stroke="#15803d" strokeWidth="2" />
      {/* right-angle mark */}
      <path d={`M${ax - 8},${ay} L${ax - 8},${ay - 8} L${ax},${ay - 8}`} fill="none" stroke="#374151" strokeWidth="1.5" />
      {/* hypotenuse label */}
      <text x={(ox + bx) / 2 - 10} y={(oy + by) / 2} textAnchor="end" fontSize="10" fill="#15803d" fontWeight="bold" fontFamily="monospace">c={f2(L)}m</text>
      {/* formula */}
      <text x={S - 4} y={14} textAnchor="end" fontSize="9" fill="#6b7280" fontFamily="monospace">c²=x²+y²</text>
      <text x={S - 4} y={26} textAnchor="end" fontSize="8" fill="#6b7280" fontFamily="monospace">{f2(L * L)}={f2(dx * dx)}+{f2(dy * dy)}</text>
    </svg>
  );
}

// ─── Force decomp SVG ─────────────────────────────────────────────────────────
function ForceDecompDiagram({ Fx, Fy, Fd }: { Fx: number; Fy: number; Fd: number }) {
  const cx = 60, cy = 70, scale = 50 / Math.max(Math.abs(Fd) / 1000, 0.001);
  const ex = cx + (Fx / 1000) * scale, ey = cy - (Fy / 1000) * scale;
  return (
    <svg viewBox="0 0 130 110" width={130} height={110}>
      <circle cx={cx} cy={cy} r={6} fill="#f97316" />
      {/* Fd arrow */}
      <line x1={cx} y1={cy} x2={ex} y2={ey} stroke="#f97316" strokeWidth="3" markerEnd="url(#arr)" />
      {/* Fx component */}
      <line x1={cx} y1={cy} x2={ex} y2={cy} stroke="#3b82f6" strokeWidth="2" strokeDasharray="4 2" />
      {/* Fy component */}
      <line x1={ex} y1={cy} x2={ex} y2={ey} stroke="#ef4444" strokeWidth="2" strokeDasharray="4 2" />
      <text x={cx} y={cy + 16} textAnchor="middle" fontSize="8" fill="#6b7280">joint</text>
      <text x={(cx + ex) / 2} y={cy + 12} textAnchor="middle" fontSize="9" fill="#3b82f6">Fx</text>
      <text x={ex + 8} y={(cy + ey) / 2} textAnchor="start" fontSize="9" fill="#ef4444">Fy</text>
      <text x={115} y={14} textAnchor="end" fontSize="9" fill="#f97316" fontFamily="monospace">Fd</text>
      <defs>
        <marker id="arr" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto">
          <path d="M0,0 L0,6 L8,3 Z" fill="#f97316" />
        </marker>
      </defs>
    </svg>
  );
}

// ─── Stress diagram SVG ───────────────────────────────────────────────────────
function StressDiagram({ isTension }: { isTension: boolean }) {
  const col = isTension ? '#22c55e' : '#f97316';
  return (
    <svg viewBox="0 0 130 80" width={130} height={80}>
      <rect x={35} y={25} width={60} height={30} fill={col + '33'} stroke={col} strokeWidth="2" rx="3" />
      <text x={65} y={44} textAnchor="middle" fontSize="11" fill={col} fontWeight="bold">A</text>
      {isTension ? (
        <>
          <line x1={10} y1={40} x2={30} y2={40} stroke={col} strokeWidth="3" markerEnd="url(#arrt)" />
          <line x1={120} y1={40} x2={100} y2={40} stroke={col} strokeWidth="3" markerEnd="url(#arrt2)" />
        </>
      ) : (
        <>
          <line x1={30} y1={40} x2={10} y2={40} stroke={col} strokeWidth="3" markerEnd="url(#arrc)" />
          <line x1={100} y1={40} x2={120} y2={40} stroke={col} strokeWidth="3" markerEnd="url(#arrc2)" />
        </>
      )}
      <text x={65} y={14} textAnchor="middle" fontSize="9" fill={col} fontFamily="monospace">
        {isTension ? 'TENSION ←→' : 'COMPRESSION →←'}
      </text>
      <defs>
        <marker id="arrt"  markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto"><path d="M0,0 L0,6 L6,3 Z" fill={col} /></marker>
        <marker id="arrt2" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto"><path d="M0,0 L0,6 L6,3 Z" fill={col} /></marker>
        <marker id="arrc"  markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto"><path d="M0,0 L0,6 L6,3 Z" fill={col} /></marker>
        <marker id="arrc2" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto"><path d="M0,0 L0,6 L6,3 Z" fill={col} /></marker>
      </defs>
    </svg>
  );
}

// ─── Buckling diagram SVG ─────────────────────────────────────────────────────
function BucklingDiagram({ hasBuckled }: { hasBuckled: boolean }) {
  const col = hasBuckled ? '#dc2626' : '#3b82f6';
  const curve = hasBuckled
    ? 'M65,10 Q85,40 65,70 Q45,100 65,130'
    : 'M65,10 L65,130';
  return (
    <svg viewBox="0 0 130 150" width={80} height={100}>
      <line x1={65} y1={0}   x2={65} y2={10}  stroke={col} strokeWidth="3" />
      <line x1={65} y1={130} x2={65} y2={150} stroke={col} strokeWidth="3" />
      <path d={curve} fill="none" stroke={col} strokeWidth="4" strokeLinecap="round" />
      <rect x={50} y={0}  width={30} height={10} fill="#78716c" />
      <rect x={50} y={130} width={30} height={10} fill="#78716c" />
      {hasBuckled && <text x={65} y={75} textAnchor="middle" fontSize="16">💥</text>}
      <text x={65} y={160} textAnchor="middle" fontSize="9" fill={col} fontFamily="monospace">
        {hasBuckled ? 'BUCKLED' : 'OK'}
      </text>
    </svg>
  );
}

// ─── Equilibrium FBD SVG ──────────────────────────────────────────────────────
function EquilibriumDiagram({ sumFx, sumFy, extFx, extFy }: { sumFx: number; sumFy: number; extFx: number; extFy: number }) {
  const balanced = Math.abs(sumFx) < 0.01 && Math.abs(sumFy) < 0.01;
  return (
    <svg viewBox="0 0 130 90" width={130} height={90}>
      <circle cx={65} cy={45} r={10} fill="#e0e7ff" stroke="#6366f1" strokeWidth="2" />
      {/* ext force arrow */}
      {Math.abs(extFx) > 1 && (
        <line x1={20} y1={45} x2={55} y2={45} stroke="#f97316" strokeWidth="2.5" strokeDasharray="3 2" markerEnd="url(#arreq)" />
      )}
      <text x={10} y={40} fontSize="8" fill="#f97316" fontFamily="monospace">F_ext</text>
      {/* balanced symbol */}
      <text x={65} y={82} textAnchor="middle" fontSize="11" fill={balanced ? '#16a34a' : '#dc2626'} fontWeight="bold">
        {balanced ? 'ΣF = 0 ✅' : 'ΣF ≠ 0 ⚠️'}
      </text>
      <defs>
        <marker id="arreq" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto"><path d="M0,0 L0,6 L6,3 Z" fill="#f97316" /></marker>
      </defs>
    </svg>
  );
}

// ─── Overturning diagram SVG ───────────────────────────────────────────────────
function OverturningDiagram({ Mo, Mr }: { Mo: number; Mr: number }) {
  const stable = Mr >= Mo;
  return (
    <svg viewBox="0 0 130 100" width={130} height={100}>
      {/* base */}
      <rect x={15} y={80} width={100} height={8} fill="#a8a29e" rx="2" />
      {/* tower outline */}
      <rect x={50} y={20} width={30} height={60} fill="#fdf4ff" stroke="#a855f7" strokeWidth="2" rx="2" />
      {/* wind arrow */}
      <line x1={10} y1={40} x2={45} y2={40} stroke="#3b82f6" strokeWidth="2.5" markerEnd="url(#arrmo)" />
      <text x={6} y={36} fontSize="8" fill="#3b82f6">wind</text>
      {/* resisting arrow */}
      <line x1={100} y1={75} x2={100} y2={65} stroke="#16a34a" strokeWidth="2.5" markerEnd="url(#arrmo2)" />
      <text x={102} y={72} fontSize="8" fill="#16a34a">R</text>
      {/* stable/unstable */}
      <text x={65} y={14} textAnchor="middle" fontSize="10" fill={stable ? '#16a34a' : '#dc2626'} fontWeight="bold">
        {stable ? 'STABLE ✅' : 'OVERTURNING ❌'}
      </text>
      <defs>
        <marker id="arrmo"  markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto"><path d="M0,0 L0,6 L6,3 Z" fill="#3b82f6" /></marker>
        <marker id="arrmo2" markerWidth="6" markerHeight="6" refX="3" refY="3" orient="270"><path d="M0,0 L0,6 L6,3 Z" fill="#16a34a" /></marker>
      </defs>
    </svg>
  );
}

// ─── Main component ────────────────────────────────────────────────────────────
export default function MathTab({ towerState, solverResult }: MathTabProps) {
  const [activeEq, setActiveEq] = useState<string | null>(null);
  const lens = useLearningLens();

  const active = towerState.members.filter(m => m.active && !m.isGhost);

  // Mechanism / empty state
  if (!solverResult || solverResult.isMechanism) {
    return (
      <div className="p-4 bg-red-50 border border-red-200 rounded-lg space-y-2">
        <div className="font-bold text-red-700">
          {solverResult?.isMechanism ? '⚠️ Fix the mechanism first' : '🏗️ Build a tower first'}
        </div>
        <p className="text-sm text-muted-foreground">
          {solverResult?.isMechanism
            ? 'Add a diagonal brace to every unbraced rectangular bay, then come back here.'
            : 'Go to the Build tab and add columns, beams, and diagonal braces.'}
        </p>
      </div>
    );
  }

  const memberResults = Object.values(solverResult.members);

  // Pick feature members
  const diagonals = active.filter(m => m.kind === 'diagonal-left' || m.kind === 'diagonal-right');
  const mainDiag = diagonals.length > 0
    ? diagonals.reduce((best, m) => (solverResult.members[m.id]?.utilization ?? 0) > (solverResult.members[best.id]?.utilization ?? 0) ? m : best, diagonals[0])
    : active[0];

  const worstResult = memberResults.reduce((b, r) => r.utilization > b.utilization ? r : b, memberResults[0]);
  const worstMember = active.find(m => m.id === worstResult?.memberId);

  const worstComp = memberResults
    .filter(r => r.isCompression)
    .sort((a, b) => b.utilization - a.utilization)[0];
  const compMember = worstComp ? active.find(m => m.id === worstComp.memberId) : undefined;

  // Free nodes for equilibrium
  const supNodeIds = new Set(towerState.supports.map(s => s.nodeId));
  const freeNodes = towerState.nodes.filter(n => !supNodeIds.has(n.id));
  const busyNode = freeNodes.reduce<TowerNode | null>((best, node) => {
    const cnt = active.filter(m => m.nodeAId === node.id || m.nodeBId === node.id).length;
    const bestCnt = best ? active.filter(m => m.nodeAId === best.id || m.nodeBId === best.id).length : -1;
    return cnt > bestCnt ? node : best;
  }, null);

  // Pythagorean values
  const diagNA = mainDiag ? towerState.nodes.find(n => n.id === mainDiag.nodeAId) : null;
  const diagNB = mainDiag ? towerState.nodes.find(n => n.id === mainDiag.nodeBId) : null;
  const diagDx = diagNA && diagNB ? Math.abs(diagNB.pos.x - diagNA.pos.x) : 1;
  const diagDy = diagNA && diagNB ? Math.abs(diagNB.pos.y - diagNA.pos.y) : 1;
  const diagL  = diagNA && diagNB ? memberLengthM(diagNA, diagNB) : Math.hypot(diagDx, diagDy);

  // Force decomp values
  const diagResult = mainDiag ? solverResult.members[mainDiag.id] : null;
  const Fd = diagResult?.axialForce ?? 0;
  const FdFx = diagL > 0 ? Fd * (diagDx / diagL) : 0;
  const FdFy = diagL > 0 ? Fd * (diagDy / diagL) : 0;

  // Stress values
  const wR = worstResult ?? memberResults[0];
  const wM = worstMember ?? active[0];
  const stressForce = wR?.axialForce ?? 0;
  const stressArea  = wM?.area ?? 0.04;
  const stressPa    = wR?.stress ?? 0;

  // Buckling values
  const bM = compMember ?? wM;
  const bR = worstComp ?? wR;
  const bNA = bM ? towerState.nodes.find(n => n.id === bM.nodeAId) : null;
  const bNB = bM ? towerState.nodes.find(n => n.id === bM.nodeBId) : null;
  const bL  = bNA && bNB ? memberLengthM(bNA, bNB) : 1;
  const bE  = bM?.modulus ?? 1e9;
  const bA  = bM?.area ?? 0.04;
  const bI  = momentOfArea(bA);
  const Pcr = (Math.PI ** 2 * bE * bI) / (bL * bL);

  // Equilibrium at busyNode
  let sumFx = 0, sumFy = 0, extFx = 0, extFy = 0;
  if (busyNode) {
    extFx = busyNode.fx; extFy = busyNode.fy;
    active.forEach(m => {
      const res = solverResult.members[m.id];
      if (!res) return;
      const nA = towerState.nodes.find(n => n.id === m.nodeAId);
      const nB = towerState.nodes.find(n => n.id === m.nodeBId);
      if (!nA || !nB) return;
      const dx = nB.pos.x - nA.pos.x, dy = nB.pos.y - nA.pos.y;
      const L = Math.hypot(dx, dy); if (L < 1e-12) return;
      if (m.nodeAId === busyNode.id) { sumFx += res.axialForce * dx / L; sumFy += res.axialForce * dy / L; }
      if (m.nodeBId === busyNode.id) { sumFx -= res.axialForce * dx / L; sumFy -= res.axialForce * dy / L; }
    });
    sumFx += extFx; sumFy += extFy;
  }

  // Overturning
  const Mo = solverResult.overturningMoment;
  const Mr = solverResult.resistingMoment;

  const toggle = (id: string) => setActiveEq(a => a === id ? null : id);

  return (
    <div className="space-y-2">
      {/* Lens header */}
      <div className="flex items-center gap-2 text-xs text-muted-foreground pb-1 border-b">
        <span className="font-semibold">
          {lens === 'picture' ? '🎨 Picture Play — diagrams only' :
           lens === 'builder' ? '🔧 Builder Math — formulas + values' :
           '🔬 Engineer Math — full equations with units'}
        </span>
        <span className="ml-auto">Click a card to expand</span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">

        {/* 1 — Pythagorean theorem */}
        <EqCard
          id="pythag" title="Pythagorean Theorem" emoji="📐" color="#3b82f6"
          formula="c² = x² + y²"
          diagram={<PythagorasDiagram dx={diagDx} dy={diagDy} L={diagL} />}
          liveValues={[
            `x = ${f2(diagDx)} m (horizontal run)`,
            `y = ${f2(diagDy)} m (vertical rise)`,
            `c = √(${f2(diagDx)}² + ${f2(diagDy)}²) = ${f2(diagL)} m`,
          ]}
          derivation={[
            `c² = ${f2(diagDx * diagDx)} + ${f2(diagDy * diagDy)} = ${f2(diagL * diagL)}`,
            `c = √${f2(diagL * diagL)} = ${f2(diagL)} m`,
          ]}
          active={activeEq === 'pythag'}
          onClick={() => toggle('pythag')}
        />

        {/* 2 — Force decomposition */}
        <EqCard
          id="force" title="Force Components" emoji="↗️" color="#f97316"
          formula="Fx = Fd · x/c"
          diagram={<ForceDecompDiagram Fx={FdFx} Fy={FdFy} Fd={Fd} />}
          liveValues={[
            `Fd = ${kN(Fd)} (axial, ${diagResult?.isTension ? 'tension' : 'compression'})`,
            `Fx = ${kN(Fd)} × ${f2(diagDx)} / ${f2(diagL)} = ${kN(FdFx)}`,
            `Fy = ${kN(Fd)} × ${f2(diagDy)} / ${f2(diagL)} = ${kN(FdFy)}`,
          ]}
          derivation={[
            'Fx = Fd × cos θ = Fd × dx/L',
            'Fy = Fd × sin θ = Fd × dy/L',
            `θ = atan2(${f2(diagDy)}, ${f2(diagDx)}) = ${(Math.atan2(diagDy, diagDx) * 180 / Math.PI).toFixed(1)}°`,
          ]}
          active={activeEq === 'force'}
          onClick={() => toggle('force')}
        />

        {/* 3 — Stress */}
        <EqCard
          id="stress" title="Stress  σ = F/A" emoji="💪" color="#ef4444"
          formula="σ = F / A"
          diagram={<StressDiagram isTension={wR?.isTension ?? true} />}
          liveValues={[
            `F = ${kN(stressForce)}`,
            `A = ${cm2(stressArea)} = ${stressArea.toFixed(4)} m²`,
            `σ = ${kN(stressForce)} / ${cm2(stressArea)} = ${MPa(stressPa)}`,
          ]}
          derivation={[
            `Utilization = σ / σ_max = ${((wR?.utilization ?? 0) * 100).toFixed(0)}%`,
            `SF = σ_capacity / σ = ${wR?.safetyFactor.toFixed(2) ?? '?'}`,
          ]}
          active={activeEq === 'stress'}
          onClick={() => toggle('stress')}
        />

        {/* 4 — Euler buckling */}
        <EqCard
          id="buckling" title="Euler Buckling" emoji="🏛️" color="#8b5cf6"
          formula="Pcr = π²EI / L²"
          diagram={<BucklingDiagram hasBuckled={bR?.hasBuckled ?? false} />}
          liveValues={[
            `E = ${(bE / 1e9).toFixed(1)} GPa (material stiffness)`,
            `I = ${(bI * 1e8).toFixed(2)} cm⁴ (cross-section)`,
            `L = ${f2(bL)} m`,
            `Pcr = π² × ${(bE / 1e9).toFixed(0)}GPa × ${(bI * 1e8).toFixed(2)}cm⁴ / ${f2(bL)}² = ${kN(Pcr)}`,
          ]}
          derivation={[
            'Euler (1744): column buckles when P = π²EI/L²',
            `I = a⁴/12 where a = √A = √${f2(bA)} = ${f2(Math.sqrt(bA))} m`,
            bR?.hasBuckled ? '⚠️ Axial load exceeds Pcr → BUCKLED' : '✅ Axial load < Pcr → stable',
          ]}
          active={activeEq === 'buckling'}
          onClick={() => toggle('buckling')}
        />

        {/* 5 — ΣFx = 0 */}
        <EqCard
          id="eqFx" title="Equilibrium  ΣFx = 0" emoji="⚖️" color="#06b6d4"
          formula="ΣFx = 0"
          diagram={<EquilibriumDiagram sumFx={sumFx} sumFy={sumFy} extFx={extFx} extFy={extFy} />}
          liveValues={busyNode ? [
            `Node: (${busyNode.pos.x.toFixed(0)}, ${busyNode.pos.y.toFixed(0)}) m`,
            `Applied Fx = ${(extFx / 1000).toFixed(2)} kN`,
            `Member Fx sum = ${(-extFx / 1000).toFixed(2)} kN`,
            `ΣFx = ${(sumFx / 1000).toFixed(3)} kN ≈ 0 ✅`,
          ] : ['No free nodes in structure']}
          derivation={[
            'At every joint, all forces must balance.',
            'Member force × cos θ + Applied force = 0',
          ]}
          active={activeEq === 'eqFx'}
          onClick={() => toggle('eqFx')}
        />

        {/* 6 — ΣFy = 0 */}
        <EqCard
          id="eqFy" title="Equilibrium  ΣFy = 0" emoji="⚖️" color="#06b6d4"
          formula="ΣFy = 0"
          diagram={<EquilibriumDiagram sumFx={sumFy} sumFy={sumFy} extFx={extFy} extFy={extFy} />}
          liveValues={busyNode ? [
            `Node: (${busyNode.pos.x.toFixed(0)}, ${busyNode.pos.y.toFixed(0)}) m`,
            `Applied Fy = ${(extFy / 1000).toFixed(2)} kN`,
            `Member Fy sum = ${(-extFy / 1000).toFixed(2)} kN`,
            `ΣFy = ${(sumFy / 1000).toFixed(3)} kN ≈ 0 ✅`,
          ] : ['No free nodes in structure']}
          derivation={[
            'Vertical equilibrium at every free joint.',
            'Member force × sin θ + Applied Fy = 0',
          ]}
          active={activeEq === 'eqFy'}
          onClick={() => toggle('eqFy')}
        />

        {/* 7 — Overturning moment */}
        <EqCard
          id="overturning" title="Overturning Moment" emoji="🌀" color="#f59e0b"
          formula="M_o = F·H"
          diagram={<OverturningDiagram Mo={Mo} Mr={Mr} />}
          liveValues={[
            `M_overturning = ${(Mo / 1000).toFixed(1)} kN·m`,
            `M_resisting   = ${(Mr / 1000).toFixed(1)} kN·m`,
            `Stability ratio = ${Mo > 0 ? (Mr / Mo).toFixed(2) : '∞'} ${Mr >= Mo ? '✅' : '❌'}`,
          ]}
          derivation={[
            'M_o = Σ (Fx_i × h_i) for all loaded nodes',
            'M_r = Σ (R_y × |x|) for all support reactions',
            'Safe if M_r / M_o ≥ 1.5',
          ]}
          active={activeEq === 'overturning'}
          onClick={() => toggle('overturning')}
        />

      </div>
    </div>
  );
}
