import { useState } from 'react';
import { Slider } from '@/components/ui/slider';
import { Label } from '@/components/ui/label';
import ProjectShell from '@/components/ProjectShell';
import type { AnalysisResult } from '@/lib/stateStore';

export default function Blimp() {
  const [volume, setVolume] = useState(5000);
  const [payload, setPayload] = useState(200);
  const [gasDensity, setGasDensity] = useState(0.18);

  const calculate = (): AnalysisResult => {
    const airDensity = 1.2;
    const lift = (airDensity - gasDensity) * volume * 9.8;
    const weight = (volume * 0.1 + payload) * 9.8;
    const sf = lift / weight;
    
    return {
      safe: sf >= 1.0,
      safetyFactor: sf,
      cost: volume * 0.5 + payload * 2,
      materialUsed: volume * 0.001,
      performance: lift,
      metrics: { Lift: `${lift.toFixed(0)} N`, Weight: `${weight.toFixed(0)} N`, 'Net Lift': `${(lift - weight).toFixed(0)} N` },
      failures: [],
      substitutions: [],
      recommendations: [],
    };
  };

  const result = calculate();

  return (
    <ProjectShell
      projectId="blimp"
      title="Blimp"
      safetyFactor={result.safetyFactor}
      cost={result.cost}
      buildTab={
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="space-y-4">
            <div><Label>Gas Volume (m³): {volume}</Label><Slider value={[volume]} onValueChange={([v]) => setVolume(v)} min={1000} max={10000} step={200} /></div>
            <div><Label>Payload (kg): {payload}</Label><Slider value={[payload]} onValueChange={([v]) => setPayload(v)} min={0} max={500} step={10} /></div>
            <div><Label>Gas Density (kg/m³): {gasDensity.toFixed(2)}</Label><Slider value={[gasDensity]} onValueChange={([v]) => setGasDensity(v)} min={0.1} max={0.5} step={0.01} /></div>
          </div>
          <div className="lg:col-span-2 bg-muted rounded-lg p-4">
            <svg width="100%" height="300" viewBox="0 0 600 300">
              <ellipse cx="300" cy="120" rx={volume / 40} ry={volume / 80} fill={result.safe ? '#FFD700' : '#E63946'} stroke="#000" strokeWidth="2" />
              <rect x="280" y="160" width="40" height="60" fill="#8B6914" stroke="#000" strokeWidth="2" />
              <line x1="300" y1="160" x2="300" y2="120" stroke="#333" strokeWidth="2" />
            </svg>
          </div>
        </div>
      }
      testTab={<div className="p-4">Blimp lift test with wind gusts...</div>}
      mathTab={<div className="p-4">L = (ρ_air - ρ_gas) × V × g...</div>}
      workedExampleTab={<div className="p-4">Example: 6000m³ helium blimp...</div>}
      calculusTab={<div className="p-4">dL/dV shows lift-volume relationship...</div>}
      optimizeTab={<div className="p-4">Maximize payload with minimum volume...</div>}
    />
  );
}
