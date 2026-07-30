import { useState } from 'react';
import { Slider } from '@/components/ui/slider';
import { Label } from '@/components/ui/label';
import ProjectShell from '@/components/ProjectShell';
import type { AnalysisResult } from '@/lib/stateStore';

export default function Airplane() {
  const [wingArea, setWingArea] = useState(20);
  const [airspeed, setAirspeed] = useState(50);
  const [cargo, setCargo] = useState(2000);

  const calculate = (): AnalysisResult => {
    const rho = 1.2;
    const CL = 1.2;
    const CD = 0.05;
    const lift = 0.5 * rho * CL * wingArea * airspeed ** 2;
    const drag = 0.5 * rho * CD * wingArea * airspeed ** 2;
    const weight = (1000 + cargo) * 9.8;
    const sf = lift / weight;
    
    return {
      safe: sf >= 1.0,
      safetyFactor: sf,
      cost: wingArea * 500 + cargo * 0.5,
      materialUsed: wingArea,
      performance: lift / drag,
      metrics: { Lift: `${lift.toFixed(0)} N`, Weight: `${weight.toFixed(0)} N`, 'L/D Ratio': `${(lift / drag).toFixed(1)}` },
      failures: [],
      substitutions: [],
      recommendations: [],
    };
  };

  const result = calculate();

  return (
    <ProjectShell
      projectId="airplane"
      title="Airplane"
      safetyFactor={result.safetyFactor}
      cost={result.cost}
      buildTab={
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="space-y-4">
            <div><Label>Wing Area (m²): {wingArea}</Label><Slider value={[wingArea]} onValueChange={([v]) => setWingArea(v)} min={10} max={40} step={1} /></div>
            <div><Label>Airspeed (m/s): {airspeed}</Label><Slider value={[airspeed]} onValueChange={([v]) => setAirspeed(v)} min={30} max={100} step={2} /></div>
            <div><Label>Cargo (kg): {cargo}</Label><Slider value={[cargo]} onValueChange={([v]) => setCargo(v)} min={0} max={5000} step={100} /></div>
          </div>
          <div className="lg:col-span-2 bg-muted rounded-lg p-4">
            <svg width="100%" height="300" viewBox="0 0 600 300">
              <rect x="250" y="140" width="100" height="20" fill={result.safe ? '#2E86AB' : '#E63946'} stroke="#000" strokeWidth="2" />
              <rect x="200" y="145" width={wingArea * 10} height="10" fill="#4ECDC4" stroke="#000" strokeWidth="2" />
              <path d="M 280 160 L 300 200 L 320 160" fill="#FF6B35" stroke="#000" strokeWidth="2" />
            </svg>
          </div>
        </div>
      }
      testTab={<div className="p-4">Flight test with crosswind and turbulence...</div>}
      mathTab={<div className="p-4">L = ½ρC_LAv² lift equation...</div>}
      workedExampleTab={<div className="p-4">Example: 25m² wing at 60 m/s...</div>}
      calculusTab={<div className="p-4">dL/dv shows lift-speed relationship (quadratic)...</div>}
      optimizeTab={<div className="p-4">Maximize L/D ratio for efficient flight...</div>}
    />
  );
}
