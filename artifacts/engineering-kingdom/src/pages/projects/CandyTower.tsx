import { useState, useCallback, useMemo, useEffect } from 'react';
import ProjectShell from '@/components/ProjectShell';
import TrussCanvas, { totalCost } from '@/components/TrussCanvas';
import TestTab from '@/components/TestTab';
import MathTab from '@/components/MathTab';
import WorkedExampleTab from '@/components/WorkedExampleTab';
import CalculusTab from '@/components/CalculusTab';
import OptimizeTab from '@/components/OptimizeTab';
import FormulaDock from '@/components/FormulaDock';
import { useTowerState } from '@/lib/hooks/useTowerState';
import { DEMO_STATES } from '@/lib/candyTowerDemoStates';
import { solve, applyWindLoad } from '@/lib/engines/trussEngine';
import type { SolverResult } from '@/lib/engines/towerModel';
import type { DollPose } from '@/components/DollAvatar';

/**
 * Returns a pre-built demo tower when ?demo=N is present in the URL.
 * Pass storageKey=undefined to avoid overwriting the child's real design.
 */
function useDemoParam() {
  if (typeof window === 'undefined') return { demoState: undefined, isDemo: false };
  const demoN = new URLSearchParams(window.location.search).get('demo');
  const demoState = demoN ? DEMO_STATES[demoN] : undefined;
  return { demoState, isDemo: !!demoState };
}

export default function CandyTower() {
  const { demoState, isDemo } = useDemoParam();
  const towerHook = useTowerState(demoState, isDemo ? undefined : 'candy-tower-design');
  const { state } = towerHook;
  const [solverResult, setSolverResult] = useState<SolverResult | null>(null);
  /** Member id that MathTab has asked to glow in the canvas, or null. */
  const [highlightedMathId, setHighlightedMathId] = useState<string | null>(null);
  /** Member id currently selected in the canvas — lifted for FormulaDock. */
  const [selectedMemberId, setSelectedMemberId] = useState<string | null>(null);
  /** Active tab — lifted from ProjectShell so FormulaDock knows when to appear. */
  const [activeTab, setActiveTab] = useState('build');

  /**
   * Shared wind force — lifted from TrussCanvas so every tab uses the same value.
   * Default 2 kN; slider lives in TrussCanvas but the value lives here.
   */
  const [windForce, setWindForce] = useState(2000); // N

  /**
   * Eagerly compute the solver result whenever the tower state or wind force changes.
   * This ensures Math / Example / Calculus / Optimize tabs always have a result
   * even when the Build tab (and TrussCanvas) is not mounted.
   * TrussCanvas.onSolverResult will call setSolverResult again with the same
   * windForce value — the last write wins (idempotent).
   */
  useEffect(() => {
    const activeMembers = state.members.filter(m => m.active && !m.isGhost);
    if (activeMembers.length === 0) {
      setSolverResult(null);
      return;
    }
    try {
      const withWind = applyWindLoad(state, windForce);
      setSolverResult(solve(withWind));
    } catch {
      setSolverResult(null);
    }
  }, [state, windForce]);

  // Accepts null so that clearing all members resets SF to 0 in the header
  const handleSolverResult = useCallback((r: SolverResult | null) => {
    setSolverResult(r);
  }, []);

  const cost = totalCost(state);

  // Real safety factor from truss solver; fall back to 0 if no structure yet
  const safetyFactor = solverResult
    ? (solverResult.isMechanism ? 0 : solverResult.safetyFactor)
    : 0;

  /**
   * Doll pose logic — full 11-pose set used in the header avatar.
   *   nothing built   → inspecting
   *   mechanism       → surprised
   *   SF < 1          → warning
   *   SF 1–1.5        → calculating
   *   SF 1.5–5        → celebrating
   *   SF ≥ 5          → celebrating (very strong — Candy Queen will love this!)
   */
  const dollPose = useMemo((): DollPose => {
    if (!solverResult) return 'inspecting';
    if (solverResult.isMechanism) return 'surprised';
    if (safetyFactor < 1)   return 'warning';
    if (safetyFactor >= 1.5) return 'celebrating';
    return 'calculating';
  }, [solverResult, safetyFactor]);

  /** FormulaDock is visible in Build and Test tabs only. */
  const showFormulaDock = activeTab === 'build' || activeTab === 'test';

  return (
    <>
      <ProjectShell
        projectId="candy-tower"
        title="🍬 Candy Tower"
        safetyFactor={safetyFactor}
        cost={cost}
        dollPose={dollPose}
        onTabChange={setActiveTab}
        buildTab={
          <TrussCanvas
            towerHook={towerHook}
            onSolverResult={handleSolverResult}
            highlightedMathId={highlightedMathId}
            windForce={windForce}
            setWindForce={setWindForce}
            onMemberSelect={setSelectedMemberId}
          />
        }
        testTab={<TestTab towerState={state} />}
        mathTab={
          <MathTab
            towerState={state}
            solverResult={solverResult}
            onHighlight={setHighlightedMathId}
            highlightedMathId={highlightedMathId}
            windForce={windForce}
          />
        }
        workedExampleTab={
          <WorkedExampleTab
            towerState={state}
            solverResult={solverResult}
            windForce={windForce}
          />
        }
        calculusTab={
          <CalculusTab
            towerState={state}
            solverResult={solverResult}
            windForce={windForce}
          />
        }
        optimizeTab={
          <OptimizeTab
            towerState={state}
            solverResult={solverResult}
            towerHook={towerHook}
            windForce={windForce}
          />
        }
      />

      {/* Live Formula Workspace dock — fixed overlay shown in Build and Test tabs */}
      {showFormulaDock && (
        <FormulaDock
          towerState={state}
          solverResult={solverResult}
          windForce={windForce}
          setWindForce={setWindForce}
          selectedMemberId={selectedMemberId}
          towerHook={towerHook}
          onHighlight={setHighlightedMathId}
          highlightedId={highlightedMathId}
        />
      )}
    </>
  );
}
