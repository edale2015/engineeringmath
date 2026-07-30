import { useState } from 'react';
import { Slider } from '@/components/ui/slider';
import { Label } from '@/components/ui/label';
import ProjectShell from '@/components/ProjectShell';
import type { AnalysisResult } from '@/lib/stateStore';

export default function Helicopter() {
  const [rotorRadius, setRotorRadius] = useState(6);
  const [rpm, setRpm] = useState(300);
  const [payload, setPayload] = useState(500);

  const calculate = (): AnalysisResult => {
    const area = Math.PI * rotorRadius ** 2;
    const omega = (rpm * 2 * Math.PI) / 60;
    const tipSpeed = omega * rotorRadius;
    const thrust = 0.5 * 1.2 * 0.01 * area * tipSpeed ** 2;
    const weight = (1500 + payload) * 9.8;
    const sf = thrust / weight;
    
    return {
      safe: sf >= 1.0,
      safetyFactor: sf,
      cost: rotorRadius * 1000 + rpm * 5,
      materialUsed: rotorRadius,
      performance: thrust,
      metrics: { Thrust: `${thrust.toFixed(0)} N`, Weight: `${weight.toFixed(0)} N`, 'Tip Speed': `${tipSpeed.toFixed(1)} m/s` },
      failures: [],
      substitutions: [],
      recommendations: [],
    };
  };

  const result = calculate();

  return (
    <ProjectShell projectId="helicopter" title="Helicopter" safetyFactor={result.safetyFactor} cost={result.cost}
      buildTab={<div className="grid grid-cols-1 lg:grid-cols-3 gap-6"><div className="space-y-4"><div><Label>Rotor Radius (m): {rotorRadius}</Label><Slider value={[rotorRadius]} onValueChange={([v]) => setRotorRadius(v)} min={3} max={10} step={0.5} /></div><div><Label>RPM: {rpm}</Label><Slider value={[rpm]} onValueChange={([v]) => setRpm(v)} min={200} max={500} step={10} /></div><div><Label>Payload (kg): {payload}</Label><Slider value={[payload]} onValueChange={([v]) => setPayload(v)} min={0} max={1500} step={50} /></div></div><div className="lg:col-span-2 bg-muted rounded-lg p-4"><svg width="100%" height="300" viewBox="0 0 600 300"><circle cx="300" cy="100" r={rotorRadius * 10} fill="none" stroke={result.safe ? '#06A77D' : '#E63946'} strokeWidth="3" /><rect x="290" y="100" width="20" height="100" fill="#333" /><rect x="270" y="180" width="60" height="40" fill="#666" /></svg></div></div>}
      testTab={<div className="p-4">Helicopter hover test with wind gusts...</div>}
      mathTab={<div className="p-4">T = C_T × ρ × (ΩR)² × A...</div>}
      workedExampleTab={<div className="p-4">Example: 7m rotor at 350 RPM...</div>}
      calculusTab={<div className="p-4">dT/dΩ shows thrust-RPM relationship...</div>}
      optimizeTab={<div className="p-4">Maximize thrust-to-weight ratio...</div>}
    />
  );
}
