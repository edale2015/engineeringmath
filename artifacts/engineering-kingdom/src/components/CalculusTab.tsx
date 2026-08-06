/**
 * CalculusTab.tsx — Three live calculus demonstrations.
 *
 * 1. Derivative  dc/dx = x/c   (brace hypotenuse vs. horizontal run)
 * 2. Riemann sum ∫q(y)dy       (wind force integrated over tower height)
 * 3. Partial derivatives        ∂M_o/∂wind  and  ∂M_o/∂H
 *
 * All use current tower values; animations run inside the component.
 */

import { useState, useEffect, useRef } from 'react';
import type { TowerState, SolverResult } from '@/lib/engines/towerModel';
import { memberLengthM } from '@/lib/engines/trussHelpers';
import { derivative, integral, partialDerivative } from '@/lib/engines/calculusEngine';
import { useLearningLens } from '@/lib/hooks/useLearningLens';

interface CalculusTabProps {
  towerState: TowerState;

  solverResult: SolverResult | null;
  /** Shared wind force (N) — from CandyTower lifted state. */
  windForce?: number;
}

const f3 = (n: number) => n.toFixed(3);
const f2 = (n: number) => n.toFixed(2);

// ── Section wrapper ────────────────────────────────────────────────────────────
function Section({ title, emoji, children }: { title: string; emoji: string; children: React.ReactNode }) {
  return (
    <div className="border-2 rounded-xl p-4 space-y-3">
      <h3 className="font-bold text-base flex items-center gap-2">
        <span className="text-xl">{emoji}</span>{title}
      </h3>
      {children}
    </div>
  );
}

// ── 1. Derivative Demo ─────────────────────────────────────────────────────────
function DerivativeDemo({ towerState }: { towerState: TowerState }) {
  const lens = useLearningLens();
  const [deltaX, setDeltaX] = useState(0.3);

  const diag = towerState.members.find(
    m => m.active && !m.isGhost && (m.kind === 'diagonal-left' || m.kind === 'diagonal-right'),
  );
  const nA = diag ? towerState.nodes.find(n => n.id === diag.nodeAId) : null;
  const nB = diag ? towerState.nodes.find(n => n.id === diag.nodeBId) : null;

  if (!diag || !nA || !nB) {
    return <p className="text-sm text-muted-foreground">Add a diagonal brace to see this demo.</p>;
  }

  const x = Math.abs(nB.pos.x - nA.pos.x);
  const y = Math.abs(nB.pos.y - nA.pos.y);
  const c = memberLengthM(nA, nB);

  // c(x) = √(x² + y²)  →  dc/dx = x / c  (y held constant)
  const cFn = (xv: number) => Math.sqrt(xv * xv + y * y);
  const dcdx = derivative(cFn, x, 0.001);        // numerical
  const dcdx_analytic = x / c;                   // analytic  x/c
  const predicted = dcdx * deltaX;
  const actual    = cFn(x + deltaX) - c;

  // SVG: curve for c(x), tangent line at current x
  const W = 260, H = 120;
  const xs = Array.from({ length: 40 }, (_, i) => (x * 0.4) + i * (x * 1.2 / 39));
  const ys = xs.map(xv => cFn(xv));
  const xMin = xs[0], xMax = xs[xs.length - 1];
  const yMin = Math.min(...ys), yMax = Math.max(...ys);
  const toSvg = (xv: number, yv: number) => ({
    px: 20 + (xv - xMin) / (xMax - xMin) * (W - 40),
    py: H - 15 - (yv - yMin) / (yMax - yMin) * (H - 30),
  });
  const pts = xs.map((xv, i) => `${toSvg(xv, ys[i]).px},${toSvg(xv, ys[i]).py}`).join(' ');
  const cur = toSvg(x, c);
  const perturbed = toSvg(x + deltaX, cFn(x + deltaX));
  const tx0 = toSvg(x - deltaX * 1.5, c - dcdx * deltaX * 1.5);
  const tx1 = toSvg(x + deltaX * 1.5, c + dcdx * deltaX * 1.5);

  return (
    <div className="space-y-2">
      {lens === 'picture' ? (
        <div className="text-sm text-center py-2">
          <div className="text-3xl">📐</div>
          <div>Longer brace run <strong>x</strong> → longer brace <strong>c</strong></div>
          <div className="text-xs text-muted-foreground">c = √(x² + y²)</div>
        </div>
      ) : (
        <>
          <div className="text-xs font-mono bg-muted/60 px-3 py-1.5 rounded space-y-0.5">
            <div>c(x) = √(x² + y²)   where y = {f2(y)} m (fixed)</div>
            <div className="text-primary font-bold">dc/dx = x/c = {f2(x)}/{f2(c)} = {f3(dcdx_analytic)}</div>
            {lens === 'engineer' && (
              <>
                <div>Numerical check: {f3(dcdx)} ≈ analytic {f3(dcdx_analytic)} ✅</div>
                <div className="text-green-700">Predicted Δc ≈ {f3(dcdx)} × {f2(deltaX)} = {f3(predicted)} m</div>
                <div className="text-blue-700">Actual   Δc = {f3(actual)} m  (error: {f3(Math.abs(actual - predicted))} m)</div>
              </>
            )}
          </div>

          <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} style={{ border: '1px solid #e5e7eb', borderRadius: 6, background: '#fafaf9' }}>
            <polyline points={pts} fill="none" stroke="#6366f1" strokeWidth="2" />
            <line x1={tx0.px} y1={tx0.py} x2={tx1.px} y2={tx1.py} stroke="#f97316" strokeWidth="1.5" strokeDasharray="4 2" />
            <circle cx={cur.px} cy={cur.py} r={5} fill="#6366f1" />
            <circle cx={perturbed.px} cy={perturbed.py} r={4} fill="#22c55e" />
            <line x1={cur.px} y1={cur.py} x2={perturbed.px} y2={cur.py} stroke="#3b82f6" strokeWidth="1.5" />
            <line x1={perturbed.px} y1={cur.py} x2={perturbed.px} y2={perturbed.py} stroke="#22c55e" strokeWidth="1.5" />
            <text x={(cur.px + perturbed.px) / 2} y={cur.py + 12} textAnchor="middle" fontSize="9" fill="#3b82f6" fontFamily="monospace">Δx={f2(deltaX)}</text>
            <text x={perturbed.px + 4} y={(cur.py + perturbed.py) / 2} fontSize="9" fill="#22c55e" fontFamily="monospace">Δc≈{f3(predicted)}</text>
            <text x={20} y={12} fontSize="9" fill="#6366f1" fontFamily="monospace">c(x) curve</text>
            <text x={20} y={22} fontSize="8" fill="#f97316" fontFamily="monospace">tangent</text>
          </svg>

          <div className="flex items-center gap-2 text-xs">
            <span className="text-muted-foreground">Δx nudge:</span>
            <input type="range" min={0.05} max={x * 0.8} step={0.05} value={deltaX}
              onChange={e => setDeltaX(Number(e.target.value))}
              className="flex-1 accent-primary h-1.5" />
            <span className="font-mono">{f2(deltaX)} m</span>
          </div>
        </>
      )}
    </div>
  );
}

