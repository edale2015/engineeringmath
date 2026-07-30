import { useState } from 'react';
import { Slider } from '@/components/ui/slider';
import { Label } from '@/components/ui/label';
import ProjectShell from '@/components/ProjectShell';
import type { AnalysisResult } from '@/lib/stateStore';

export default function WaterTurbine() {
  const [wheelDiameter, setWheelDiameter] = useState(2);
  const [bladeCount, setBladeCount] = useState(12);
  const [flowRate, setFlowRate] = useState(0.5);
  const [head, setHead] = useState(10);

  const calculate = (): AnalysisResult => {
    const efficiency = 0.8;
    const power = efficiency * 1000 * 9.8 * flowRate * head;
    const target = 30000;
    const sf = power / target;
    
    return {
      safe: sf >= 1.0,
      safetyFactor: sf,
      cost: wheelDiameter * 500 + bladeCount * 100,
      materialUsed: wheelDiameter * bladeCount,
      performance: power,
      metrics: { Power: `${(power / 1000).toFixed(1)} kW`, 'Flow Rate': `${flowRate} m³/s`, Head: `${head} m` },
      failures: [],
      substitutions: [],
      recommendations: [],
    };
  };

  const result = calculate();

  return (
    <ProjectShell projectId="water-turbine" title="Water Turbine" safetyFactor={result.safetyFactor} cost={result.cost}
      buildTab={<div className="grid grid-cols-1 lg:grid-cols-3 gap-6"><div className="space-y-4"><div><Label>Wheel Diameter (m): {wheelDiameter}</Label><Slider value={[wheelDiameter]} onValueChange={([v]) => setWheelDiameter(v)} min={1} max={5} step={0.5} /></div><div><Label>Blade Count: {bladeCount}</Label><Slider value={[bladeCount]} onValueChange={([v]) => setBladeCount(v)} min={6} max={24} step={2} /></div><div><Label>Flow Rate (m³/s): {flowRate.toFixed(1)}</Label><Slider value={[flowRate]} onValueChange={([v]) => setFlowRate(v)} min={0.1} max={2} step={0.1} /></div><div><Label>Head (m): {head}</Label><Slider value={[head]} onValueChange={([v]) => setHead(v)} min={5} max={30} step={1} /></div></div><div className="lg:col-span-2 bg-muted rounded-lg p-4"><svg width="100%" height="300" viewBox="0 0 600 300"><circle cx="300" cy="200" r={wheelDiameter * 30} fill="none" stroke={result.safe ? '#06A77D' : '#E63946'} strokeWidth="6" />{Array.from({ length: bladeCount }).map((_, i) => <line key={i} x1="300" y1="200" x2={300 + wheelDiameter * 30 * Math.cos((i * 2 * Math.PI) / bladeCount)} y2={200 + wheelDiameter * 30 * Math.sin((i * 2 * Math.PI) / bladeCount)} stroke="#2E86AB" strokeWidth="4" />)}<rect x="250" y="0" width="100" height="150" fill="#4ECDC4" opacity="0.5" /><path d="M 300 150 L 300 200" stroke="#4ECDC4" strokeWidth="8" markerEnd="url(#arrow)" /></svg></div></div>}
      testTab={<div className="p-4">Turbine power generation test...</div>}
      mathTab={<div className="p-4">P = η × ρ × g × Q × h...</div>}
      workedExampleTab={<div className="p-4">Example: 0.8 m³/s at 15m head...</div>}
      calculusTab={<div className="p-4">dP/dQ shows power-flow relationship...</div>}
      optimizeTab={<div className="p-4">Generate 30kW with minimum cost...</div>}
    />
  );
}
