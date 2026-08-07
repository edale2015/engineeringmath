/**
 * OptimizeTab.tsx — Greedy cost optimizer with beat-the-computer challenge.
 *
 * Never replaces the child's design without explicit Apply.
 * Shows side-by-side mini tower sketches: current vs computer-optimized.
 * Five action buttons: Apply, Reject, Copy as New Design, Try to Beat It, Cancel Search.
 */

import { useState, useCallback } from 'react';
import type { TowerState, SolverResult } from '@/lib/engines/towerModel';
import {
  runOptimizer, makeCancelToken, type OptimizerResult, type CancelToken,
} from '@/lib/engines/optimizerEngine';
import { modelToSVG, CANVAS_W, CANVAS_H, GROUND_SVG_Y, memberLengthM } from '@/lib/engines/trussHelpers';
import { useLearningLens } from '@/lib/hooks/useLearningLens';
import type { TowerStateSnapshot, UseTowerStateReturn } from '@/lib/hooks/useTowerState';

// ─── Snapshot persistence helpers ────────────────────────────────────────────
const COPY_KEY_PREFIX = 'candy-tower-design-copy-';

function listSavedCopies(): TowerStateSnapshot[] {
  const out: TowerStateSnapshot[] = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key?.startsWith(COPY_KEY_PREFIX)) {
        const raw = localStorage.getItem(key);
        if (raw) {
          const snap = JSON.parse(raw) as TowerStateSnapshot;
          out.push(snap);
        }
      }
    }
  } catch {}
  return out.sort((a, b) => b.timestamp - a.timestamp); // newest first
}

function saveSnapshotToStorage(snap: TowerStateSnapshot): void {
  try {
    const key = `${COPY_KEY_PREFIX}${snap.timestamp}`;
    localStorage.setItem(key, JSON.stringify(snap));
  } catch {}
}

function deleteSavedCopy(timestamp: number): void {
  try {
    localStorage.removeItem(`${COPY_KEY_PREFIX}${timestamp}`);
  } catch {}
}

