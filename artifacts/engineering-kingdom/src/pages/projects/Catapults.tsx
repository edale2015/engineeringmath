import { useState } from 'react';
import { Slider } from '@/components/ui/slider';
import { Label } from '@/components/ui/label';
import ProjectShell from '@/components/ProjectShell';
import type { AnalysisResult } from '@/lib/stateStore';

export default function Catapults() {
  const [armRatio, setArmRatio] = useState(4);
  const [counterweight, setCounterweight] = useState(100);
  const [projectileMass, setProjectileMass] = useState(5);

  const calculate = (): AnalysisResult => {
    const energy = counterweight * 9.8 * 2;
    const velocity = Math.sqrt((2 * energy) / projectileMass);
    const range = (velocity ** 2 * Math.sin(Math.PI / 2)) / 9.8;
    const target = 100;
    const sf = range >= target * 0.9 && range <= target * 1.1 ? 1.2 : 0.8;
    
    return {
      safe: sf >= 1.0,
      safetyFactor: sf,
      cost: counterweight * 1 + armRatio * 50,
      materialUsed: counterweight,
      performance: range,
      metrics: { Energy: `${energy.toFixed(0)} J`, Velocity: `${velocity.toFixed(1)} m/s`, Range: `${range.toFixed(1)} m` },
      failures: [],
      substitutions: [],
      recommendations: [],
    };
  };

  const result = calculate();

  return (
    <ProjectShell projectId="catapults" title="Catapults" safetyFactor={result.safetyFactor} cost={result.cost}
      buildTab={<div className="grid grid-cols-1 lg:grid-cols-3 gap-6"><div className="space-y-4"><div><Label>Arm Ratio: {armRatio}</Label><Slider value={[armRatio]} onValueChange={([v]) => setArmRatio(v)} min={2} max={8} step={1} /></div><div><Label>Counterweight (kg): {counterweight}</Label><Slider value={[counterweight]} onValueChange={([v]) => setCounterweight(v)} min={50} max={300} step={10} /></div><div><Label>Projectile (kg): {projectileMass}</Label><Slider value={[projectileMass]} onValueChange={([v]) => setProjectileMass(v)} min={1} max={20} step={1} /></div></div><div className="lg:col-span-2 bg-muted rounded-lg p-4"><svg width="100%" height="300" viewBox="0 0 600 300"><rect x="0" y="250" width="600" height="50" fill="#8B6914" /><rect x="280" y="240" width="40" height="10" fill="#333" stroke="#000" strokeWidth="2" /><line x1="300" y1="240" x2={300 - armRatio * 20} y2={240 - armRatio * 30} stroke="#8B4513" strokeWidth="6" /><circle cx={300 - armRatio * 20} cy={240 - armRatio * 30} r={counterweight / 20} fill="#666" stroke="#000" strokeWidth="2" /><line x1="300" y1="240" x2={300 + armRatio * 20} y2={240 - armRatio * 10} stroke="#8B4513" strokeWidth="6" /><circle cx={300 + armRatio * 20} cy={240 - armRatio * 10} r="8" fill="#E63946" stroke="#000" strokeWidth="2" /></svg></div></div>}
      testTab={<div className="p-4">Catapult launch test...</div>}
      mathTab={<div className="p-4">PE = mgh → KE = ½mv² energy transfer...</div>}
      workedExampleTab={<div className="p-4">Example: 150kg counterweight, 6:1 ratio...</div>}
      calculusTab={<div className="p-4">dR/dm shows range-mass relationship...</div>}
      optimizeTab={<div className="p-4">Hit 100m target with minimum counterweight...</div>}
    />
  );
}
