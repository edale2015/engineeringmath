import { useState } from 'react';
import { Slider } from '@/components/ui/slider';
import { Label } from '@/components/ui/label';
import ProjectShell from '@/components/ProjectShell';
import type { AnalysisResult } from '@/lib/stateStore';

export default function Quadcopter() {
  const [armLength, setArmLength] = useState(0.3);
  const [motorThrust, setMotorThrust] = useState(15);
  const [payload, setPayload] = useState(0.5);

  const calculate = (): AnalysisResult => {
    const totalThrust = motorThrust * 4;
    const weight = (1.5 + payload) * 9.8;
    const sf = totalThrust / weight;
    
    return {
      safe: sf >= 1.0,
      safetyFactor: sf,
      cost: armLength * 200 + motorThrust * 20,
      materialUsed: armLength * 4,
      performance: totalThrust,
      metrics: { 'Total Thrust': `${totalThrust.toFixed(1)} N`, Weight: `${weight.toFixed(1)} N`, 'Hover Margin': `${((sf - 1) * 100).toFixed(0)}%` },
      failures: [],
      substitutions: [],
      recommendations: [],
    };
  };

  const result = calculate();

  return (
    <ProjectShell projectId="quadcopter" title="Quadcopter" safetyFactor={result.safetyFactor} cost={result.cost}
      buildTab={<div className="grid grid-cols-1 lg:grid-cols-3 gap-6"><div className="space-y-4"><div><Label>Arm Length (m): {armLength.toFixed(2)}</Label><Slider value={[armLength]} onValueChange={([v]) => setArmLength(v)} min={0.15} max={0.6} step={0.05} /></div><div><Label>Motor Thrust (N): {motorThrust}</Label><Slider value={[motorThrust]} onValueChange={([v]) => setMotorThrust(v)} min={5} max={30} step={1} /></div><div><Label>Payload (kg): {payload.toFixed(1)}</Label><Slider value={[payload]} onValueChange={([v]) => setPayload(v)} min={0} max={3} step={0.1} /></div></div><div className="lg:col-span-2 bg-muted rounded-lg p-4"><svg width="100%" height="300" viewBox="0 0 600 300"><circle cx="300" cy="150" r="10" fill="#333" /><line x1="300" y1="150" x2={300 + armLength * 200} y2="150" stroke={result.safe ? '#06A77D' : '#E63946'} strokeWidth="4" /><line x1="300" y1="150" x2={300 - armLength * 200} y2="150" stroke={result.safe ? '#06A77D' : '#E63946'} strokeWidth="4" /><line x1="300" y1="150" x2="300" y2={150 + armLength * 200} stroke={result.safe ? '#06A77D' : '#E63946'} strokeWidth="4" /><line x1="300" y1="150" x2="300" y2={150 - armLength * 200} stroke={result.safe ? '#06A77D' : '#E63946'} strokeWidth="4" /></svg></div></div>}
      testTab={<div className="p-4">Quadcopter flight test through rings...</div>}
      mathTab={<div className="p-4">T_total = 4 × T_motor hover condition...</div>}
      workedExampleTab={<div className="p-4">Example: 0.4m arms, 18N motors...</div>}
      calculusTab={<div className="p-4">Flight time ∫P dt = battery capacity...</div>}
      optimizeTab={<div className="p-4">Maximize flight time with payload...</div>}
    />
  );
}
