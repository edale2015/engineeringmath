import { useState, useCallback, useMemo } from 'react';
import ProjectShell from '@/components/ProjectShell';
import TrussCanvas, { totalCost } from '@/components/TrussCanvas';
import TestTab from '@/components/TestTab';
import MathTab from '@/components/MathTab';
import WorkedExampleTab from '@/components/WorkedExampleTab';
import CalculusTab from '@/components/CalculusTab';
import OptimizeTab from '@/components/OptimizeTab';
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

  const cost = totalCost(state);

  // Real safety factor from truss solver; fall back to 0 if no structure yet
  const safetyFactor = solverResult
    ? (solverResult.isMechanism ? 0 : solverResult.safetyFactor)
    : 0;

  /**
   * Doll pose logic:
   *   - mechanism or SF < 1    → wave (alarmed, arms up saying "something's wrong")
   *   - loaded (test running)  → inspect (looking closely)
   *   - SF ≥ 1.5               → celebrate (arms raised, tower is great!)
   *   - SF ≥ 1.0               → idle
   *   - nothing built          → idle
   */
  const dollPose = useMemo((): 'idle' | 'wave' | 'celebrate' | 'inspect' | 'measuring' => {
    if (!solverResult) return 'idle';
    if (solverResult.isMechanism || safetyFactor < 1) return 'wave';
    if (safetyFactor >= 1.5) return 'celebrate';
    return 'idle';
  }, [solverResult, safetyFactor]);

  return (
    <ProjectShell
      projectId="candy-tower"
      title="🍬 Candy Tower"
      safetyFactor={safetyFactor}
      cost={cost}
      dollPose={dollPose}
      buildTab={
        <TrussCanvas
          towerHook={towerHook}
          onSolverResult={handleSolverResult}
        />
      }
      testTab={<TestTab towerState={state} />}
      mathTab={<MathTab towerState={state} solverResult={solverResult} />}
      workedExampleTab={<WorkedExampleTab towerState={state} solverResult={solverResult} />}
      calculusTab={<CalculusTab towerState={state} solverResult={solverResult} />}
      optimizeTab={<OptimizeTab towerState={state} solverResult={solverResult} />}
    />
  );
}
