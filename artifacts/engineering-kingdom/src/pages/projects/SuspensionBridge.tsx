import { useState } from 'react';
import { Slider } from '@/components/ui/slider';
import { Label } from '@/components/ui/label';
import ProjectShell from '@/components/ProjectShell';
import type { AnalysisResult } from '@/lib/stateStore';

export default function SuspensionBridge() {
  const [span, setSpan] = useState(150);
  const [sag, setSag] = useState(15);
  const [hangers, setHangers] = useState(20);
  const [load, setLoad] = useState(50000);

  const calculate = (): AnalysisResult => {
    const cableTension = (load * span ** 2) / (8 * sag);
    const allowableTension = 2e6;
    const sf = allowableTension / cableTension;
    
    return {
      safe: sf >= 1.0,
      safetyFactor: sf,
      cost: span * 200 + hangers * 500,
      materialUsed: span + hangers * 10,
      performance: span,
      metrics: { Span: `${span} m`, 'Cable Tension': `${(cableTension / 1e6).toFixed(1)} MN` },
      failures: [],
      substitutions: [],
      recommendations: [],
    };
  };

  const result = calculate();

  return (
    <ProjectShell
      projectId="suspension-bridge"
      title="Suspension Bridge"
      safetyFactor={result.safetyFactor}
      cost={result.cost}
      buildTab={
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="space-y-4">
            <div><Label>Span (m): {span}</Label><Slider value={[span]} onValueChange={([v]) => setSpan(v)} min={50} max={300} step={10} /></div>
            <div><Label>Cable Sag (m): {sag}</Label><Slider value={[sag]} onValueChange={([v]) => setSag(v)} min={10} max={40} step={1} /></div>
            <div><Label>Hangers: {hangers}</Label><Slider value={[hangers]} onValueChange={([v]) => setHangers(v)} min={10} max={40} step={2} /></div>
            <div><Label>Deck Load (N): {load}</Label><Slider value={[load]} onValueChange={([v]) => setLoad(v)} min={10000} max={100000} step={5000} /></div>
          </div>
          <div className="lg:col-span-2 bg-muted rounded-lg p-4">
            <svg width="100%" height="300" viewBox="0 0 600 300">
              <rect x="30" y="50" width="20" height="200" fill="#333" />
              <rect x="550" y="50" width="20" height="200" fill="#333" />
              <path d={`M 50 100 Q 300 ${100 + sag} 550 100`} stroke="#2E86AB" strokeWidth="4" fill="none" />
              <line x1="50" y1="250" x2="550" y2="250" stroke={result.safe ? '#06A77D' : '#E63946'} strokeWidth="8" />
            </svg>
          </div>
        </div>
      }
      testTab={<div className="p-4">Suspension bridge under wind and earthquake...</div>}
      mathTab={<div className="p-4">T = wL²/8h cable tension formula...</div>}
      workedExampleTab={<div className="p-4">200m bridge example...</div>}
      calculusTab={<div className="p-4">dT/dh shows tension-sag relationship...</div>}
      optimizeTab={<div className="p-4">Optimize sag-to-span ratio...</div>}
    />
  );
}
