import { useState, useCallback } from 'react';
import ProjectShell from '@/components/ProjectShell';
import TrussCanvas, { totalCost } from '@/components/TrussCanvas';
import TestTab from '@/components/TestTab';
import { useTowerState } from '@/lib/hooks/useTowerState';
import type { SolverResult } from '@/lib/engines/towerModel';

export default function CandyTower() {
  const towerHook = useTowerState();
  const { state } = towerHook;
  const [solverResult, setSolverResult] = useState<SolverResult | null>(null);

  // Accepts null so that clearing all members resets SF to 0 in the header
  const handleSolverResult = useCallback((r: SolverResult | null) => {
    setSolverResult(r);
  }, []);

  const memberCount = state.members.filter(m => m.active && !m.isGhost).length;
  const cost = totalCost(state);

  // Real safety factor from truss solver; fall back to 0 if no structure yet
  const safetyFactor = solverResult
    ? (solverResult.isMechanism ? 0 : solverResult.safetyFactor)
    : 0;

  return (
    <ProjectShell
      projectId="candy-tower"
      title="🍬 Candy Tower"
      safetyFactor={safetyFactor}
      cost={cost}
      buildTab={
        <TrussCanvas
          towerHook={towerHook}
          onSolverResult={handleSolverResult}
        />
      }
      testTab={<TestTab towerState={state} />}
      mathTab={
        <div className="space-y-4">
          {solverResult && !solverResult.isMechanism ? (
            <>
              <div className="p-4 bg-muted rounded-lg">
                <div className="font-mono text-lg font-bold text-primary">
                  Safety Factor = {solverResult.safetyFactor.toFixed(2)}
                </div>
                <p className="text-sm text-muted-foreground mt-1">
                  Minimum ratio of capacity to demand across all members.
                  Values ≥ 1.5 are considered safe for a public structure.
                </p>
              </div>
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div className="p-3 bg-muted rounded-lg">
                  <div className="font-mono font-bold">Members</div>
                  <div className="text-2xl font-bold text-primary">{memberCount}</div>
                </div>
                <div className="p-3 bg-muted rounded-lg">
                  <div className="font-mono font-bold">Total cost</div>
                  <div className="text-2xl font-bold text-primary">${cost.toFixed(0)}</div>
                </div>
                <div className="p-3 bg-muted rounded-lg">
                  <div className="font-mono font-bold">Max utilization</div>
                  <div className="text-2xl font-bold text-primary">
                    {(Math.max(...Object.values(solverResult.members).map(r => r.utilization)) * 100).toFixed(0)}%
                  </div>
                </div>
                <div className="p-3 bg-muted rounded-lg">
                  <div className="font-mono font-bold">Buckled?</div>
                  <div className="text-2xl font-bold text-primary">
                    {Object.values(solverResult.members).some(r => r.hasBuckled) ? '⚠️ Yes' : '✅ No'}
                  </div>
                </div>
              </div>
              <div className="p-3 bg-muted rounded-lg text-sm">
                <div className="font-mono font-bold mb-2">Per-member forces (from solver):</div>
                <table className="w-full text-xs font-mono">
                  <thead>
                    <tr className="text-gray-500">
                      <th className="text-left">Member</th>
                      <th className="text-right">Axial (kN)</th>
                      <th className="text-right">Stress (MPa)</th>
                      <th className="text-right">Util %</th>
                      <th className="text-right">SF</th>
                    </tr>
                  </thead>
                  <tbody>
                    {Object.values(solverResult.members).map(r => (
                      <tr key={r.memberId} className={r.hasBuckled ? 'text-red-600' : r.utilization >= 1 ? 'text-orange-600' : ''}>
                        <td className="text-left">{r.memberId.slice(0, 8)}</td>
                        <td className="text-right">{(r.axialForce / 1000).toFixed(2)}</td>
                        <td className="text-right">{(r.stress / 1e6).toFixed(2)}</td>
                        <td className="text-right">{(r.utilization * 100).toFixed(0)}%</td>
                        <td className="text-right">{r.safetyFactor.toFixed(2)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          ) : solverResult?.isMechanism ? (
            <div className="p-4 bg-red-50 border border-red-200 rounded-lg space-y-2">
              <div className="font-bold text-red-700">⚠️ Mechanism — tower will sway sideways!</div>
              <p className="text-sm text-muted-foreground">
                Every rectangular bay between your columns needs at least one diagonal brace.
                Check the Build tab — look for any bay that forms a rectangle with no diagonal crossing it,
                and add a <strong>Brace /</strong> or <strong>Brace \</strong> there.
              </p>
              <div className="bg-red-100 rounded p-2 text-xs font-mono text-red-800">
                Tip: a column + beam forms a rectangle. That rectangle needs a diagonal to stay rigid!
              </div>
            </div>
          ) : (
            <div className="p-4 bg-muted rounded-lg">
              <div className="font-mono text-lg font-bold text-primary">Build the tower first</div>
              <p className="text-sm text-muted-foreground mt-1">
                Select any diagonal brace to see live geometry equations (dx, dy, L, θ) in the Build tab.
                Full force tables appear here once you've placed members.
              </p>
            </div>
          )}
        </div>
      }
      workedExampleTab={
        <div className="p-4 space-y-3">
          {solverResult && !solverResult.isMechanism && Object.keys(solverResult.members).length > 0 ? (
            <>
              <p className="text-sm text-muted-foreground">
                Here's the step-by-step solution for the most-loaded member in your structure.
              </p>
              {(() => {
                const worst = Object.values(solverResult.members).sort((a, b) => b.utilization - a.utilization)[0];
                const m = state.members.find(mb => mb.id === worst.memberId);
                const area_cm2 = (m?.area ?? 0.04) * 10000;
                const stress_MPa = (worst.stress / 1e6).toFixed(2);
                const force_kN = (Math.abs(worst.axialForce) / 1000).toFixed(2);
                return (
                  <div className="bg-muted rounded-lg p-4 text-sm font-mono space-y-2">
                    <div className="font-bold text-primary">Most-loaded member: {worst.memberId.slice(0, 8)}</div>
                    <div>① Axial force F = {force_kN} kN ({worst.axialForce > 0 ? 'tension' : 'compression'})</div>
                    <div>② Cross-section A = {area_cm2.toFixed(0)} cm²  = {(m?.area ?? 0.04).toFixed(4)} m²</div>
                    <div>③ Stress σ = F/A = {force_kN} kN ÷ {area_cm2.toFixed(0)} cm² = <span className="text-primary font-bold">{stress_MPa} MPa</span></div>
                    <div>④ Utilisation = σ / σ_max = <span className="text-primary font-bold">{(worst.utilization * 100).toFixed(0)}%</span></div>
                    <div>⑤ Safety factor = capacity / demand = <span className="text-primary font-bold">{worst.safetyFactor.toFixed(2)}</span></div>
                    {worst.hasBuckled && (
                      <div className="text-red-600 font-bold">⑥ Euler buckling check: FAILED — member is too slender for compressive load!</div>
                    )}
                  </div>
                );
              })()}
            </>
          ) : solverResult?.isMechanism ? (
            <div className="p-4 bg-red-50 border border-red-200 rounded-lg space-y-2">
              <div className="font-bold text-red-700">⚠️ Fix the mechanism first</div>
              <p className="text-sm text-muted-foreground">
                The worked example can't run until every bay has a diagonal brace.
                Go to the <strong>Build</strong> tab and add a <strong>Brace /</strong> or
                <strong> Brace \</strong> to each unbraced rectangular section.
              </p>
            </div>
          ) : (
            <div className="p-4 space-y-3">
              <p className="text-sm text-muted-foreground">
                Build a tower in the Build tab with columns and diagonal braces.
                This tab will then generate a complete step-by-step worked example
                from your actual structure.
              </p>
              <div className="bg-muted rounded-lg p-4 text-sm">
                <strong>Preview:</strong> Once your tower is stable, the solver will compute
                the axial force in each member and show the full substitution:
                <code> σ = F/A → ... MPa</code>.
              </div>
            </div>
          )}
        </div>
      }
      calculusTab={
        <div className="p-4 space-y-3">
          {solverResult?.isMechanism ? (
            <div className="p-4 bg-red-50 border border-red-200 rounded-lg space-y-2">
              <div className="font-bold text-red-700">⚠️ Fix the mechanism first</div>
              <p className="text-sm text-muted-foreground">
                The calculus tools need a stable (non-mechanism) tower to compute derivatives and integrals.
                Add diagonal bracing to every unbraced bay in the <strong>Build</strong> tab.
              </p>
            </div>
          ) : (
            <>
              <p className="text-sm text-muted-foreground">
                Build a stable tower first. This tab will then show live calculus from your design.
              </p>
              <div className="bg-muted rounded-lg p-4 text-sm font-mono">
                <div>Derivative: dSF/dA — safety factor gain per cm² of extra area</div>
                <div className="mt-2">Integral: ∫q(y)dy — total wind force over tower height</div>
                <div className="mt-2">Partial: ∂M_o/∂H — overturning moment sensitivity to height</div>
              </div>
            </>
          )}
        </div>
      }
      optimizeTab={
        <div className="p-4 space-y-3">
          {solverResult?.isMechanism ? (
            <div className="p-4 bg-red-50 border border-red-200 rounded-lg space-y-2">
              <div className="font-bold text-red-700">⚠️ Fix the mechanism first</div>
              <p className="text-sm text-muted-foreground">
                The optimizer needs a stable structure to work with. Go to the <strong>Build</strong> tab
                and add a diagonal brace to every rectangular bay.
              </p>
            </div>
          ) : (
            <div className="p-4 space-y-3">
              <p className="text-sm text-muted-foreground">
                Build a stable tower first! The Optimize tab will then find the cheapest design
                that still passes a safety requirement, and let you compare against the computer's solution.
              </p>
            </div>
          )}
        </div>
      }
    />
  );
}
