import { useState } from 'react';
import { Slider } from '@/components/ui/slider';
import { Label } from '@/components/ui/label';
import ProjectShell from '@/components/ProjectShell';
import type { AnalysisResult } from '@/lib/stateStore';

export default function BeamBridge() {
  const [span, setSpan] = useState(8);
  const [depth, setDepth] = useState(0.5);
  const [supports, setSupports] = useState(2);
  const [load, setLoad] = useState(5000);

  const calculate = (): AnalysisResult => {
    const E = 200e9;
    const I = (0.3 * depth ** 3) / 12;
    const maxMoment = (load * span) / 4;
    const stress = (maxMoment * (depth / 2)) / I;
    const allowable = 250e6;
    const deflection = (load * span ** 3) / (48 * E * I);
    const deflectionLimit = span / 360;
    const sf = Math.min(allowable / stress, deflectionLimit / deflection);
    
    return {
      safe: sf >= 1.0,
      safetyFactor: sf,
      cost: span * 50 + depth * 200 + supports * 100,
      materialUsed: span * depth,
      performance: span,
      metrics: { Span: `${span} m`, Stress: `${(stress / 1e6).toFixed(1)} MPa`, Deflection: `${(deflection * 1000).toFixed(1)} mm` },
      failures: [],
      substitutions: [],
      recommendations: [],
    };
  };

  const result = calculate();

  return (
    <ProjectShell
      projectId="beam-bridge"
      title="Beam Bridge"
      safetyFactor={result.safetyFactor}
      cost={result.cost}
      buildTab={
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="space-y-4">
            <div><Label>Span (m): {span}</Label><Slider value={[span]} onValueChange={([v]) => setSpan(v)} min={3} max={12} step={1} /></div>
            <div><Label>Beam Depth (m): {depth.toFixed(2)}</Label><Slider value={[depth]} onValueChange={([v]) => setDepth(v)} min={0.2} max={1.0} step={0.05} /></div>
            <div><Label>Supports: {supports}</Label><Slider value={[supports]} onValueChange={([v]) => setSupports(v)} min={2} max={5} step={1} /></div>
            <div><Label>Load (N): {load}</Label><Slider value={[load]} onValueChange={([v]) => setLoad(v)} min={1000} max={15000} step={500} /></div>
          </div>
          <div className="lg:col-span-2 bg-muted rounded-lg p-4">
            <svg width="100%" height="300" viewBox="0 0 600 300">
              <line x1="50" y1="200" x2={50 + span * 50} y2="200" stroke={result.safe ? '#06A77D' : '#E63946'} strokeWidth="12" />
              {Array.from({ length: supports }).map((_, i) => (
                <rect key={i} x={50 + (i * span * 50) / (supports - 1) - 5} y="200" width="10" height="40" fill="#333" />
              ))}
              <circle cx={50 + span * 25} cy={190 - depth * 50} r="15" fill="#FF6B35" />
            </svg>
          </div>
        </div>
      }
      testTab={<div className="p-4">Test shows beam deflection under load...</div>}
      mathTab={<div className="p-4">σ = Mc/I, δ = PL³/48EI</div>}
      workedExampleTab={<div className="p-4">8m beam, 10kN load example...</div>}
      calculusTab={<div className="p-4">dδ/dL shows deflection sensitivity...</div>}
      optimizeTab={<div className="p-4">Minimize cost for given span...</div>}
    />
  );
}
