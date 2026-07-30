import { useState } from 'react';
import { Slider } from '@/components/ui/slider';
import { Label } from '@/components/ui/label';
import ProjectShell from '@/components/ProjectShell';
import type { AnalysisResult } from '@/lib/stateStore';

export default function GearTrain() {
  const [driverTeeth, setDriverTeeth] = useState(20);
  const [drivenTeeth, setDrivenTeeth] = useState(60);
  const [inputTorque, setInputTorque] = useState(50);

  const calculate = (): AnalysisResult => {
    const ratio = drivenTeeth / driverTeeth;
    const efficiency = 0.95;
    const outputTorque = inputTorque * ratio * efficiency;
    const target = 200;
    const sf = outputTorque / target;
    
    return {
      safe: sf >= 1.0,
      safetyFactor: sf,
      cost: (driverTeeth + drivenTeeth) * 2,
      materialUsed: driverTeeth + drivenTeeth,
      performance: outputTorque,
      metrics: { Ratio: `${ratio.toFixed(2)}:1`, 'Output Torque': `${outputTorque.toFixed(1)} N⋅m`, 'Input Torque': `${inputTorque} N⋅m` },
      failures: [],
      substitutions: [],
      recommendations: [],
    };
  };

  const result = calculate();

  return (
    <ProjectShell projectId="gear-train" title="Gear Train" safetyFactor={result.safetyFactor} cost={result.cost}
      buildTab={<div className="grid grid-cols-1 lg:grid-cols-3 gap-6"><div className="space-y-4"><div><Label>Driver Teeth: {driverTeeth}</Label><Slider value={[driverTeeth]} onValueChange={([v]) => setDriverTeeth(v)} min={10} max={40} step={2} /></div><div><Label>Driven Teeth: {drivenTeeth}</Label><Slider value={[drivenTeeth]} onValueChange={([v]) => setDrivenTeeth(v)} min={30} max={100} step={5} /></div><div><Label>Input Torque (N⋅m): {inputTorque}</Label><Slider value={[inputTorque]} onValueChange={([v]) => setInputTorque(v)} min={20} max={150} step={5} /></div></div><div className="lg:col-span-2 bg-muted rounded-lg p-4"><svg width="100%" height="300" viewBox="0 0 600 300"><circle cx="200" cy="150" r={driverTeeth} fill="none" stroke={result.safe ? '#06A77D' : '#E63946'} strokeWidth="4" /><circle cx={200 + driverTeeth + drivenTeeth} cy="150" r={drivenTeeth} fill="none" stroke={result.safe ? '#06A77D' : '#E63946'} strokeWidth="4" /><line x1="150" y1="150" x2="200" y2="150" stroke="#FF6B35" strokeWidth="4" markerEnd="url(#arrow)" /><text x="150" y="130" fontSize="12">Input</text><text x="400" y="130" fontSize="12">Output</text></svg></div></div>}
      testTab={<div className="p-4">Gear train torque multiplication test...</div>}
      mathTab={<div className="p-4">GR = N_driven / N_driver, T_out = T_in × GR...</div>}
      workedExampleTab={<div className="p-4">Example: 20T driving 80T, 4:1 reduction...</div>}
      calculusTab={<div className="p-4">dT_out/dGR shows torque-ratio relationship...</div>}
      optimizeTab={<div className="p-4">Achieve 200 N⋅m output with minimum teeth...</div>}
    />
  );
}
