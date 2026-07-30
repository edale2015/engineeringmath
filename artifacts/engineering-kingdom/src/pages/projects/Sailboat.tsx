import { useState } from 'react';
import { Slider } from '@/components/ui/slider';
import { Label } from '@/components/ui/label';
import ProjectShell from '@/components/ProjectShell';
import type { AnalysisResult } from '@/lib/stateStore';

export default function Sailboat() {
  const [length, setLength] = useState(8);
  const [beam, setBeam] = useState(2.5);
  const [draft, setDraft] = useState(1.5);
  const [cargo, setCargo] = useState(500);

  const calculate = (): AnalysisResult => {
    const volume = length * beam * draft * 0.5;
    const displacement = 1000 * volume;
    const weight = length * 200 + cargo;
    const buoyancy = displacement * 9.8;
    const sf = buoyancy / (weight * 9.8);
    
    return {
      safe: sf >= 1.0,
      safetyFactor: sf,
      cost: length * 500 + beam * 300,
      materialUsed: length * beam,
      performance: volume,
      metrics: { Displacement: `${displacement.toFixed(0)} kg`, Buoyancy: `${buoyancy.toFixed(0)} N`, Weight: `${weight.toFixed(0)} kg` },
      failures: [],
      substitutions: [],
      recommendations: [],
    };
  };

  const result = calculate();

  return (
    <ProjectShell
      projectId="sailboat"
      title="Sailboat"
      safetyFactor={result.safetyFactor}
      cost={result.cost}
      buildTab={
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="space-y-4">
            <div><Label>Hull Length (m): {length}</Label><Slider value={[length]} onValueChange={([v]) => setLength(v)} min={5} max={15} step={0.5} /></div>
            <div><Label>Beam Width (m): {beam.toFixed(1)}</Label><Slider value={[beam]} onValueChange={([v]) => setBeam(v)} min={1.5} max={4} step={0.1} /></div>
            <div><Label>Draft (m): {draft.toFixed(1)}</Label><Slider value={[draft]} onValueChange={([v]) => setDraft(v)} min={0.5} max={3} step={0.1} /></div>
            <div><Label>Cargo (kg): {cargo}</Label><Slider value={[cargo]} onValueChange={([v]) => setCargo(v)} min={0} max={2000} step={50} /></div>
          </div>
          <div className="lg:col-span-2 bg-muted rounded-lg p-4">
            <svg width="100%" height="300" viewBox="0 0 600 300">
              <rect x="0" y="200" width="600" height="100" fill="#4ECDC4" opacity="0.3" />
              <path d={`M 200 200 L ${200 + length * 20} 200 L ${220 + length * 20} 240 L 180 240 Z`} fill={result.safe ? '#8B6914' : '#E63946'} stroke="#000" strokeWidth="2" />
              <line x1="250" y1="200" x2="250" y2="100" stroke="#333" strokeWidth="3" />
              <path d="M 250 100 L 320 140 L 250 180 Z" fill="#FFF" stroke="#000" />
            </svg>
          </div>
        </div>
      }
      testTab={<div className="p-4">Sailboat stability test with waves...</div>}
      mathTab={<div className="p-4">F_buoy = ρVg buoyancy calculation...</div>}
      workedExampleTab={<div className="p-4">Example: 10m sailboat with 800kg cargo...</div>}
      calculusTab={<div className="p-4">∂F/∂V shows buoyancy-volume relationship...</div>}
      optimizeTab={<div className="p-4">Maximize cargo capacity at minimum cost...</div>}
    />
  );
}
