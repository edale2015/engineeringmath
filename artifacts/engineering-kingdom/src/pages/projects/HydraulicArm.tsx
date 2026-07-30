import { useState } from 'react';
import { Slider } from '@/components/ui/slider';
import { Label } from '@/components/ui/label';
import ProjectShell from '@/components/ProjectShell';
import type { AnalysisResult } from '@/lib/stateStore';

export default function HydraulicArm() {
  const [inputArea, setInputArea] = useState(0.001);
  const [outputArea, setOutputArea] = useState(0.01);
  const [inputForce, setInputForce] = useState(100);

  const calculate = (): AnalysisResult => {
    const pressure = inputForce / inputArea;
    const outputForce = pressure * outputArea;
    const ratio = outputArea / inputArea;
    const target = 5000;
    const sf = outputForce / target;
    
    return {
      safe: sf >= 1.0,
      safetyFactor: sf,
      cost: outputArea * 5000 + inputArea * 2000,
      materialUsed: outputArea + inputArea,
      performance: outputForce,
      metrics: { Pressure: `${(pressure / 1e6).toFixed(1)} MPa`, 'Output Force': `${outputForce.toFixed(0)} N`, 'Mech. Adv.': `${ratio.toFixed(1)}` },
      failures: [],
      substitutions: [],
      recommendations: [],
    };
  };

  const result = calculate();

  return (
    <ProjectShell projectId="hydraulic-arm" title="Hydraulic Arm" safetyFactor={result.safetyFactor} cost={result.cost}
      buildTab={<div className="grid grid-cols-1 lg:grid-cols-3 gap-6"><div className="space-y-4"><div><Label>Input Area (m²): {inputArea.toFixed(4)}</Label><Slider value={[inputArea]} onValueChange={([v]) => setInputArea(v)} min={0.0001} max={0.005} step={0.0001} /></div><div><Label>Output Area (m²): {outputArea.toFixed(3)}</Label><Slider value={[outputArea]} onValueChange={([v]) => setOutputArea(v)} min={0.005} max={0.03} step={0.001} /></div><div><Label>Input Force (N): {inputForce}</Label><Slider value={[inputForce]} onValueChange={([v]) => setInputForce(v)} min={50} max={500} step={10} /></div></div><div className="lg:col-span-2 bg-muted rounded-lg p-4"><svg width="100%" height="300" viewBox="0 0 600 300"><rect x="100" y="100" width={inputArea * 10000} height="100" fill="#4ECDC4" stroke="#000" strokeWidth="2" /><rect x="400" y="80" width={outputArea * 1000} height="140" fill="#4ECDC4" stroke="#000" strokeWidth="2" /><line x1="100" y1="250" x2="400" y2="250" stroke="#333" strokeWidth="6" /><circle cx="50" cy="150" r="8" fill="#FF6B35" /><line x1="58" y1="150" x2="100" y2="150" stroke="#FF6B35" strokeWidth="4" markerEnd="url(#arrow)" /></svg></div></div>}
      testTab={<div className="p-4">Hydraulic arm lift test...</div>}
      mathTab={<div className="p-4">P = F_in/A_in, F_out = P × A_out...</div>}
      workedExampleTab={<div className="p-4">Example: 200N input, 10:1 area ratio...</div>}
      calculusTab={<div className="p-4">dF_out/dA_out shows force-area relationship...</div>}
      optimizeTab={<div className="p-4">Achieve 5000N output with minimum area...</div>}
    />
  );
}
