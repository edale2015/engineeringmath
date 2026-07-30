import { useEffect } from 'react';
import ProjectShell from '@/components/ProjectShell';
import TrussCanvas, { totalCost } from '@/components/TrussCanvas';
import { useTowerState } from '@/lib/hooks/useTowerState';

export default function CandyTower() {
  const towerHook = useTowerState();
  const { state } = towerHook;

  // Compute a placeholder safety factor from cost/member count until solver is wired in 5C
  const memberCount = state.members.filter(m => m.active && !m.isGhost).length;
  const cost = totalCost(state);
  // Placeholder SF: decreases as load increases (overturning model from old slider approach)
  // This will be replaced by the real truss solver in Task 5C
  const placeholderSF = memberCount >= 4 ? 1.5 : memberCount > 0 ? 1.0 : 0.0;

  return (
    <ProjectShell
      projectId="candy-tower"
      title="🍬 Candy Tower"
      safetyFactor={placeholderSF}
      cost={cost}
      buildTab={<TrussCanvas towerHook={towerHook} />}
      testTab={
        <div className="text-center py-12 space-y-2">
          <div className="text-4xl">🐒</div>
          <div className="text-lg font-bold text-gray-700">Build your tower first, then test it!</div>
          <p className="text-sm text-muted-foreground">
            Use the Build tab to drag columns, beams, and braces into your tower.<br />
            Then come back here to unleash the monkey, wolf, and more.
          </p>
          <div className="text-xs text-gray-400 mt-4">
            Animated load actors and progressive failure arrive in the next update.
          </div>
        </div>
      }
      mathTab={
        <div className="space-y-4">
          <div className="p-4 bg-muted rounded-lg">
            <div className="font-mono text-lg font-bold text-primary">Build the tower in the Build tab</div>
            <p className="text-sm text-muted-foreground mt-1">
              Select any diagonal brace to see live geometry equations (dx, dy, L, θ) in the Build tab.
              Full Math tab with equilibrium equations and force-body diagrams arrives with the solver in the next update.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-3 text-sm">
            <div className="p-3 bg-muted rounded-lg">
              <div className="font-mono font-bold">Members placed</div>
              <div className="text-2xl font-bold text-primary">{memberCount}</div>
            </div>
            <div className="p-3 bg-muted rounded-lg">
              <div className="font-mono font-bold">Total cost</div>
              <div className="text-2xl font-bold text-primary">${cost.toFixed(0)}</div>
            </div>
          </div>
        </div>
      }
      workedExampleTab={
        <div className="p-4 space-y-3">
          <p className="text-sm text-muted-foreground">
            Build a tower in the Build tab. The Worked Example tab will generate a complete
            step-by-step problem from your actual structure once the truss solver is connected.
          </p>
          <div className="bg-muted rounded-lg p-4 text-sm">
            <strong>Preview:</strong> Once you build a tower with, say, 4 columns and 2 diagonal braces,
            the solver will compute the axial force in each member, the safety factor, and show you
            the full substitution: <code>σ = F/A → ... MPa</code>.
          </div>
        </div>
      }
      calculusTab={
        <div className="p-4 space-y-3">
          <p className="text-sm text-muted-foreground">
            The Calculus tab will show derivatives and integrals from your actual tower design
            once the truss solver is connected.
          </p>
          <div className="bg-muted rounded-lg p-4 text-sm font-mono">
            <div>Derivative: dSF/dA — how much does safety factor improve per cm² of member area?</div>
            <div className="mt-2">Integral: ∫q(y)dy — total wind force accumulated over tower height</div>
            <div className="mt-2">Partial: ∂M_o/∂H — sensitivity of overturning moment to height</div>
          </div>
        </div>
      }
      optimizeTab={
        <div className="p-4 space-y-3">
          <p className="text-sm text-muted-foreground">
            Build your tower first! The Optimize tab will find the cheapest design that still
            passes a safety requirement, and let you compare against the computer's solution.
          </p>
        </div>
      }
    />
  );
}
