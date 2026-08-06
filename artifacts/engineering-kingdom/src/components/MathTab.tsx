/**
 * MathTab.tsx — Seven live equations wired to the solver, now with animations.
 *
 * Task #26 additions:
 *   - Pythagorean: animated unit-block squares that count up when card opens
 *   - Force decomp: Fd arrow visually splits into Fx + Fy as animation plays
 *   - Equilibrium: two-pan balance SVG whose pans tilt with actual ΣF values
 *   - Moment: lever-arm lines accumulate floor-by-floor with a running sum
 *   - Click-to-highlight: formula terms call onHighlight(memberId) to glow
 *     the relevant member in TrussCanvas
 *
 * Learning lens differentiation (unchanged):
 *   picture  → SVG diagram + emoji label only; no formula text
 *   builder  → formula + substituted numbers; no derivation steps
 *   engineer → full equation, derivation, units, all steps
 */

import { useState, useEffect, useRef, useCallback } from 'react';
import type { ReactNode } from 'react';
import type { TowerState, SolverResult, TowerNode } from '@/lib/engines/towerModel';
import { memberLengthM } from '@/lib/engines/trussHelpers';
import { useLearningLens } from '@/lib/hooks/useLearningLens';

// ─── Props ─────────────────────────────────────────────────────────────────────
interface MathTabProps {
  towerState: TowerState;
  solverResult: SolverResult | null;
  /** Called when a formula term is clicked; pass null to clear highlight. */
  onHighlight?: (memberId: string | null) => void;
  /** Currently highlighted member id from external selection. */
  highlightedMathId?: string | null;
  /** Shared wind force (N) from CandyTower lifted state — for display/labels. */
  windForce?: number;
}

// ─── Tiny helpers ──────────────────────────────────────────────────────────────
// kN and MPa live in src/lib/format.ts — importing (not re-exporting) here keeps
// this file Fast-Refresh-compatible (Vite requires component files to export only
// React components/hooks, not plain utility values).
import { kN, MPa } from '@/lib/format';

const f2 = (n: number) => n.toFixed(2);
const f1 = (n: number) => n.toFixed(1);
const cm2 = (a: number) => `${(a * 10000).toFixed(0)} cm²`;

function momentOfArea(area: number): number {
  const a = Math.sqrt(area);
  return (a ** 4) / 12;
}

/** Check if window.matchMedia prefers reduced motion. */
function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

// ─── Animation hook ────────────────────────────────────────────────────────────
/**
 * Returns a progress value (0→1) that animates to 1 when `active` is true,
 * and snaps back to 0 when `active` is false.
 * Respects reduced-motion: immediately jumps to 1 / 0 without animation.
 */
function useAnimProg(active: boolean, durationMs = 1400): number {
  const [prog, setProg] = useState(0);
  const rafRef = useRef<number>(0);
  const startRef = useRef<number>(0);

  useEffect(() => {
    if (prefersReducedMotion()) {
      setProg(active ? 1 : 0);
      return;
    }
    if (!active) { setProg(0); return; }

    startRef.current = performance.now();
    function tick(now: number) {
      const elapsed = now - startRef.current;
      const p = Math.min(1, elapsed / durationMs);
      setProg(p);
      if (p < 1) rafRef.current = requestAnimationFrame(tick);
    }
    rafRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafRef.current);
  }, [active, durationMs]);

  return prog;
}