// ── 2. Riemann Sum Demo ────────────────────────────────────────────────────────
function RiemannDemo({
  towerState, solverResult, windForce,
}: { towerState: TowerState; solverResult: SolverResult; windForce: number }) {
  const lens = useLearningLens();
  const [bars, setBars] = useState(4);
  const [animated, setAnimated] = useState(false);
  const [step, setStep] = useState(0);
  const iRef = useRef<number | null>(null);

  const supIds = new Set(towerState.supports.map(s => s.nodeId));
  const freeNodes = towerState.nodes.filter(n => !supIds.has(n.id));
  const H = freeNodes.length > 0 ? Math.max(...freeNodes.map(n => n.pos.y)) : 4;
  // Use the shared windForce prop instead of reading from node forces
  const totalWind = windForce;

  // q(y) = wind intensity at height y (triangular distribution)
  const qFn = (y: number) => (H > 0 ? (totalWind / H) * (y / H) * 2 : 0);
  const totalExact = integral(qFn, 0, H, 200);

  // Riemann approx with `bars` rectangles
  const width = H / bars;
  const rects = Array.from({ length: bars }, (_, i) => {
    const y = i * width + width / 2;
    return { y0: i * width, y1: (i + 1) * width, q: qFn(y), mid: y };
  });
  const approx = rects.reduce((s, r) => s + r.q * width, 0);

  // Animation
  useEffect(() => {
    if (!animated) { setStep(0); return; }
    setStep(0);
    iRef.current = window.setInterval(() => {
      setStep(prev => {
        if (prev >= bars - 1) { clearInterval(iRef.current!); setAnimated(false); return prev; }
        return prev + 1;
      });
    }, 350);
    return () => { if (iRef.current) clearInterval(iRef.current); };
  }, [animated, bars]);

  // SVG
  const W = 240, H_svgMax = 160, padX = 30, padY = 10;
  const scX = (W - padX - 20) / (Math.max(qFn(H), 0.1));
  const scY = (H_svgMax - 2 * padY) / H;
  const toSvg = (q: number, y: number) => ({ px: padX + q * scX, py: H_svgMax - padY - y * scY });

  return (
    <div className="space-y-2">
      {lens === 'picture' ? (
        <div className="text-sm text-center py-2">
          <div className="text-3xl">📊</div>
          <div>Wind pushes harder <strong>higher up</strong></div>
          <div className="text-xs text-muted-foreground">Total force = area under the curve</div>
        </div>
      ) : (
        <>
          <div className="text-xs font-mono bg-muted/60 px-3 py-1.5 rounded space-y-0.5">
            <div>Wind load: {(totalWind / 1000).toFixed(1)} kN total, triangular distribution over H = {f2(H)} m</div>
            <div className="text-primary font-bold">
              ∫₀^{f2(H)} q(y) dy ≈ {(approx / 1000).toFixed(2)} kN  (exact: {(totalExact / 1000).toFixed(2)} kN)
            </div>
            {lens === 'engineer' && (
              <div>Error = {(Math.abs(approx - totalExact) / Math.max(totalExact, 1) * 100).toFixed(1)}% with {bars} rectangles</div>
            )}
          </div>

          <svg viewBox={`0 0 ${W} ${H_svgMax}`} width={W} height={H_svgMax}
            style={{ border: '1px solid #e5e7eb', borderRadius: 6, background: '#fafaf9' }}>
            <line x1={padX} y1={padY} x2={padX} y2={H_svgMax - padY} stroke="#9ca3af" strokeWidth="1" />
            {rects.map((r, i) => {
              const b = toSvg(r.q, r.y1), t = toSvg(r.q, r.y0);
              const isActive = !animated || i <= step;
              return (
                <rect key={i} x={padX} y={b.py} width={r.q * scX} height={Math.max(1, t.py - b.py)}
                  fill={isActive ? '#bfdbfe' : '#e5e7eb'} stroke="#3b82f6" strokeWidth="1" opacity={isActive ? 0.9 : 0.3} />
              );
            })}
            {Array.from({ length: 40 }, (_, i) => i * H / 39).map((y, i, arr) => {
              if (i === 0) return null;
              const p0 = toSvg(qFn(arr[i - 1]), arr[i - 1]);
              const p1 = toSvg(qFn(y), y);
              return <line key={i} x1={p0.px} y1={p0.py} x2={p1.px} y2={p1.py} stroke="#f97316" strokeWidth="2" />;
            })}
            <text x={padX - 2} y={H_svgMax - padY + 3} textAnchor="end" fontSize="8" fill="#6b7280">0</text>
            <text x={padX - 2} y={padY + 4} textAnchor="end" fontSize="8" fill="#6b7280">{f2(H)}m</text>
            <text x={W - 5} y={14} textAnchor="end" fontSize="9" fill="#f97316" fontFamily="monospace">exact</text>
            <text x={W - 5} y={24} textAnchor="end" fontSize="9" fill="#3b82f6" fontFamily="monospace">Σ bars</text>
          </svg>

          <div className="flex items-center gap-2 flex-wrap">
            <div className="flex items-center gap-2 text-xs flex-1">
              <span className="text-muted-foreground">Rectangles:</span>
              <input type="range" min={1} max={20} step={1} value={bars}
                onChange={e => setBars(Number(e.target.value))}
                className="flex-1 accent-primary h-1.5" />
              <span className="font-mono w-6">{bars}</span>
            </div>
            <button onClick={() => setAnimated(true)} disabled={animated}
              className="px-3 py-1 text-xs bg-blue-500 text-white rounded disabled:opacity-40 hover:bg-blue-600">
              ▶ Animate
            </button>
          </div>
        </>
      )}
    </div>
  );
}

