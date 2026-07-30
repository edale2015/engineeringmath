/**
 * WorkedExampleTab.tsx — Generates a complete step-by-step worked problem
 * from the child's actual tower structure and solver result.
 */

import { useMemo } from 'react';
import type { TowerState, SolverResult } from '@/lib/engines/towerModel';
import { modelToSVG, CANVAS_W, CANVAS_H, GROUND_SVG_Y } from '@/lib/engines/trussHelpers';
import { generateWorkedExample, WorkedExampleError } from '@/lib/engines/workedExampleEngine';
import { useLearningLens } from '@/lib/hooks/useLearningLens';

interface WorkedExampleTabProps {
  towerState: TowerState;
  solverResult: SolverResult | null;
}

// Total wind applied to the loaded state (read from node forces)
function measuredWind(s: TowerState): number {
  return s.nodes.reduce((sum, n) => sum + Math.max(0, n.fx), 0);
}

// Tiny tower thumbnail highlighting one member
function TowerThumb({ towerState, solverResult, highlightId }: {
  towerState: TowerState;
  solverResult: SolverResult;
  highlightId: string;
}) {
  const scale = 0.35;
  const w = CANVAS_W * scale, h = CANVAS_H * scale;
  const active = towerState.members.filter(m => m.active && !m.isGhost);

  return (
    <svg viewBox={`0 0 ${CANVAS_W} ${CANVAS_H}`} width={w} height={h}
      style={{ display: 'block', background: '#fdf6e3', borderRadius: 6, border: '1px solid #e5d9b6' }}>
      {/* ground */}
      <rect x={0} y={GROUND_SVG_Y} width={CANVAS_W} height={CANVAS_H - GROUND_SVG_Y} fill="#d4c49a" />
      {/* supports */}
      {towerState.supports.map(sp => {
        const n = towerState.nodes.find(nd => nd.id === sp.nodeId);
        if (!n) return null;
        const { x, y } = modelToSVG(n.pos);
        return <polygon key={sp.id} points={`${x},${y} ${x - 10},${y + 16} ${x + 10},${y + 16}`}
          fill="#8b7355" stroke="#5a4a2a" strokeWidth={1.5} />;
      })}
      {/* members */}
      {active.map(m => {
        const nA = towerState.nodes.find(n => n.id === m.nodeAId);
        const nB = towerState.nodes.find(n => n.id === m.nodeBId);
        if (!nA || !nB) return null;
        const a = modelToSVG(nA.pos), b = modelToSVG(nB.pos);
        const isHl = m.id === highlightId;
        const util = solverResult.members[m.id]?.utilization ?? 0;
        const stroke = isHl ? '#fbbf24' : util >= 0.8 ? '#f97316' : util >= 0.5 ? '#eab308' : '#22c55e';
        return <line key={m.id} x1={a.x} y1={a.y} x2={b.x} y2={b.y}
          stroke={stroke} strokeWidth={isHl ? 9 : 5} strokeLinecap="round"
          opacity={isHl ? 1 : 0.7} />;
      })}
    </svg>
  );
}

