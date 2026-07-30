import { useState } from 'react';
import { Slider } from '@/components/ui/slider';
import { Label } from '@/components/ui/label';
import ProjectShell from '@/components/ProjectShell';
import type { AnalysisResult } from '@/lib/stateStore';

export default function Crane() {
  const [boomLength, setBoomLength] = useState(15);
  const [loadMass, setLoadMass] = useState(5000);
  const [counterweight, setCounterweight] = useState(10000);

  const calculate = (): AnalysisResult => {
    const loadMoment = loadMass * 9.8 * boomLength;
    const cwMoment = counterweight * 9.8 * 3;
    const sf = cwMoment / loadMoment;
    const cableTension = loadMass * 9.8 * 1.2;
    const allowable = 200000;
    const cableSF = allowable / cableTension;
    const minSF = Math.min(sf, cableSF);
    
    return {
      safe: minSF >= 1.0,
      safetyFactor: minSF,
      cost: boomLength * 500 + counterweight * 0.5,
      materialUsed: boomLength + counterweight * 0.001,
      performance: loadMass,
      metrics: { 'Load Moment': `${(loadMoment / 1000).toFixed(0)} kN⋅m`, 'CW Moment': `${(cwMoment / 1000).toFixed(0)} kN⋅m`, 'Cable Tension': `${(cableTension / 1000).toFixed(0)} kN` },
      failures: [],
      substitutions: [],
      recommendations: [],
    };
  };

  const result = calculate();

  return (
    <ProjectShell projectId="crane" title="Crane" safetyFactor={result.safetyFactor} cost={result.cost}
      buildTab={<div className="grid grid-cols-1 lg:grid-cols-3 gap-6"><div className="space-y-4"><div><Label>Boom Length (m): {boomLength}</Label><Slider value={[boomLength]} onValueChange={([v]) => setBoomLength(v)} min={5} max={30} step={1} /></div><div><Label>Load (kg): {loadMass}</Label><Slider value={[loadMass]} onValueChange={([v]) => setLoadMass(v)} min={1000} max={15000} step={500} /></div><div><Label>Counterweight (kg): {counterweight}</Label><Slider value={[counterweight]} onValueChange={([v]) => setCounterweight(v)} min={5000} max={30000} step={1000} /></div></div><div className="lg:col-span-2 bg-muted rounded-lg p-4"><svg width="100%" height="300" viewBox="0 0 600 300"><rect x="0" y="280" width="600" height="20" fill="#8B6914" /><rect x="250" y="200" width="40" height="80" fill="#333" stroke="#000" strokeWidth="2" /><rect x="230" y="250" width={counterweight / 150} height={counterweight / 300} fill="#666" stroke="#000" strokeWidth="2" /><line x1="270" y1="200" x2={270 + boomLength * 10} y2={200 - boomLength * 3} stroke={result.safe ? '#06A77D' : '#E63946'} strokeWidth="6" /><line x1={270 + boomLength * 10} y1={200 - boomLength * 3} x2={270 + boomLength * 10} y2={200 - boomLength * 3 + 40} stroke="#333" strokeWidth="3" /><rect x={270 + boomLength * 10 - 10} y={200 - boomLength * 3 + 40} width="20" height={loadMass / 500} fill="#FF6B35" stroke="#000" strokeWidth="2" /></svg></div></div>}
      testTab={<div className="p-4">Crane stability and cable tension test...</div>}
      mathTab={<div className="p-4">M_load = F × d, M_cw = W × d_cw...</div>}
      workedExampleTab={<div className="p-4">Example: 20m boom, 8000kg load...</div>}
      calculusTab={<div className="p-4">dM/dL shows moment-length relationship...</div>}
      optimizeTab={<div className="p-4">Maximize load capacity without tipping...</div>}
    />
  );
}