function formatDate(ts: number): string {
  try {
    return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch { return ''; }
}

interface OptimizeTabProps {
  towerState: TowerState;
  solverResult: SolverResult | null;
  /** Tower hook — needed for the Apply button to mutate the design. */
  towerHook?: UseTowerStateReturn;
  /** Shared wind force (N). */
  windForce?: number;
}

const f2 = (n: number) => n.toFixed(2);

// ─── Metric tile ──────────────────────────────────────────────────────────────
function MetricTile({ label, value, sub, color }: { label: string; value: string; sub?: string; color?: string }) {
  return (
    <div className="p-3 bg-muted rounded-lg text-center">
      <div className="text-xs text-muted-foreground font-semibold uppercase tracking-wide">{label}</div>
      <div className={`text-xl font-bold font-mono mt-0.5 ${color ?? 'text-primary'}`}>{value}</div>
      {sub && <div className="text-xs text-muted-foreground">{sub}</div>}
    </div>
  );
}

// ─── Change row ───────────────────────────────────────────────────────────────
function ChangeRow({ kind, action, from, to, saved, reason }: {
  kind: string; action: string; from: number; to: number; saved: number; reason: string;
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

// ─── Mini tower sketch SVG ────────────────────────────────────────────────────
/**
 * Compact SVG of the tower, optionally highlighting changed members.
 * changedIds: map of memberId → 'removed' | 'thinned' | 'kept'
 */
function TowerSketch({
  towerState,
  changedIds,
  label,
}: {
  towerState: TowerState;
  changedIds?: Map<string, 'removed' | 'thinned' | 'kept'>;
  label: string;
}) {
  const scale = 0.22;
  const w = CANVAS_W * scale;
  const h = CANVAS_H * scale;
  const active = towerState.members.filter(m => m.active && !m.isGhost);

  return (
    <div className="flex flex-col items-center gap-1">
      <div className="text-xs font-semibold text-muted-foreground">{label}</div>
      <svg
        viewBox={`0 0 ${CANVAS_W} ${CANVAS_H}`}
        width={w}
        height={h}
        style={{ display: 'block', background: '#fdf6e3', borderRadius: 8, border: '1.5px solid #e5d9b6' }}
      >
        {/* Ground */}
        <rect x={0} y={GROUND_SVG_Y} width={CANVAS_W} height={CANVAS_H - GROUND_SVG_Y} fill="#d4c49a" />

        {/* Supports */}
        {towerState.supports.map(sp => {
          const n = towerState.nodes.find(nd => nd.id === sp.nodeId);
          if (!n) return null;
          const { x, y } = modelToSVG(n.pos);
          return (
            <polygon key={sp.id}
              points={`${x},${y} ${x - 10},${y + 16} ${x + 10},${y + 16}`}
              fill="#8b7355" stroke="#5a4a2a" strokeWidth={1.5}
            />
          );
        })}

        {/* Active members */}
        {active.map(m => {
          const nA = towerState.nodes.find(n => n.id === m.nodeAId);
          const nB = towerState.nodes.find(n => n.id === m.nodeBId);
          if (!nA || !nB) return null;
          const a = modelToSVG(nA.pos);
          const b = modelToSVG(nB.pos);

          let stroke = '#94a3b8'; // default grey
          let dashArray: string | undefined;
          let opacity = 1;

          if (changedIds) {
            const action = changedIds.get(m.id);
            if (action === 'removed') {
              stroke = '#ef4444'; dashArray = '12 6'; opacity = 0.5;
            } else if (action === 'thinned') {
              stroke = '#f59e0b';
            } else if (action === 'kept') {
              stroke = '#22c55e';
            } else {
              // Member appears in original but not in optimizer output (implicitly removed)
              stroke = '#ef4444'; dashArray = '12 6'; opacity = 0.4;
            }
          } else {
            // Current design — show utilization color
            stroke = '#6366f1';
          }

          return (
            <line key={m.id}
              x1={a.x} y1={a.y} x2={b.x} y2={b.y}
              stroke={stroke}
              strokeWidth={6 + (m.layers - 1) * 2}
              strokeDasharray={dashArray}
              strokeLinecap="round"
              opacity={opacity}
            />
          );
        })}
      </svg>

      {/* Legend for optimized sketch */}
      {changedIds && (
        <div className="flex flex-wrap gap-x-2 gap-y-0.5 text-[10px] text-muted-foreground justify-center">
          <span><span className="text-green-600 font-bold">■</span> kept</span>
          <span><span className="text-yellow-500 font-bold">■</span> thinned</span>
          <span><span className="text-red-500 font-bold">─ ─</span> removed</span>
        </div>
      )}
    </div>
  );
}

// ─── Main component ───────────────────────────────────────────────────────────
export default function OptimizeTab({ towerState, solverResult, towerHook, windForce = 2000 }: OptimizeTabProps) {
  const lens = useLearningLens();
  const [targetSF, setTargetSF] = useState(1.5);
  const [result, setResult] = useState<OptimizerResult | null>(null);
  const [running, setRunning] = useState(false);
  const [cancelRef] = useState<{ token: CancelToken | null }>({ token: null });
  const [rejected, setRejected] = useState(false);
  const [applied, setApplied] = useState(false);
  const [copiedSnap, setCopiedSnap] = useState<TowerStateSnapshot | null>(null);
  const [savedCopies, setSavedCopies] = useState<TowerStateSnapshot[]>(() => listSavedCopies());
  const [beatMode, setBeatMode] = useState(false);

  const childSF = solverResult?.isMechanism ? 0 : (solverResult?.safetyFactor ?? 0);
  const childCost = solverResult?.totalCost ?? 0;

  const handleRun = useCallback(() => {
    if (!solverResult || solverResult.isMechanism) return;
    const token = makeCancelToken();
    cancelRef.token = token;
    setRunning(true);
    setResult(null);
    setRejected(false);
    setApplied(false);
    setCopiedSnap(null);
    setBeatMode(false);

    setTimeout(() => {
      const r = runOptimizer(towerState, { targetSF, windForce, cancel: token });
      setResult(r);
      setRunning(false);
      cancelRef.token = null;
    }, 0);
  }, [towerState, solverResult, targetSF, windForce, cancelRef]);

  const handleCancel = useCallback(() => {
    if (cancelRef.token) cancelRef.token.cancelled = true;
  }, [cancelRef]);

  const handleApply = useCallback(() => {
    if (!result || !towerHook) return;
    towerHook.dispatch(result.optimizedState, 'optimize-apply');
    setApplied(true);
    setResult(null);
  }, [result, towerHook]);

  const handleReject = useCallback(() => {
    setRejected(true);
    setResult(null);
  }, []);

  /** Save a loadable snapshot of the optimized design. Uses towerHook.save() so
   *  the snapshot is a full TowerStateSnapshot that can be restored via towerHook.restore(). */
  const handleCopy = useCallback(() => {
    if (!result || !towerHook) return;
    // Temporarily dispatch the optimized state, save its snapshot, then undo.
    // Simpler: build the snapshot directly (same shape as towerHook.save()).
    const snap: TowerStateSnapshot = {
      state: result.optimizedState,
      timestamp: Date.now(),
      label: `Computer's optimized design — $${result.optimizedCost.toFixed(0)}, SF ${result.achievedSF.toFixed(2)}`,
    };
    saveSnapshotToStorage(snap);
    setCopiedSnap(snap);
    setSavedCopies(listSavedCopies());
  }, [result, towerHook]);

  const handleRestoreCopy = useCallback((snap: TowerStateSnapshot) => {
    if (!towerHook) return;
    towerHook.restore(snap);
  }, [towerHook]);

  const handleDeleteCopy = useCallback((ts: number) => {
    deleteSavedCopy(ts);
    setSavedCopies(listSavedCopies());
    if (copiedSnap?.timestamp === ts) setCopiedSnap(null);
  }, [copiedSnap]);

  const handleTryToBeat = useCallback(() => {
    setBeatMode(true);
    setResult(null);
  }, []);

  // Build changedIds map for the optimized sketch
  const changedIds = result
    ? new Map(result.changes.map(c => [c.memberId, c.action as 'removed' | 'thinned' | 'kept']))
    : undefined;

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
      {/* Feedback banners */}
      {applied && (
        <div className="p-3 bg-green-50 border border-green-300 rounded-lg text-sm text-green-800 font-medium">
          ✅ Computer's optimized design applied! Your tower has been updated.
          Check the Build tab to see the changes.
        </div>
      )}
      {rejected && (
        <div className="p-3 bg-muted rounded-lg text-sm text-muted-foreground">
          Optimization rejected — your original design is untouched. Run again when ready.
        </div>
      )}
      {copiedSnap && (
        <div className="p-3 bg-blue-50 border border-blue-200 rounded-lg text-sm text-blue-800">
          📋 Optimized design saved as "<span className="font-semibold">{copiedSnap.label}</span>".
          Load it from the <strong>Saved Copies</strong> panel below. Your current design is unchanged.
        </div>
      )}
      {beatMode && (
        <div className="p-3 bg-yellow-50 border border-yellow-300 rounded-lg text-sm text-yellow-800">
          🎯 Challenge mode! Go to the <strong>Build tab</strong> and try to design a tower that costs less
          than the computer's result while keeping SF ≥ {f2(targetSF)}. Your original design is safe!
        </div>
      )}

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
              {/* Side-by-side tower sketches */}
              <div>
                <h4 className="font-bold text-sm text-muted-foreground uppercase tracking-wide mb-2">
                  Design comparison
                </h4>
                <div className="flex justify-around items-start gap-4 p-4 bg-muted/30 rounded-xl border">
                  <TowerSketch
                    towerState={towerState}
                    label="Your design"
                  />
                  <div className="flex flex-col items-center justify-center gap-1 text-muted-foreground self-center">
                    <span className="text-2xl">vs</span>
                    {result.savings > 0 && (
                      <span className="text-xs font-semibold text-green-700">
                        −${result.savings.toFixed(0)} saved
                      </span>
                    )}
                  </div>
                  <TowerSketch
                    towerState={result.optimizedState}
                    changedIds={changedIds}
                    label="Computer's design"
                  />
                </div>
              </div>

              {/* Computer's headline */}
              <div className={`p-4 rounded-xl border-2 space-y-2 ${childWins ? 'border-primary bg-primary/5' : 'border-muted'}`}>
                <div className="flex items-center gap-2">
                  <span className="text-xl">{childWins ? '🏆' : '🤖'}</span>
                  <span className="font-bold text-base">
                    {childWins ? 'You beat the computer! 🎉' : "Computer's optimized design"}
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
                    The computer saved ${result.savings.toFixed(0)} by
                    {removedCount > 0 ? ` removing ${removedCount} member${removedCount > 1 ? 's' : ''}` : ''}
                    {removedCount > 0 && thinnedCount > 0 ? ' and' : ''}
                    {thinnedCount > 0 ? ` thinning ${thinnedCount} member${thinnedCount > 1 ? 's' : ''}` : ''}.
                  </p>
                )}
              </div>

              {/* Change list */}
              {lens !== 'picture' && (
                <div className="space-y-2">
                  <h4 className="font-bold text-sm text-muted-foreground uppercase tracking-wide">What the computer changed</h4>
                  <div className="space-y-1 max-h-48 overflow-y-auto pr-1">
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
                          reason={c.reason}
                        />
                      ))}
                  </div>
                </div>
              )}

              {/* ── Five action buttons ── */}
              <div className="space-y-2">
                <h4 className="font-bold text-sm text-muted-foreground uppercase tracking-wide">What would you like to do?</h4>
                <div className="flex flex-wrap gap-2">
                  {/* Apply */}
                  {towerHook && !childWins && (
                    <button
                      onClick={handleApply}
                      className="px-4 py-2 bg-green-600 text-white rounded-lg font-bold text-sm hover:bg-green-700 transition flex items-center gap-1.5"
                      title="Replace your current design with the computer's optimized version"
                    >
                      ✅ Apply
                    </button>
                  )}
                  {/* Reject */}
                  <button
                    onClick={handleReject}
                    className="px-4 py-2 bg-muted text-muted-foreground rounded-lg font-bold text-sm hover:bg-muted/80 transition flex items-center gap-1.5"
                    title="Dismiss the result and keep your original design"
                  >
                    ✕ Reject
                  </button>
                  {/* Copy as New Design */}
                  {towerHook && (
                    <button
                      onClick={handleCopy}
                      disabled={!!copiedSnap}
                      className="px-4 py-2 bg-blue-500 text-white rounded-lg font-bold text-sm hover:bg-blue-600 disabled:opacity-50 transition flex items-center gap-1.5"
                      title="Save the optimized design as a loadable copy (your design stays unchanged)"
                    >
                      📋 {copiedSnap ? 'Saved!' : 'Copy as New Design'}
                    </button>
                  )}
                  {/* Try to Beat It */}
                  {!childWins && (
                    <button
                      onClick={handleTryToBeat}
                      className="px-4 py-2 bg-yellow-500 text-white rounded-lg font-bold text-sm hover:bg-yellow-600 transition flex items-center gap-1.5"
                      title="Go to Build tab and try to design a cheaper tower yourself"
                    >
                      🎯 Try to Beat It
                    </button>
                  )}
                </div>
                <p className="text-xs text-muted-foreground">
                  <strong>Apply</strong> replaces your design ·
                  <strong> Reject</strong> keeps yours ·
                  <strong> Copy</strong> saves both ·
                  <strong> Try to Beat It</strong> challenges you to do better
                </p>
              </div>

              {/* Challenge prompt if child wins */}
              {childWins && (
                <div className="p-3 bg-primary/5 border border-primary rounded-lg text-sm">
                  <div className="font-bold text-primary mb-1">🏆 You already beat the computer!</div>
                  <p className="text-muted-foreground">
                    Your design (${childCost.toFixed(0)}) is cheaper than the computer's (${result.optimizedCost.toFixed(0)})
                    while meeting SF ≥ {f2(targetSF)}. Excellent engineering!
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

      {/* ── Saved Copies panel — always visible when copies exist ── */}
      {savedCopies.length > 0 && towerHook && (
        <div className="border-2 border-blue-200 rounded-xl p-3 space-y-2">
          <h4 className="font-bold text-sm text-blue-700 flex items-center gap-1.5">
            📂 Saved Copies
            <span className="text-xs font-normal text-muted-foreground ml-1">
              — load any into the Build tab (replaces current design; undoable)
            </span>
          </h4>
          <div className="space-y-1 max-h-40 overflow-y-auto pr-1">
            {savedCopies.map(snap => (
              <div key={snap.timestamp} className="flex items-center gap-2 rounded-lg border border-blue-100 bg-blue-50 px-3 py-1.5">
                <div className="flex-1 min-w-0">
                  <div className="text-xs font-semibold text-blue-900 truncate">{snap.label}</div>
                  <div className="text-xs text-muted-foreground">{formatDate(snap.timestamp)}</div>
                </div>
                <button
                  onClick={() => handleRestoreCopy(snap)}
                  className="px-2 py-1 bg-blue-600 text-white rounded text-xs font-bold hover:bg-blue-700 transition shrink-0"
                  title="Load this design into the Build tab"
                >
                  Load
                </button>
                <button
                  onClick={() => handleDeleteCopy(snap.timestamp)}
                  className="px-1.5 py-1 text-muted-foreground hover:text-red-600 rounded text-xs transition shrink-0"
                  title="Delete this saved copy"
                >
                  ✕
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
