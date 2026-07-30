import { useState } from 'react';
import { Slider } from '@/components/ui/slider';
import { Label } from '@/components/ui/label';
import ProjectShell from '@/components/ProjectShell';
import type { AnalysisResult } from '@/lib/stateStore';

export default function Rocket() {
  const [fuelMass, setFuelMass] = useState(500);
  const [dryMass, setDryMass] = useState(100);
  const [exhaustVelocity, setExhaustVelocity] = useState(3000);

  const calculate = (): AnalysisResult => {
    const m0 = fuelMass + dryMass;
    const mf = dryMass;
    const deltaV = exhaustVelocity * Math.log(m0 / mf);
    const target = 8000;
    const sf = deltaV / target;
    
    return {
      safe: sf >= 1.0,
      safetyFactor: sf,
      cost: fuelMass * 2 + dryMass * 10,
      materialUsed: fuelMass,
      performance: deltaV,
      metrics: { 'Delta-v': `${deltaV.toFixed(0)} m/s`, 'Mass Ratio': `${(m0 / mf).toFixed(2)}`, Target: `${target} m/s` },
      failures: [],
      substitutions: [],
      recommendations: [],
    };
  };

  const result = calculate();

  return (
    <ProjectShell projectId="rocket" title="Rocket" safetyFactor={result.safetyFactor} cost={result.cost}
      buildTab={<div className="grid grid-cols-1 lg:grid-cols-3 gap-6"><div className="space-y-4"><div><Label>Fuel Mass (kg): {fuelMass}</Label><Slider value={[fuelMass]} onValueChange={([v]) => setFuelMass(v)} min={100} max={1000} step={50} /></div><div><Label>Dry Mass (kg): {dryMass}</Label><Slider value={[dryMass]} onValueChange={([v]) => setDryMass(v)} min={50} max={300} step={10} /></div><div><Label>Exhaust Velocity (m/s): {exhaustVelocity}</Label><Slider value={[exhaustVelocity]} onValueChange={([v]) => setExhaustVelocity(v)} min={2000} max={4500} step={100} /></div></div><div className="lg:col-span-2 bg-muted rounded-lg p-4"><svg width="100%" height="400" viewBox="0 0 600 400"><rect x="280" y={300 - fuelMass * 0.3} width="40" height={fuelMass * 0.3} fill={result.safe ? '#FF6B35' : '#E63946'} stroke="#000" strokeWidth="2" /><path d="M 280 300 L 260 360 L 340 360 L 320 300 Z" fill="#FFD700" /><rect x="270" y={280 - fuelMass * 0.3} width="60" height="30" fill="#E63946" stroke="#000" /></svg></div></div>}
      testTab={<div className="p-4">Rocket launch simulation with drag...</div>}
      mathTab={<div className="p-4">Δv = v_e × ln(m₀/m_f) Tsiolkovsky equation...</div>}
      workedExampleTab={<div className="p-4">Example: 600kg fuel, 120kg dry, 3500 m/s exhaust...</div>}
      calculusTab={<div className="p-4">d(Δv)/d(m_f) shows mass-ratio sensitivity...</div>}
      optimizeTab={<div className="p-4">Minimize fuel for target Δv...</div>}
    />
  );
}