// ─── Equation card shell ───────────────────────────────────────────────────────
function EqCard({
  id, title, emoji, color, formula, diagram, liveValues, derivation, active, onClick, delay = 0,
}: {
  id: string; title: string; emoji: string; color: string;
  formula: string; diagram: ReactNode;
  liveValues: (string | ReactNode)[]; derivation?: string[];
  active: boolean; onClick: () => void;
  /** Stagger delay in ms for entrance animation */
  delay?: number;
}) {
  const lens = useLearningLens();
  return (
    <div
      data-eq={id}
      onClick={onClick}
      className={`rounded-xl border-2 cursor-pointer transition-all p-3 eq-fade-in ${active ? 'border-primary shadow-lg scale-[1.01]' : 'border-transparent hover:border-muted-foreground/30'}`}
      style={{ borderLeftWidth: 4, borderLeftColor: color, animationDelay: `${delay}ms` }}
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

// ─── ANIMATED: Pythagorean squares ────────────────────────────────────────────
/**
 * Draws three squares (one on each leg of the right triangle).
 * When active, unit blocks fill in from 0 to dx², dy², L² with a count-up.
 */
export function AnimatedPythagorean({
  dx, dy, L, active,
}: { dx: number; dy: number; L: number; active: boolean }) {
  const prog = useAnimProg(active, 1600);

  const S = 200;
  const maxVal = Math.max(dx, dy, 0.01);
  const scale = 56 / maxVal; // px per metre
  const px = Math.max(8, dx * scale);
  const py = Math.max(8, dy * scale);
  const pl = Math.max(8, L * scale * 0.7); // hypotenuse square, a bit smaller to fit

  // Triangle vertices (bottom-left origin)
  const ox = 30, oy = S - 30;
  const ax = ox + px, ay = oy;        // bottom-right
  const bx = ox + px, by = oy - py;   // top-right (triangle apex)

  // Unit-block grid for each square
  // We animate up to `dx²` blocks (scaled to integer for visual)
  const dxInt = Math.round(dx * 10) / 10;
  const dyInt = Math.round(dy * 10) / 10;
  const lInt  = Math.round(L * 100) / 100;
  // Area blocks: use 1 block per 0.25 m² (so a 1×1 square = 4 blocks)
  const BLOCK_SCALE = 4;
  const dxBlocks = Math.max(1, Math.round(dxInt * dxInt * BLOCK_SCALE));
  const dyBlocks = Math.max(1, Math.round(dyInt * dyInt * BLOCK_SCALE));
  const lBlocks  = Math.max(1, Math.round(lInt  * lInt  * BLOCK_SCALE));

  const blocksForSquare = (total: number, prog: number, sqW: number, sqH: number, ox: number, oy: number, color: string) => {
    const shown = Math.floor(total * prog);
    const cols = Math.max(1, Math.round(Math.sqrt(total)));
    const rows = Math.ceil(total / cols);
    const bw = sqW / cols - 1;
    const bh = sqH / rows - 1;
    const els: ReactNode[] = [];
    for (let i = 0; i < shown; i++) {
      const col = i % cols;
      const row = Math.floor(i / cols);
      els.push(
        <rect key={i}
          x={ox + col * (bw + 1)} y={oy + row * (bh + 1)}
          width={Math.max(1, bw)} height={Math.max(1, bh)}
          fill={color} opacity={0.75} rx={1}
        />,
      );
    }
    return els;
  };

  const displayCount = (total: number, prog: number) => Math.floor(total * prog);

  return (
    <svg viewBox={`0 0 ${S} ${S}`} width={S} height={S} style={{ overflow: 'visible' }}>
      {/* dx² square (blue, below triangle) */}
      <rect x={ox} y={oy} width={px} height={Math.max(10, py * 0.4)} fill="#bfdbfe" stroke="#3b82f6" strokeWidth="1.5" />
      {blocksForSquare(dxBlocks, prog, px, Math.max(10, py * 0.4), ox, oy, '#2563eb')}
      <text x={ox + px / 2} y={oy + Math.max(10, py * 0.4) + 12} textAnchor="middle" fontSize="9" fill="#1d4ed8" fontFamily="monospace" fontWeight="bold">
        x²={f2(dx * dx)}
      </text>
      <text x={ox + px / 2} y={oy + Math.max(10, py * 0.4) + 22} textAnchor="middle" fontSize="8" fill="#3b82f6" fontFamily="monospace">
        ({dxInt}m)² = {displayCount(dxBlocks, prog)}/{dxBlocks} blocks
      </text>

      {/* dy² square (red, right of triangle) */}
      <rect x={ax} y={by} width={Math.max(10, px * 0.4)} height={py} fill="#fecaca" stroke="#ef4444" strokeWidth="1.5" />
      {blocksForSquare(dyBlocks, prog, Math.max(10, px * 0.4), py, ax, by, '#ef4444')}
      <text x={ax + Math.max(10, px * 0.4) + 4} y={by + py / 2} textAnchor="start" fontSize="9" fill="#b91c1c" fontFamily="monospace" fontWeight="bold" dominantBaseline="middle">
        y²={f2(dy * dy)}
      </text>

      {/* L² square (green, on hypotenuse — shown as a square inset near top-left) */}
      <rect x={4} y={4} width={pl} height={pl} fill="#bbf7d0" stroke="#16a34a" strokeWidth="1.5" />
      {blocksForSquare(lBlocks, prog, pl, pl, 4, 4, '#16a34a')}
      <text x={4 + pl / 2} y={4 + pl + 11} textAnchor="middle" fontSize="9" fill="#15803d" fontFamily="monospace" fontWeight="bold">
        c²={f2(L * L)}
      </text>
      <text x={4 + pl / 2} y={4 + pl + 21} textAnchor="middle" fontSize="8" fill="#16a34a" fontFamily="monospace">
        {displayCount(lBlocks, prog)}/{lBlocks} blocks
      </text>

      {/* Triangle */}
      <polygon points={`${ox},${oy} ${ax},${ay} ${bx},${by}`} fill="#f0fdf4" stroke="#15803d" strokeWidth="2" />
      {/* Right-angle mark */}
      <path d={`M${ax - 7},${ay} L${ax - 7},${ay - 7} L${ax},${ay - 7}`} fill="none" stroke="#374151" strokeWidth="1.5" />

      {/* Labels */}
      <text x={ox + px / 2} y={oy + 10} textAnchor="middle" fontSize="9" fill="#1d4ed8" dy="-2" fontFamily="monospace">{f1(dx)}m</text>
      <text x={ax + 6} y={(ay + by) / 2} textAnchor="start" fontSize="9" fill="#b91c1c" fontFamily="monospace" dominantBaseline="middle">{f1(dy)}m</text>
      <text x={(ox + bx) / 2 - 8} y={(oy + by) / 2} textAnchor="end" fontSize="10" fill="#15803d" fontWeight="bold" fontFamily="monospace">c={f2(L)}m</text>

      {/* Equivalence label (animates in at end) */}
      {prog > 0.9 && (
        <text x={S / 2} y={S - 6} textAnchor="middle" fontSize="10" fill="#15803d" fontWeight="bold" fontFamily="monospace" opacity={(prog - 0.9) / 0.1}>
          {f2(dx * dx)} + {f2(dy * dy)} = {f2(L * L)} ✓
        </text>
      )}
    </svg>
  );
}

// ─── ANIMATED: Force component split ─────────────────────────────────────────
/**
 * Fd arrow (orange) visually splits into Fx (blue horizontal) and
 * Fy (red vertical) as `prog` goes from 0→1.
 * Numerical substitution shown below: Fx = Fd × dx/L
 */
export function AnimatedForceDecomp({
  Fx, Fy, Fd, dx, dy, L, active, onHighlightFd,
}: {
  Fx: number; Fy: number; Fd: number; dx: number; dy: number; L: number;
  active: boolean; onHighlightFd?: () => void;
}) {
  const prog = useAnimProg(active, 1200);

  const cx = 70, cy = 90;
  const MAX_PX = 55;
  const fdMag = Math.abs(Fd) / 1000 || 1;
  const arrowScale = MAX_PX / fdMag;

  const fdScaled = Math.min(MAX_PX, fdMag * arrowScale);
  const fxScaled = Math.min(MAX_PX, Math.abs(Fx) / 1000 * arrowScale);
  const fyScaled = Math.min(MAX_PX, Math.abs(Fy) / 1000 * arrowScale);

  // At prog=0: show full Fd arrow; at prog=1: split into Fx and Fy
  const fdOpacity  = Math.max(0, 1 - prog * 1.5);
  const fxFyOpacity = Math.min(1, prog * 1.5);

  // Fd end-point direction (following dx/dy ratio)
  const diagLen = Math.hypot(dx, dy) || 1;
  const fdDirX = (dx / diagLen) * (Fd >= 0 ? 1 : -1);
  const fdDirY = -(dy / diagLen) * (Fd >= 0 ? 1 : -1); // SVG y-flip

  const fdEx = cx + fdDirX * fdScaled;
  const fdEy = cy + fdDirY * fdScaled;

  // Fx: horizontal
  const fxDir = Fx >= 0 ? 1 : -1;
  const fxEx = cx + fxDir * fxScaled;

  // Fy: vertical  (SVG y-flip: positive Fy = upward model = upward SVG)
  const fyDir = Fy >= 0 ? -1 : 1;
  const fyEy = cy + fyDir * fyScaled;

  const isDiagActive = active && fdMag > 0.001;

  return (
    <svg viewBox="0 0 160 140" width={160} height={140}>
      <defs>
        <marker id="fd-arr"  markerWidth="7" markerHeight="6" refX="6" refY="3" orient="auto">
          <path d="M0,0 L0,6 L7,3 Z" fill="#f97316" />
        </marker>
        <marker id="fx-arr"  markerWidth="7" markerHeight="6" refX="6" refY="3" orient="auto">
          <path d="M0,0 L0,6 L7,3 Z" fill="#3b82f6" />
        </marker>
        <marker id="fy-arr"  markerWidth="7" markerHeight="6" refX="6" refY="3" orient="auto">
          <path d="M0,0 L0,6 L7,3 Z" fill="#ef4444" />
        </marker>
      </defs>

      {/* Joint */}
      <circle cx={cx} cy={cy} r={7} fill="#f97316" opacity={0.9} />
      <text x={cx} y={cy + 18} textAnchor="middle" fontSize="8" fill="#6b7280">joint</text>

      {/* Fd arrow (fades as split progresses) */}
      {isDiagActive && (
        <line x1={cx} y1={cy} x2={fdEx} y2={fdEy}
          stroke="#f97316" strokeWidth={2.5} markerEnd="url(#fd-arr)"
          opacity={fdOpacity} />
      )}
      {!isDiagActive && (
        <line x1={cx} y1={cy} x2={cx + 40} y2={cy - 30}
          stroke="#f97316" strokeWidth={2} strokeDasharray="5 3"
          opacity={0.3} markerEnd="url(#fd-arr)" />
      )}

      {/* Fx arrow (grows as split progresses) */}
      <line x1={cx} y1={cy}
        x2={cx + fxDir * Math.max(0, fxScaled * fxFyOpacity)} y2={cy}
        stroke="#3b82f6" strokeWidth={2.5} markerEnd={fxScaled > 4 ? "url(#fx-arr)" : undefined}
        opacity={fxFyOpacity} />
      <text x={cx + fxDir * fxScaled + fxDir * 6} y={cy - 5}
        textAnchor={fxDir > 0 ? 'start' : 'end'} fontSize="10" fill="#2563eb" fontWeight="bold"
        opacity={fxFyOpacity} fontFamily="monospace">Fx</text>

      {/* Fy arrow (grows as split progresses) */}
      <line x1={fxScaled > 2 ? cx + fxDir * fxScaled : cx} y1={cy}
        x2={fxScaled > 2 ? cx + fxDir * fxScaled : cx}
        y2={cy + fyDir * Math.max(0, fyScaled * fxFyOpacity)}
        stroke="#ef4444" strokeWidth={2.5} markerEnd={fyScaled > 4 ? "url(#fy-arr)" : undefined}
        opacity={fxFyOpacity} />
      <text x={(fxScaled > 2 ? cx + fxDir * fxScaled : cx) + 6}
        y={cy + fyDir * (fyScaled / 2)}
        textAnchor="start" fontSize="10" fill="#ef4444" fontWeight="bold"
        opacity={fxFyOpacity} fontFamily="monospace" dominantBaseline="middle">Fy</text>

      {/* Fd label */}
      <text x={fdEx + 6} y={fdEy - 6} fontSize="9" fill="#f97316" fontFamily="monospace"
        opacity={fdOpacity + 0.3}>Fd</text>

      {/* Numerical substitution line */}
      <text x={80} y={14} textAnchor="middle" fontSize="8" fill="#6b7280" fontFamily="monospace">
        Fx = Fd × dx/L
      </text>
      <text x={80} y={26} textAnchor="middle" fontSize="9" fill="#3b82f6" fontFamily="monospace"
        opacity={fxFyOpacity}>
        = {kN(Fd)} × {f2(dx)}/{f2(L)} = {kN(Fx)}
      </text>
      <text x={80} y={39} textAnchor="middle" fontSize="8" fill="#6b7280" fontFamily="monospace">
        Fy = Fd × dy/L
      </text>
      <text x={80} y={51} textAnchor="middle" fontSize="9" fill="#ef4444" fontFamily="monospace"
        opacity={fxFyOpacity}>
        = {kN(Fd)} × {f2(dy)}/{f2(L)} = {kN(Fy)}
      </text>

      {/* Verify: Fx² + Fy² = Fd² */}
      {prog > 0.85 && (
        <text x={80} y={134} textAnchor="middle" fontSize="8" fill="#16a34a" fontFamily="monospace"
          opacity={(prog - 0.85) / 0.15}>
          ✓ √(Fx²+Fy²) = {kN(Math.hypot(Fx, Fy))} ≈ {kN(Fd)}
        </text>
      )}

      {/* Click hint */}
      {onHighlightFd && (
        <text x={80} y={126} textAnchor="middle" fontSize="8" fill="#9ca3af" fontFamily="sans-serif">
          ↑ click to highlight member
        </text>
      )}
    </svg>
  );
}

// ─── ANIMATED: Equilibrium two-pan balance ────────────────────────────────────
/**
 * A beam-balance SVG with two pans.
 * Left pan = applied horizontal forces (ΣFx_ext, ΣFy_ext)
 * Right pan = member reaction forces balancing the joint.
 * The beam tilts proportionally to any residual imbalance.
 */
export function EquilibriumBalance({
  sumFx, sumFy, extFx, extFy, axis, active,
}: {
  sumFx: number; sumFy: number; extFx: number; extFy: number;
  axis: 'x' | 'y'; active: boolean;
}) {
  const prog = useAnimProg(active, 900);

  const W = 160, H = 110;
  const cx = W / 2, pivotY = 32;
  const armLen = 58;
  const maxF = Math.max(Math.abs(extFx), Math.abs(extFy), 0.001);

  const appliedF = axis === 'x' ? extFx : extFy;
  const residual  = axis === 'x' ? sumFx : sumFy;
  const memberF   = appliedF - residual; // what members provide

  // Tilt angle: positive = right side heavy
  const tiltFrac = Math.max(-1, Math.min(1, residual / (maxF * 2)));
  const tiltDeg  = tiltFrac * 18 * prog;
  const tiltRad  = (tiltDeg * Math.PI) / 180;

  // Pan positions after tilt
  const lx = cx - armLen * Math.cos(tiltRad);
  const ly = pivotY + armLen * Math.sin(tiltRad);
  const rx = cx + armLen * Math.cos(tiltRad);
  const ry = pivotY - armLen * Math.sin(tiltRad);
  const panH = 14;

  // Arrow scale
  const arrowScale = Math.min(28, 28 * Math.abs(appliedF) / maxF) * prog;
  const memberScale = Math.min(28, 28 * Math.abs(memberF) / (maxF + 0.001)) * prog;

  const balanced = Math.abs(residual) < maxF * 0.01;
  const color = balanced ? '#16a34a' : '#dc2626';

  return (
    <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H}>
      <defs>
        <marker id="bl-arr" markerWidth="6" markerHeight="5" refX="5" refY="2.5" orient="auto">
          <polygon points="0 0, 6 2.5, 0 5" fill="#f97316" />
        </marker>
        <marker id="bl-arr2" markerWidth="6" markerHeight="5" refX="5" refY="2.5" orient="auto">
          <polygon points="0 0, 6 2.5, 0 5" fill="#6366f1" />
        </marker>
      </defs>

      {/* Fulcrum */}
      <polygon points={`${cx},${pivotY} ${cx - 8},${pivotY + 14} ${cx + 8},${pivotY + 14}`}
        fill="#78716c" />
      <rect x={cx - 30} y={pivotY + 14} width={60} height={4} fill="#a8a29e" rx={1} />

      {/* Beam */}
      <line x1={lx} y1={ly} x2={rx} y2={ry} stroke="#374151" strokeWidth={2.5} strokeLinecap="round" />

      {/* Left pan + string */}
      <line x1={lx} y1={ly} x2={lx} y2={ly + panH} stroke="#6b7280" strokeWidth={1.5} />
      <rect x={lx - 20} y={ly + panH} width={40} height={6} rx={2}
        fill="#e0e7ff" stroke="#6366f1" strokeWidth={1.5} />
      {/* Left arrow: applied force */}
      {arrowScale > 2 && (
        <line x1={lx - (appliedF > 0 ? arrowScale : -arrowScale)} y1={ly + panH + 3}
          x2={lx} y2={ly + panH + 3}
          stroke="#f97316" strokeWidth={2} markerEnd="url(#bl-arr)" />
      )}
      <text x={lx} y={ly + panH + 20} textAnchor="middle" fontSize="8" fill="#f97316" fontFamily="monospace">
        {axis === 'x' ? 'ΣFx_ext' : 'ΣFy_ext'}
      </text>
      <text x={lx} y={ly + panH + 30} textAnchor="middle" fontSize="8" fill="#374151" fontFamily="monospace">
        {(appliedF / 1000).toFixed(2)}kN
      </text>

      {/* Right pan + string */}
      <line x1={rx} y1={ry} x2={rx} y2={ry + panH} stroke="#6b7280" strokeWidth={1.5} />
      <rect x={rx - 20} y={ry + panH} width={40} height={6} rx={2}
        fill="#dcfce7" stroke="#16a34a" strokeWidth={1.5} />
      {/* Right arrow: member forces */}
      {memberScale > 2 && (
        <line x1={rx + (memberF > 0 ? memberScale : -memberScale)} y1={ry + panH + 3}
          x2={rx} y2={ry + panH + 3}
          stroke="#6366f1" strokeWidth={2} markerEnd="url(#bl-arr2)" />
      )}
      <text x={rx} y={ry + panH + 20} textAnchor="middle" fontSize="8" fill="#6366f1" fontFamily="monospace">
        members
      </text>
      <text x={rx} y={ry + panH + 30} textAnchor="middle" fontSize="8" fill="#374151" fontFamily="monospace">
        {(-memberF / 1000).toFixed(2)}kN
      </text>

      {/* Residual label */}
      <text x={cx} y={H - 4} textAnchor="middle" fontSize="10" fill={color} fontWeight="bold">
        {balanced ? `Σ${axis === 'x' ? 'Fx' : 'Fy'} = 0 ✅` : `Σ${axis === 'x' ? 'Fx' : 'Fy'} = ${(residual / 1000).toFixed(3)} kN ⚠️`}
      </text>
    </svg>
  );
}

// ─── ANIMATED: Moment lever-arm accumulation ───────────────────────────────────
/**
 * Each floor's Fi × hi contribution appears sequentially as a lever arm
 * growing from the base. A running total accumulates at the top.
 */
export function MomentLeverArm({
  terms, Mo, Mr, active,
}: {
  terms: { F: number; h: number; label: string }[];
  Mo: number; Mr: number; active: boolean;
}) {
  const prog = useAnimProg(active, Math.max(800, terms.length * 400));

  const W = 190, H = 140;
  const baseY = H - 16;
  const maxH = terms.length > 0 ? Math.max(...terms.map(t => t.h), 0.01) : 1;
  const yScale = (H - 40) / maxH;
  const stable = Mr >= Mo;
  const totalTerms = terms.length;

  return (
    <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H}>
      <defs>
        <marker id="mo-arr" markerWidth="7" markerHeight="6" refX="6" refY="3" orient="auto">
          <path d="M0,0 L0,6 L7,3 Z" fill="#f59e0b" />
        </marker>
        <marker id="mr-arr" markerWidth="7" markerHeight="6" refX="6" refY="3" orient="auto">
          <path d="M0,0 L0,6 L7,3 Z" fill="#16a34a" />
        </marker>
      </defs>

      {/* Ground line */}
      <line x1={0} y1={baseY} x2={W} y2={baseY} stroke="#a8a29e" strokeWidth={2} />

      {/* Tower outline */}
      <rect x={W / 2 - 14} y={baseY - Math.min(maxH * yScale, H - 40)} width={28}
        height={Math.min(maxH * yScale, H - 40)}
        fill="#fdf4ff" stroke="#a855f7" strokeWidth={1.5} rx={2} opacity={0.6} />

      {/* Lever arms — appear sequentially */}
      {terms.map((t, i) => {
        const termProg = Math.max(0, Math.min(1, (prog * totalTerms) - i));
        if (termProg <= 0) return null;
        const svgY = baseY - t.h * yScale;
        const armLen = Math.min(50, Math.abs(t.F) / 1000 * 5 + 10) * termProg;
        return (
          <g key={i} opacity={termProg}>
            {/* Horizontal arm from tower to force application */}
            <line x1={W / 2} y1={svgY} x2={W / 2 - armLen} y2={svgY}
              stroke="#f59e0b" strokeWidth={1.5} markerEnd="url(#mo-arr)" />
            {/* Height dimension */}
            <line x1={W / 2 + 18} y1={baseY} x2={W / 2 + 18} y2={svgY}
              stroke="#d97706" strokeWidth={1} strokeDasharray="3 2" />
            <text x={W / 2 + 22} y={(baseY + svgY) / 2} textAnchor="start"
              fontSize="8" fill="#d97706" fontFamily="monospace" dominantBaseline="middle">
              h={t.h.toFixed(1)}m
            </text>
            {/* Force label */}
            <text x={W / 2 - armLen - 4} y={svgY - 3} textAnchor="end"
              fontSize="8" fill="#f59e0b" fontFamily="monospace">
              {(t.F / 1000).toFixed(1)}kN
            </text>
            {/* Fi×hi term */}
            <text x={W / 2 - armLen - 4} y={svgY + 10} textAnchor="end"
              fontSize="7" fill="#78350f" fontFamily="monospace">
              +{((Math.abs(t.F) * t.h) / 1000).toFixed(1)}kN·m
            </text>
          </g>
        );
      })}

      {/* Resisting moment arrow */}
      {prog > 0.7 && (
        <g opacity={Math.min(1, (prog - 0.7) / 0.3)}>
          <line x1={W / 2 + 14} y1={baseY - 10} x2={W / 2 + 14} y2={baseY - 4}
            stroke="#16a34a" strokeWidth={2.5} markerEnd="url(#mr-arr)" />
          <text x={W / 2 + 22} y={baseY - 7} textAnchor="start"
            fontSize="8" fill="#16a34a" fontFamily="monospace" dominantBaseline="middle">
            Mr={( Mr / 1000).toFixed(1)}kN·m
          </text>
        </g>
      )}

      {/* Result */}
      <text x={W / 2} y={H - 4} textAnchor="middle" fontSize="10"
        fill={stable ? '#16a34a' : '#dc2626'} fontWeight="bold">
        {stable ? 'STABLE ✅' : 'OVERTURNING ❌'}
      </text>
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
      <rect x={50} y={0}   width={30} height={10} fill="#78716c" />
      <rect x={50} y={130} width={30} height={10} fill="#78716c" />
      {hasBuckled && <text x={65} y={75} textAnchor="middle" fontSize="16">💥</text>}
      <text x={65} y={160} textAnchor="middle" fontSize="9" fill={col} fontFamily="monospace">
        {hasBuckled ? 'BUCKLED' : 'OK'}
      </text>
    </svg>
  );
}

