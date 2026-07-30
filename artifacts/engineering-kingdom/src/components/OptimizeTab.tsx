/**
 * OptimizeTab.tsx — Greedy cost optimizer with beat-the-computer challenge.
 *
 * Never replaces the child's design.
 * Shows a diff between computer result and child's design.
 * Cancelable via a cancel token.
 */

import { useState, useCallback } from 'react';
import type { TowerState, SolverResult } from '@/lib/engines/towerModel';
import { runOptimizer, makeCancelToken, type OptimizerResult, type CancelToken } from '@/lib/engines/optimizerEngine';
import { useLearningLens } from '@/lib/hooks/useLearningLens';

interface OptimizeTabProps {
  towerState: TowerState;
  solverResult: SolverResult | null;
}

const f2 = (n: number) => n.toFixed(2);

function MetricTile({ label, value, sub, color }: { label: string; value: string; sub?: string; color?: string }) {
  return (
    <div className="p-3 bg-muted rounded-lg text-center">
      <div className="text-xs text-muted-foreground font-semibold uppercase tracking-wide">{label}</div>
      <div className={`text-xl font-bold font-mono mt-0.5 ${color ?? 'text-primary'}`}>{value}</div>
      {sub && <div className="text-xs text-muted-foreground">{sub}</div>}
    </div>
  );
}

function ChangeRow({ kind, action, from, to, saved }: {
  kind: string; action: string; from: number; to: number; saved: number;
}) {
  const icon = action === 'removed' ? '❌' : action === 'thinned' ? '✂️' : '✅';
  const bg   = action === 'removed' ? 'bg-red-50' : action === 'thinned' ? 'bg-yellow-50' : 'bg-green-50/60';
  return (
    <div className={`flex items-center gap-2 px-3 py-1.5 rounded text-xs ${bg}`}>
      <span className="text-base">{icon}</span>
      <span className="font-semibold capitalize">{kind}</span>
      <span className="text-muted-foreground flex-1">
        {action === 'removed' ? 'removed (not needed)' :
         action === 'thinned' ? `${from}→${to} layers` :
         `kept (${from} layers)`}
      </span>
      {saved > 0 && (
        <span className="font-mono text-green-700 font-bold">-${saved.toFixed(0)}</span>
      )}
    </div>
  );
}