export default function WorkedExampleTab({ towerState, solverResult }: WorkedExampleTabProps) {
  const lens = useLearningLens();

  const wind = measuredWind(towerState);
  const { example, errorHint } = useMemo(() => {
    if (!solverResult || solverResult.isMechanism) return { example: null, errorHint: null };
    try {
      return { example: generateWorkedExample(towerState, solverResult, wind || 2000), errorHint: null };
    } catch (err) {
      if (err instanceof WorkedExampleError) {
        return { example: null, errorHint: err.hint };
      }
      console.error('[WorkedExampleTab] generateWorkedExample threw:', err);
      return { example: null, errorHint: 'Something went wrong generating the example — try rebuilding your tower.' };
    }
  }, [towerState, solverResult, wind]);

  // Guard states
  if (!solverResult) {
    return (
      <div className="p-4 bg-muted rounded-lg space-y-2">
        <div className="font-mono text-lg font-bold text-primary">🏗️ Build your tower first</div>
        <p className="text-sm text-muted-foreground">
          Add columns and diagonal braces in the Build tab, then come back here for a
          step-by-step worked example generated from your actual design.
        </p>
      </div>
    );
  }
  if (solverResult.isMechanism) {
    return (
      <div className="p-4 bg-red-50 border border-red-200 rounded-lg space-y-2">
        <div className="font-bold text-red-700">⚠️ Fix the mechanism first</div>
        <p className="text-sm text-muted-foreground">
          Add a diagonal brace to every unbraced rectangular bay in the <strong>Build</strong> tab.
        </p>
      </div>
    );
  }
  if (!example) {
    const hint = errorHint ?? 'Your tower needs at least two members and a wind load before a worked example can be generated.';
    return (
      <div className="p-4 bg-amber-50 border border-amber-200 rounded-lg space-y-2">
        <div className="font-bold text-amber-800">🔍 Can't generate a worked example yet</div>
        <p className="text-sm text-amber-900">{hint}</p>
        <p className="text-xs text-muted-foreground mt-1">
          Once your tower has columns, at least one diagonal brace, and a wind load applied,
          a full step-by-step stress check will appear here automatically.
        </p>
      </div>
    );
  }

  const safeColor = example.safeOrNot === 'safe' ? 'green' : example.safeOrNot === 'warning' ? 'orange' : 'red';
  const safeBg = { safe: 'bg-green-50 border-green-300', warning: 'bg-orange-50 border-orange-300', failed: 'bg-red-50 border-red-300' }[example.safeOrNot];

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-start gap-4">
        <div className="flex-1">
          <h2 className="text-lg font-bold text-primary">{example.title}</h2>
          <p className="text-sm text-muted-foreground mt-1">{example.scenario}</p>
          {lens !== 'picture' && (
            <div className="mt-2 text-xs font-mono bg-muted px-3 py-1 rounded inline-block">
              Most-loaded member: <span className="text-primary font-bold">{example.memberLabel}</span>
            </div>
          )}
        </div>
        {/* Thumbnail */}
        <TowerThumb
          towerState={towerState}
          solverResult={solverResult}
          highlightId={example.memberId}
        />
      </div>

      {/* Steps */}
      <div className="space-y-3">
        {example.steps.map((step, i) => {
          // Picture Play: only show emoji + one-line content, no math
          if (lens === 'picture') {
            return (
              <div key={i} className="flex items-start gap-3 p-2 bg-muted/40 rounded-lg">
                <span className="text-2xl">{step.emoji}</span>
                <div>
                  <div className="text-xs font-semibold text-muted-foreground">{step.label}</div>
                  <div className="text-sm">{step.content}</div>
                  {step.result && (
                    <div className="text-sm font-bold text-primary mt-0.5">{step.result}</div>
                  )}
                </div>
              </div>
            );
          }
          return (
            <div key={i} className="p-3 bg-muted/40 rounded-lg border-l-4"
              style={{ borderLeftColor: i === example.steps.length - 1 ? (safeColor === 'green' ? '#22c55e' : safeColor === 'orange' ? '#f97316' : '#dc2626') : '#6366f1' }}>
              <div className="flex items-center gap-2 mb-1">
                <span className="text-lg">{step.emoji}</span>
                <span className="font-bold text-sm">{step.label}</span>
                {step.result && (
                  <span className="ml-auto font-mono text-sm font-bold text-primary">{step.result}</span>
                )}
              </div>
              <p className="text-sm text-muted-foreground">{step.content}</p>
              {step.math && lens === 'engineer' && (
                <pre className="mt-2 text-xs font-mono bg-background/80 px-3 py-2 rounded border whitespace-pre-wrap">{step.math}</pre>
              )}
              {step.math && lens === 'builder' && step.result && (
                <div className="mt-1 text-xs font-mono bg-background/80 px-2 py-1 rounded">
                  {step.math.split('\n').slice(-1)[0]}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Final answer */}
      <div className={`p-4 rounded-lg border-2 ${safeBg}`}>
        <div className="font-bold text-base mb-1">
          {example.safeOrNot === 'safe' ? '🏆 ' : example.safeOrNot === 'warning' ? '⚠️ ' : '💥 '}
          Final Answer
        </div>
        <p className="text-sm font-mono">{example.finalAnswer}</p>
        {lens !== 'picture' && (
          <p className="text-xs text-muted-foreground mt-2 italic">{example.safetyMessage}</p>
        )}
      </div>

      {/* Project link */}
      <div className="p-3 bg-blue-50 border border-blue-200 rounded-lg text-sm text-blue-800">
        💡 {example.projectLink}
      </div>
    </div>
  );
}
