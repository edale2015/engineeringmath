import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Slider } from '@/components/ui/slider';
import { Label } from '@/components/ui/label';
import ProjectShell from '@/components/ProjectShell';
import { useAppState, updateProjectSession } from '@/lib/stateStore';
import type { AnalysisResult } from '@/lib/stateStore';

export default function CandyTower() {
  const [state] = useAppState();
  const [stories, setStories] = useState(3);
  const [columnThickness, setColumnThickness] = useState(0.3);
  const [braceAngle, setBraceAngle] = useState(45);
  const [lateralLoad, setLateralLoad] = useState(2000);

  const calculate = (): AnalysisResult => {
    const storyHeight = 3;
    const totalHeight = stories * storyHeight;
    const columnArea = columnThickness * columnThickness;
    const weight = stories * 5000;
    
    const overturningMoment = lateralLoad * totalHeight;
    const resistingMoment = 0.9 * weight * 2;
    const safetyFactor = resistingMoment / overturningMoment;
    
    const columnStress = lateralLoad / columnArea;
    const allowableStress = 50000000;
    const stressSF = allowableStress / columnStress;
    
    const minSF = Math.min(safetyFactor, stressSF);
    
    return {
      safe: minSF >= 1.0,
      safetyFactor: minSF,
      cost: stories * 100 + columnThickness * 500,
      materialUsed: stories * columnThickness,
      performance: totalHeight,
      metrics: {
        Height: `${totalHeight} m`,
        'Overturning Moment': `${overturningMoment.toFixed(0)} N⋅m`,
        'Resisting Moment': `${resistingMoment.toFixed(0)} N⋅m`,
        'Column Stress': `${(columnStress / 1e6).toFixed(2)} MPa`,
      },
      failures: minSF < 1.0 ? [{
        mode: minSF === safetyFactor ? 'Overturning' : 'Column Buckling',
        partId: null,
        demand: minSF === safetyFactor ? overturningMoment : columnStress,
        capacity: minSF === safetyFactor ? resistingMoment : allowableStress,
        utilization: minSF === safetyFactor ? overturningMoment / resistingMoment : columnStress / allowableStress,
        explanation: minSF === safetyFactor ? 'Tower will tip over' : 'Column will buckle',
        suggestedRepair: minSF === safetyFactor ? 'Increase base width or reduce height' : 'Increase column thickness',
      }] : [],
      substitutions: [
        { formula: 'M_o = F × H', substitution: `${lateralLoad} × ${totalHeight}`, result: overturningMoment.toFixed(0), unit: 'N⋅m' },
        { formula: 'M_r = 0.9 × W × B/2', substitution: `0.9 × ${weight} × 2`, result: resistingMoment.toFixed(0), unit: 'N⋅m' },
      ],
      recommendations: [],
    };
  };

  const result = calculate();

  return (
    <ProjectShell
      projectId="candy-tower"
      title="Candy Tower"
      safetyFactor={result.safetyFactor}
      cost={result.cost}
      buildTab={
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="space-y-4">
            <div>
              <Label>Stories: {stories}</Label>
              <Slider value={[stories]} onValueChange={([v]) => setStories(v)} min={1} max={6} step={1} />
            </div>
            <div>
              <Label>Column Thickness (m): {columnThickness.toFixed(2)}</Label>
              <Slider value={[columnThickness]} onValueChange={([v]) => setColumnThickness(v)} min={0.1} max={0.6} step={0.05} />
            </div>
            <div>
              <Label>Brace Angle (°): {braceAngle}</Label>
              <Slider value={[braceAngle]} onValueChange={([v]) => setBraceAngle(v)} min={30} max={60} step={5} />
            </div>
            <div>
              <Label>Lateral Load (N): {lateralLoad}</Label>
              <Slider value={[lateralLoad]} onValueChange={([v]) => setLateralLoad(v)} min={500} max={5000} step={100} />
            </div>
          </div>
          <div className="lg:col-span-2 bg-muted rounded-lg p-4">
            <svg width="100%" height="500" viewBox="0 0 400 500">
              <rect x="0" y="480" width="400" height="20" fill="#8B6914" />
              {Array.from({ length: stories }).map((_, i) => (
                <g key={i}>
                  <rect x="150" y={460 - i * 60} width={columnThickness * 100} height="60" fill={result.safe ? '#06A77D' : '#E63946'} stroke="#000" strokeWidth="2" />
                  <rect x={250 - columnThickness * 100} y={460 - i * 60} width={columnThickness * 100} height="60" fill={result.safe ? '#06A77D' : '#E63946'} stroke="#000" strokeWidth="2" />
                  <line x1="150" y1={460 - i * 60} x2={250 - columnThickness * 100 + columnThickness * 100} y2={480 - i * 60} stroke="#333" strokeWidth="3" />
                </g>
              ))}
              <line x1="300" y1={400} x2={300 + lateralLoad / 20} y2={400} stroke="#FF6B35" strokeWidth="4" markerEnd="url(#arrow)" />
            </svg>
          </div>
        </div>
      }
      testTab={<div className="text-center py-12">Run test to see tower under lateral load</div>}
      mathTab={
        <div className="space-y-4">
          {result.substitutions.map((sub, idx) => (
            <div key={idx} className="p-4 bg-muted rounded-lg">
              <div className="font-mono text-lg font-bold">{sub.formula}</div>
              <div className="font-mono">{sub.substitution}</div>
              <div className="font-mono text-xl text-primary">= {sub.result} {sub.unit}</div>
            </div>
          ))}
        </div>
      }
      workedExampleTab={<div className="p-4">Example: A 4-story tower with 0.4m columns...</div>}
      calculusTab={<div className="p-4">Derivative: dM/dH shows moment sensitivity to height...</div>}
      optimizeTab={<div className="p-4">Optimize for maximum height at minimum cost...</div>}
    />
  );
}