export default function OptimizeTab({ towerState, solverResult }: OptimizeTabProps) {
  const lens = useLearningLens();
  const [targetSF, setTargetSF] = useState(1.5);
  const [result, setResult] = useState<OptimizerResult | null>(null);
  const [running, setRunning] = useState(false);
  const [cancelRef] = useState<{ token: CancelToken | null }>({ token: null });

  const childSF = solverResult?.isMechanism ? 0 : (solverResult?.safetyFactor ?? 0);
  const childCost = solverResult?.totalCost ?? 0;

  const handleRun = useCallback(() => {
    if (!solverResult || solverResult.isMechanism) return;
    const token = makeCancelToken();
    cancelRef.token = token;
    setRunning(true);
    setResult(null);

    // Run in a setTimeout so the UI can update first
    setTimeout(() => {
      const r = runOptimizer(towerState, { targetSF, cancel: token });
      setResult(r);
      setRunning(false);
      cancelRef.token = null;
    }, 0);
  }, [towerState, solverResult, targetSF, cancelRef]);

  const handleCancel = useCallback(() => {
    if (cancelRef.token) cancelRef.token.cancelled = true;
  }, [cancelRef]);

  // Guard states
  if (!solverResult) {
    return (
      <div className="p-4 bg-muted rounded-lg space-y-2">
        <div className="font-mono text-lg font-bold text-primary">🏗️ Build your tower first</div>
        <p className="text-sm text-muted-foreground">
          The optimizer needs a built, stable tower to work with.
        </p>
      </div>
    );
  }
  if (solverResult.isMechanism) {
    return (
      <div className="p-4 bg-red-50 border border-red-200 rounded-lg space-y-2">
        <div className="font-bold text-red-700">⚠️ Fix the mechanism first</div>
        <p className="text-sm text-muted-foreground">
          Add a diagonal brace to every unbraced bay, then run the optimizer.
        </p>
      </div>
    );
  }

  const removedCount = result?.changes.filter(c => c.action === 'removed').length ?? 0;
  const thinnedCount = result?.changes.filter(c => c.action === 'thinned').length ?? 0;
  const savingsPct = result && childCost > 0 ? (result.savings / childCost * 100) : 0;
  const childWins = result ? childCost <= result.optimizedCost : false;

  return (
    <div className="space-y-4">
      {/* Your current design */}
      <div>
        <h3 className="font-bold text-sm text-muted-foreground uppercase tracking-wide mb-2">Your Design</h3>
        <div className="grid grid-cols-3 gap-2">
          <MetricTile label="Cost" value={`$${childCost.toFixed(0)}`} />
          <MetricTile
            label="Safety Factor"
            value={f2(childSF)}
            color={childSF >= 1.5 ? 'text-green-600' : childSF >= 1 ? 'text-orange-500' : 'text-red-600'}
          />
          <MetricTile
            label="Members"
            value={`${towerState.members.filter(m => m.active && !m.isGhost).length}`}
          />
        </div>
      </div>

      {/* Settings + run */}
      <div className="border-2 rounded-xl p-4 space-y-3">
        <h3 className="font-bold text-sm flex items-center gap-2">
          🤖 Computer Optimizer Settings
        </h3>
        <div className="flex items-center gap-3 text-sm">
          <label className="text-muted-foreground whitespace-nowrap">Target SF ≥</label>
          <input type="range" min={1.0} max={3.0} step={0.1} value={targetSF}
            onChange={e => setTargetSF(Number(e.target.value))}
            className="flex-1 accent-primary h-1.5" />
          <span className="font-mono font-bold w-8">{f2(targetSF)}</span>
        </div>
        {lens !== 'picture' && (
          <p className="text-xs text-muted-foreground">
            The computer tries removing redundant members, then thinning overbuilt ones —
            always keeping SF ≥ {f2(targetSF)}.
          </p>
        )}
        <div className="flex gap-2">
          <button
            onClick={handleRun}
            disabled={running}
            className="px-4 py-2 bg-primary text-primary-foreground rounded-lg font-bold text-sm disabled:opacity-50 hover:bg-primary/90 transition"
          >
            {running ? '⚙️ Optimizing…' : '🚀 Run Optimizer'}
          </button>
          {running && (
            <button
              onClick={handleCancel}
              className="px-4 py-2 bg-red-500 text-white rounded-lg font-bold text-sm hover:bg-red-600 transition"
            >
              ✕ Cancel
            </button>
          )}
        </div>
      </div>

      {/* Results */}
      {result && !result.isCancelled && (
        <>
          {result.isMechanism ? (
            <div className="p-4 bg-red-50 border border-red-200 rounded-lg">
              <div className="font-bold text-red-700">Optimizer hit a mechanism</div>
              <p className="text-sm text-muted-foreground">
                The structure became a mechanism during optimization. No savings possible at SF ≥ {f2(targetSF)}.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {/* Computer's result headline */}
              <div className={`p-4 rounded-xl border-2 space-y-2 ${childWins ? 'border-primary bg-primary/5' : 'border-muted'}`}>
                <div className="flex items-center gap-2">
                  <span className="text-xl">{childWins ? '🏆' : '🤖'}</span>
                  <span className="font-bold text-base">
                    {childWins ? "You beat the computer!" : "Computer's optimized design"}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <MetricTile label="Cost" value={`$${result.optimizedCost.toFixed(0)}`}
                    color={result.optimizedCost < childCost ? 'text-green-600' : 'text-muted-foreground'} />
                  <MetricTile label="Savings" value={result.savings > 0 ? `$${result.savings.toFixed(0)}` : '$0'}
                    sub={result.savings > 0 ? `${savingsPct.toFixed(0)}% cheaper` : 'none'}
                    color={result.savings > 0 ? 'text-green-600' : 'text-muted-foreground'} />
                  <MetricTile label="SF" value={f2(result.achievedSF)}
                    color={result.achievedSF >= 1.5 ? 'text-green-600' : 'text-orange-500'} />
                </div>
                {childWins && (
                  <div className="text-sm text-primary font-semibold">
                    Your design costs ${childCost.toFixed(0)} vs computer's ${result.optimizedCost.toFixed(0)} — you're already more efficient! 🎉
                  </div>
                )}
                {!childWins && result.savings > 0 && (
                  <p className="text-sm text-muted-foreground">
                    The computer saved ${result.savings.toFixed(0)} by {removedCount > 0 ? `removing ${removedCount} member${removedCount > 1 ? 's' : ''}` : ''}
                    {removedCount > 0 && thinnedCount > 0 ? ' and ' : ''}
                    {thinnedCount > 0 ? `thinning ${thinnedCount} member${thinnedCount > 1 ? 's' : ''}` : ''}.
                    Can you match or beat that in the Build tab?
                  </p>
                )}
              </div>

              {/* Change list */}
              {lens !== 'picture' && (
                <div className="space-y-2">
                  <h4 className="font-bold text-sm text-muted-foreground uppercase tracking-wide">What the computer changed</h4>
                  <div className="space-y-1 max-h-52 overflow-y-auto pr-1">
                    {result.changes
                      .filter(c => c.action !== 'kept' || lens === 'engineer')
                      .map((c, i) => (
                        <ChangeRow
                          key={i}
                          kind={c.memberKind}
                          action={c.action}
                          from={c.fromLayers}
                          to={c.toLayers}
                          saved={c.costSaved}
                        />
                      ))}
                  </div>
                </div>
              )}

              {/* Beat the computer challenge */}
              {!childWins && (
                <div className="p-3 bg-yellow-50 border border-yellow-300 rounded-lg text-sm">
                  <div className="font-bold text-yellow-800 mb-1">🎯 Challenge: Beat the Computer!</div>
                  <p className="text-yellow-700">
                    Go to the Build tab and try to design a tower that costs less than
                    <strong> ${result.optimizedCost.toFixed(0)}</strong> while keeping SF ≥ {f2(targetSF)}.
                    Your design will never be changed automatically — only you can modify it!
                  </p>
                </div>
              )}
            </div>
          )}
        </>
      )}

      {result?.isCancelled && (
        <div className="p-3 bg-muted rounded-lg text-sm text-muted-foreground">
          Optimization cancelled. Run again when ready.
        </div>
      )}
    </div>
  );
}
