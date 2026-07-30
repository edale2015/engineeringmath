import { useState } from 'react';
import { Slider } from '@/components/ui/slider';
import { Label } from '@/components/ui/label';
import ProjectShell from '@/components/ProjectShell';
import type { AnalysisResult } from '@/lib/stateStore';

export default function PendulumClock() {
  const [length, setLength] = useState(1);
  const [bobMass, setBobMass] = useState(0.5);

  const calculate = (): AnalysisResult => {
    const g = 9.8;
    const period = 2 * Math.PI * Math.sqrt(length / g);
    const frequency = 1 / period;
    const target = 1; // 1 second period
    const error = Math.abs(period - target);
    const sf = error < 0.01 ? 1.5 : 0.8;
    
    return {
      safe: sf >= 1.0,
      safetyFactor: sf,
      cost: length * 50 + bobMass * 100,
      materialUsed: length,
      performance: frequency,
      metrics: { Period: `${period.toFixed(3)} s`, Frequency: `${frequency.toFixed(3)} Hz`, Error: `${(error * 1000).toFixed(1)} ms` },
      failures: [],
      substitutions: [],
      recommendations: [],
    };
  };

  const result = calculate();

  return (
    <ProjectShell projectId="pendulum-clock" title="Pendulum Clock" safetyFactor={result.safetyFactor} cost={result.cost}
      buildTab={<div className="grid grid-cols-1 lg:grid-cols-3 gap-6"><div className="space-y-4"><div><Label>Length (m): {length.toFixed(2)}</Label><Slider value={[length]} onValueChange={([v]) => setLength(v)} min={0.1} max={2} step={0.05} /></div><div><Label>Bob Mass (kg): {bobMass.toFixed(1)}</Label><Slider value={[bobMass]} onValueChange={([v]) => setBobMass(v)} min={0.1} max={2} step={0.1} /></div></div><div className="lg:col-span-2 bg-muted rounded-lg p-4"><svg width="100%" height="400" viewBox="0 0 600 400"><rect x="250" y="50" width="100" height="20" fill="#8B4513" stroke="#000" strokeWidth="2" /><line x1="300" y1="70" x2="300" y2={70 + length * 100} stroke="#333" strokeWidth="2" /><circle cx="300" cy={70 + length * 100} r={bobMass * 20 + 10} fill={result.safe ? '#FFD700' : '#E63946'} stroke="#000" strokeWidth="2" /></svg></div></div>}
      testTab={<div className="p-4">Pendulum timing accuracy test...</div>}
      mathTab={<div className="p-4">T = 2π√(L/g) pendulum period formula...</div>}
      workedExampleTab={<div className="p-4">Example: What length gives 1-second period?...</div>}
      calculusTab={<div className="p-4">dT/dL shows period-length sensitivity...</div>}
      optimizeTab={<div className="p-4">Tune for exact 1-second period...</div>}
    />
  );
}
