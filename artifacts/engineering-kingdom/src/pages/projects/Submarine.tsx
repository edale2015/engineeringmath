import { useState } from 'react';
import { Slider } from '@/components/ui/slider';
import { Label } from '@/components/ui/label';
import ProjectShell from '@/components/ProjectShell';
import type { AnalysisResult } from '@/lib/stateStore';

export default function Submarine() {
  const [volume, setVolume] = useState(100);
  const [ballast, setBallast] = useState(5000);
  const [depth, setDepth] = useState(50);
  const [cargo, setCargo] = useState(2000);

  const calculate = (): AnalysisResult => {
    const buoyancy = 1000 * volume * 9.8;
    const weight = (volume * 100 + ballast + cargo) * 9.8;
    const netForce = Math.abs(buoyancy - weight);
    const sf = netForce < 1000 ? 1.2 : 0.8;
    
    return {
      safe: sf >= 1.0,
      safetyFactor: sf,
      cost: volume * 50 + ballast * 0.1,
      materialUsed: volume,
      performance: depth,
      metrics: { Buoyancy: `${buoyancy.toFixed(0)} N`, Weight: `${weight.toFixed(0)} N`, 'Net Force': `${netForce.toFixed(0)} N` },
      failures: [],
      substitutions: [],
      recommendations: [],
    };
  };

  const result = calculate();

  return (
    <ProjectShell
      projectId="submarine"
      title="Submarine"
      safetyFactor={result.safetyFactor}
      cost={result.cost}
      buildTab={
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="space-y-4">
            <div><Label>Hull Volume (m³): {volume}</Label><Slider value={[volume]} onValueChange={([v]) => setVolume(v)} min={50} max={200} step={5} /></div>
            <div><Label>Ballast Water (kg): {ballast}</Label><Slider value={[ballast]} onValueChange={([v]) => setBallast(v)} min={1000} max={15000} step={500} /></div>
            <div><Label>Target Depth (m): {depth}</Label><Slider value={[depth]} onValueChange={([v]) => setDepth(v)} min={10} max={200} step={10} /></div>
            <div><Label>Cargo (kg): {cargo}</Label><Slider value={[cargo]} onValueChange={([v]) => setCargo(v)} min={0} max={5000} step={200} /></div>
          </div>
          <div className="lg:col-span-2 bg-muted rounded-lg p-4">
            <svg width="100%" height="400" viewBox="0 0 600 400">
              <rect x="0" y="0" width="600" height="400" fill="#1A659E" opacity="0.5" />
              <ellipse cx="300" cy={100 + depth} rx="80" ry="30" fill={result.safe ? '#333' : '#E63946'} stroke="#000" strokeWidth="2" />
              <rect x="290" y={80 + depth} width="10" height="30" fill="#666" />
              <text x="20" y="30" fill="#FFF" fontSize="14">Depth: {depth}m</text>
            </svg>
          </div>
        </div>
      }
      testTab={<div className="p-4">Submarine neutral buoyancy test...</div>}
      mathTab={<div className="p-4">Neutral buoyancy: F_buoy = W_total...</div>}
      workedExampleTab={<div className="p-4">Example: 120m³ sub at 100m depth...</div>}
      calculusTab={<div className="p-4">dP/dh = ρg pressure gradient...</div>}
      optimizeTab={<div className="p-4">Achieve neutral buoyancy with minimal ballast...</div>}
    />
  );
}