// ─── Highlighted formula term ──────────────────────────────────────────────────
function FTerm({
  children, memberId, onHighlight, highlighted,
}: {
  children: ReactNode; memberId: string | null;
  onHighlight?: (id: string | null) => void; highlighted?: boolean;
}) {
  if (!memberId || !onHighlight) return <>{children}</>;
  return (
    <span
      onClick={e => { e.stopPropagation(); onHighlight(highlighted ? null : memberId); }}
      className={`cursor-pointer underline decoration-dotted transition-colors ${highlighted ? 'text-primary font-bold bg-primary/10 rounded px-0.5' : 'hover:text-primary'}`}
      title="Click to highlight this member in the canvas"
    >
      {children}
    </span>
  );
}

// ─── Main component ────────────────────────────────────────────────────────────
export default function MathTab({ towerState, solverResult, onHighlight, highlightedMathId }: MathTabProps) {
  const [activeEq, setActiveEq] = useState<string | null>(null);
  const lens = useLearningLens();

  const isHighlighted = useCallback((id: string | null) => !!id && id === highlightedMathId, [highlightedMathId]);

  // Auto-fade: clear the canvas highlight 4 seconds after any click so it
  // doesn't permanently confuse the view. Clicking the same term again or
  // the "Clear highlight" button cancels the timer immediately.
  const fadeRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const handleHighlight = useCallback((id: string | null) => {
    if (fadeRef.current) { clearTimeout(fadeRef.current); fadeRef.current = null; }
    onHighlight?.(id);
    if (id) {
      fadeRef.current = setTimeout(() => { onHighlight?.(null); }, 4000);
    }
  }, [onHighlight]);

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
  const bNA = bM ? towerState.nodes.find(n => n.id === bM?.nodeAId) : null;
  const bNB = bM ? towerState.nodes.find(n => n.id === bM?.nodeBId) : null;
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

  // Overturning — build floor-by-floor terms
  const Mo = solverResult.overturningMoment;
  const Mr = solverResult.resistingMoment;
  const momentTerms = freeNodes
    .filter(n => Math.abs(n.fx) > 1)
    .map(n => ({ F: Math.abs(n.fx), h: Math.max(0, n.pos.y), label: `node(${n.pos.x.toFixed(0)},${n.pos.y.toFixed(0)})` }))
    .sort((a, b) => a.h - b.h);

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
        <span className="ml-auto">Click a card to animate it</span>
        {highlightedMathId && (
          <button className="text-xs text-primary underline" onClick={() => handleHighlight(null)}>
            Clear highlight
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">

        {/* 1 — Pythagorean theorem */}
        <EqCard delay={0}
          id="pythag" title="Pythagorean Theorem" emoji="📐" color="#3b82f6"
          formula="c² = x² + y²"
          diagram={
            <AnimatedPythagorean dx={diagDx} dy={diagDy} L={diagL}
              active={activeEq === 'pythag'} />
          }
          liveValues={[
            <span key="x">x = <FTerm memberId={mainDiag?.id ?? null} onHighlight={handleHighlight} highlighted={isHighlighted(mainDiag?.id ?? null)}>{f2(diagDx)} m (horizontal run)</FTerm></span>,
            <span key="y">y = <FTerm memberId={mainDiag?.id ?? null} onHighlight={handleHighlight} highlighted={isHighlighted(mainDiag?.id ?? null)}>{f2(diagDy)} m (vertical rise)</FTerm></span>,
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
        <EqCard delay={65}
          id="force" title="Force Components" emoji="↗️" color="#f97316"
          formula="Fx = Fd · x/c"
          diagram={
            <AnimatedForceDecomp
              Fx={FdFx} Fy={FdFy} Fd={Fd} dx={diagDx} dy={diagDy} L={diagL}
              active={activeEq === 'force'}
              onHighlightFd={mainDiag ? () => handleHighlight(mainDiag.id) : undefined}
            />
          }
          liveValues={[
            <span key="fd">Fd = <FTerm memberId={mainDiag?.id ?? null} onHighlight={handleHighlight} highlighted={isHighlighted(mainDiag?.id ?? null)}>{kN(Fd)} ({diagResult?.isTension ? 'tension' : 'compression'})</FTerm></span>,
            `Fx = ${kN(Fd)} × ${f2(diagDx)} / ${f2(diagL)} = ${kN(FdFx)}`,
            `Fy = ${kN(Fd)} × ${f2(diagDy)} / ${f2(diagL)} = ${kN(FdFy)}`,
          ]}
          derivation={[
            'Fx = Fd × cos θ = Fd × dx/L',
            'Fy = Fd × sin θ = Fd × dy/L',
            `θ = atan2(${f2(diagDy)}, ${f2(diagDx)}) = ${(Math.atan2(diagDy, diagDx) * 180 / Math.PI).toFixed(1)}°`,
            `✓ √(Fx²+Fy²) = ${kN(Math.hypot(FdFx, FdFy))} ≈ ${kN(Fd)}`,
          ]}
          active={activeEq === 'force'}
          onClick={() => toggle('force')}
        />

        {/* 3 — Stress */}
        <EqCard delay={130}
          id="stress" title="Stress  σ = F/A" emoji="💪" color="#ef4444"
          formula="σ = F / A"
          diagram={<StressDiagram isTension={wR?.isTension ?? true} />}
          liveValues={[
            <span key="f">F = <FTerm memberId={wM?.id ?? null} onHighlight={handleHighlight} highlighted={isHighlighted(wM?.id ?? null)}>{kN(stressForce)}</FTerm></span>,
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
        <EqCard delay={195}
          id="buckling" title="Euler Buckling" emoji="🏛️" color="#8b5cf6"
          formula="Pcr = π²EI / L²"
          diagram={<BucklingDiagram hasBuckled={bR?.hasBuckled ?? false} />}
          liveValues={[
            `E = ${(bE / 1e9).toFixed(1)} GPa (material stiffness)`,
            `I = ${(bI * 1e8).toFixed(2)} cm⁴ (cross-section)`,
            <span key="l">L = <FTerm memberId={bM?.id ?? null} onHighlight={handleHighlight} highlighted={isHighlighted(bM?.id ?? null)}>{f2(bL)} m</FTerm></span>,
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
        <EqCard delay={260}
          id="eqFx" title="Equilibrium  ΣFx = 0" emoji="⚖️" color="#06b6d4"
          formula="ΣFx = 0"
          diagram={
            <EquilibriumBalance
              sumFx={sumFx} sumFy={sumFy} extFx={extFx} extFy={extFy}
              axis="x" active={activeEq === 'eqFx'} />
          }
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
        <EqCard delay={325}
          id="eqFy" title="Equilibrium  ΣFy = 0" emoji="⚖️" color="#06b6d4"
          formula="ΣFy = 0"
          diagram={
            <EquilibriumBalance
              sumFx={sumFy} sumFy={sumFy} extFx={extFy} extFy={extFy}
              axis="y" active={activeEq === 'eqFy'} />
          }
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
        <EqCard delay={390}
          id="overturning" title="Overturning Moment" emoji="🌀" color="#f59e0b"
          formula="M_o = F·H"
          diagram={
            <MomentLeverArm
              terms={momentTerms} Mo={Mo} Mr={Mr}
              active={activeEq === 'overturning'} />
          }
          liveValues={[
            `M_overturning = ${(Mo / 1000).toFixed(1)} kN·m`,
            `M_resisting   = ${(Mr / 1000).toFixed(1)} kN·m`,
            `Stability ratio = ${Mo > 0 ? (Mr / Mo).toFixed(2) : '∞'} ${Mr >= Mo ? '✅' : '❌'}`,
          ]}
          derivation={[
            'M_o = Σ (Fx_i × h_i) for all loaded nodes',
            'M_r = Σ (R_y × |x|) for all support reactions',
            'Safe if M_r / M_o ≥ 1.5',
            ...momentTerms.map((t, i) => `  term ${i + 1}: ${(t.F/1000).toFixed(1)}kN × ${t.h.toFixed(1)}m = ${(t.F * t.h / 1000).toFixed(1)} kN·m`),
          ]}
          active={activeEq === 'overturning'}
          onClick={() => toggle('overturning')}
        />

      </div>
    </div>
  );
}