// ── 3. Partial Derivatives ─────────────────────────────────────────────────────
function PartialDemo({
  towerState, solverResult, windForce,
}: { towerState: TowerState; solverResult: SolverResult; windForce: number }) {
  const lens = useLearningLens();

  const supIds = new Set(towerState.supports.map(s => s.nodeId));
  const freeNodes = towerState.nodes.filter(n => !supIds.has(n.id));
  const H = freeNodes.length > 0 ? Math.max(...freeNodes.map(n => n.pos.y)) : 4;
  // Use shared windForce prop instead of reading from (potentially unloaded) node forces
  const windNow = windForce || 2000;

  // M_o(wind, H) ≈ wind × H / 2  (triangular distribution centroid)
  const Mo = (wind: number, h: number) => (wind * h) / 2;

  const vars = { wind: windNow, H };
  const dMo_dWind = partialDerivative(v => Mo(v.wind, v.H), vars, 'wind', 10);
  const dMo_dH    = partialDerivative(v => Mo(v.wind, v.H), vars, 'H', 0.01);

  const windVals = [windNow * 0.5, windNow, windNow * 1.5];
  const HVals    = [Math.max(0.5, H - 1), H, H + 1];

  return (
    <div className="space-y-2">
      {lens === 'picture' ? (
        <div className="text-sm text-center py-2">
          <div className="text-3xl">🌀</div>
          <div>More wind → <strong>more tipping force</strong></div>
          <div>Taller tower → <strong>more tipping force</strong></div>
          <div className="text-xs text-muted-foreground">M_o = wind × height / 2</div>
        </div>
      ) : (
        <>
          <div className="text-xs font-mono bg-muted/60 px-3 py-1.5 rounded space-y-0.5">
            <div>M_o(wind, H) = wind × H / 2  [wind = {(windNow/1000).toFixed(1)} kN, H = {f2(H)} m]</div>
            <div className="text-primary font-bold">
              ∂M_o/∂wind = H/2 = {f2(H / 2)} m   → each extra kN wind adds {f2(dMo_dWind / 1000)} kN·m
            </div>
            <div className="text-primary font-bold">
              ∂M_o/∂H   = wind/2 = {(windNow / 2000).toFixed(2)} kN → each extra metre adds {f2(dMo_dH / 1000)} kN·m
            </div>
          </div>

          {lens === 'engineer' && (
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="bg-muted/40 rounded-lg p-2">
                <div className="font-bold mb-1 text-blue-700">Hold H = {f2(H)} m fixed</div>
                <table className="w-full font-mono">
                  <thead><tr className="text-muted-foreground"><th>Wind (kN)</th><th>M_o (kN·m)</th></tr></thead>
                  <tbody>
                    {windVals.map(w => (
                      <tr key={w} className={Math.abs(w - windNow) < 1 ? 'text-primary font-bold' : ''}>
                        <td>{(w / 1000).toFixed(1)}</td>
                        <td>{(Mo(w, H) / 1000).toFixed(1)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div className="mt-1 text-green-700">slope = {f3(dMo_dWind)} N·m/N = {f2(H / 2)} m</div>
              </div>
              <div className="bg-muted/40 rounded-lg p-2">
                <div className="font-bold mb-1 text-orange-700">Hold wind = {(windNow / 1000).toFixed(1)} kN fixed</div>
                <table className="w-full font-mono">
                  <thead><tr className="text-muted-foreground"><th>H (m)</th><th>M_o (kN·m)</th></tr></thead>
                  <tbody>
                    {HVals.map(h => (
                      <tr key={h} className={Math.abs(h - H) < 0.01 ? 'text-primary font-bold' : ''}>
                        <td>{f2(h)}</td>
                        <td>{(Mo(windNow, h) / 1000).toFixed(1)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div className="mt-1 text-green-700">slope = {f3(dMo_dH)} N·m/m = wind/2</div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

// ── Main component ─────────────────────────────────────────────────────────────
export default function CalculusTab({ towerState, solverResult, windForce = 2000 }: CalculusTabProps) {
  // No tower built yet — friendly prompt (not red error)
  if (!solverResult) {
    return (
      <div className="p-6 bg-blue-50 border-2 border-blue-200 rounded-xl space-y-3 text-center">
        <div className="text-4xl">🧮</div>
        <div className="font-bold text-blue-800 text-lg">Build a tower first to see the calculus come alive!</div>
        <p className="text-sm text-blue-700 max-w-md mx-auto">
          Once you've placed columns and diagonal braces in the <strong>Build tab</strong>,
          the Derivative, Integral, and Partial Derivative panels will fill with live numbers
          from your real design.
        </p>
        <div className="flex justify-center gap-4 text-sm text-blue-600 pt-2">
          <span>📈 Derivative: how brace length changes</span>
          <span>📊 Integral: wind force accumulation</span>
          <span>🌀 Partial: sensitivity analysis</span>
        </div>
      </div>
    );
  }

  // Mechanism — red warning
  if (solverResult.isMechanism) {
    return (
      <div className="p-4 bg-red-50 border border-red-200 rounded-lg space-y-2">
        <div className="font-bold text-red-700">⚠️ Fix the mechanism first</div>
        <p className="text-sm text-muted-foreground">
          Add a diagonal brace to every unbraced bay, then come back here.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <Section title="Derivative: how fast does brace length change?" emoji="📈">
        <DerivativeDemo towerState={towerState} />
      </Section>

      <Section title="Integral: total wind force as a Riemann sum" emoji="📊">
        <RiemannDemo towerState={towerState} solverResult={solverResult} windForce={windForce} />
      </Section>

      <Section title="Partial derivatives: overturning moment sensitivity" emoji="🌀">
        <PartialDemo towerState={towerState} solverResult={solverResult} windForce={windForce} />
      </Section>
    </div>
  );
}
