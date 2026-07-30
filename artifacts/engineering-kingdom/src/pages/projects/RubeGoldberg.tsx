import { useState } from 'react';
import { Slider } from '@/components/ui/slider';
import { Label } from '@/components/ui/label';
import ProjectShell from '@/components/ProjectShell';
import type { AnalysisResult } from '@/lib/stateStore';

export default function RubeGoldberg() {
  const [stages, setStages] = useState(5);
  const [initialEnergy, setInitialEnergy] = useState(100);
  const [stageEfficiency, setStageEfficiency] = useState(0.85);

  const calculate = (): AnalysisResult => {
    const finalEnergy = initialEnergy * Math.pow(stageEfficiency, stages);
    const requiredFinal = 20;
    const sf = finalEnergy / requiredFinal;
    
    return {
      safe: sf >= 1.0,
      safetyFactor: sf,
      cost: stages * 50 + initialEnergy * 2,
      materialUsed: stages,
      performance: finalEnergy,
      metrics: { 'Initial Energy': `${initialEnergy} J`, 'Final Energy': `${finalEnergy.toFixed(1)} J`, Stages: stages, 'Avg Efficiency': `${(stageEfficiency * 100).toFixed(0)}%` },
      failures: [],
      substitutions: [],
      recommendations: [],
    };
  };

  const result = calculate();

  return (
    <ProjectShell projectId="rube-goldberg" title="Rube Goldberg Machine" safetyFactor={result.safetyFactor} cost={result.cost}
      buildTab={<div className="grid grid-cols-1 lg:grid-cols-3 gap-6"><div className="space-y-4"><div><Label>Stages: {stages}</Label><Slider value={[stages]} onValueChange={([v]) => setStages(v)} min={3} max={8} step={1} /></div><div><Label>Initial Energy (J): {initialEnergy}</Label><Slider value={[initialEnergy]} onValueChange={([v]) => setInitialEnergy(v)} min={50} max={300} step={10} /></div><div><Label>Stage Efficiency: {(stageEfficiency * 100).toFixed(0)}%</Label><Slider value={[stageEfficiency]} onValueChange={([v]) => setStageEfficiency(v)} min={0.7} max={0.95} step={0.01} /></div></div><div className="lg:col-span-2 bg-muted rounded-lg p-4"><svg width="100%" height="300" viewBox="0 0 600 300">{Array.from({ length: stages }).map((_, i) => (<g key={i}><rect x={50 + i * 100} y={100 + i * 20} width="60" height="40" fill={result.safe ? '#4ECDC4' : '#E63946'} stroke="#000" strokeWidth="2" rx="5" /><text x={60 + i * 100} y={125 + i * 20} fontSize="10" fill="#000">{i + 1}</text>{i < stages - 1 && <line x1={110 + i * 100} y1={120 + i * 20} x2={150 + i * 100} y2={120 + (i + 1) * 20} stroke="#FF6B35" strokeWidth="3" markerEnd="url(#arrow)" />}</g>))}</svg></div></div>}
      testTab={<div className="p-4">Rube Goldberg energy cascade test...</div>}
      mathTab={<div className="p-4">E_final = E_initial × η^n energy cascade...</div>}
      workedExampleTab={<div className="p-4">Example: 5 stages at 80% efficiency each...</div>}
      calculusTab={<div className="p-4">dE/dn shows energy loss per stage...</div>}
      optimizeTab={<div className="p-4">Deliver 20J final energy with minimum stages...</div>}
    />
  );
}
