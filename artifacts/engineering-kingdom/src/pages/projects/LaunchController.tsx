import { useState } from 'react';
import { Slider } from '@/components/ui/slider';
import { Label } from '@/components/ui/label';
import ProjectShell from '@/components/ProjectShell';
import type { AnalysisResult } from '@/lib/stateStore';

export default function LaunchController() {
  const [voltage, setVoltage] = useState(12);
  const [wireResistance, setWireResistance] = useState(0.5);
  const [igniterResistance, setIgniterResistance] = useState(5);

  const calculate = (): AnalysisResult => {
    const totalR = wireResistance + igniterResistance;
    const current = voltage / totalR;
    const power = current ** 2 * igniterResistance;
    const requiredPower = 5;
    const sf = power / requiredPower;
    
    return {
      safe: sf >= 1.0,
      safetyFactor: sf,
      cost: voltage * 5 + wireResistance * 10,
      materialUsed: wireResistance,
      performance: power,
      metrics: { Current: `${current.toFixed(2)} A`, 'Igniter Power': `${power.toFixed(1)} W`, Required: `${requiredPower} W` },
      failures: [],
      substitutions: [],
      recommendations: [],
    };
  };

  const result = calculate();

  return (
    <ProjectShell projectId="launch-controller" title="Launch Controller" safetyFactor={result.safetyFactor} cost={result.cost}
      buildTab={<div className="grid grid-cols-1 lg:grid-cols-3 gap-6"><div className="space-y-4"><div><Label>Battery Voltage (V): {voltage}</Label><Slider value={[voltage]} onValueChange={([v]) => setVoltage(v)} min={6} max={24} step={1} /></div><div><Label>Wire Resistance (Ω): {wireResistance.toFixed(1)}</Label><Slider value={[wireResistance]} onValueChange={([v]) => setWireResistance(v)} min={0.1} max={2} step={0.1} /></div><div><Label>Igniter Resistance (Ω): {igniterResistance}</Label><Slider value={[igniterResistance]} onValueChange={([v]) => setIgniterResistance(v)} min={2} max={10} step={0.5} /></div></div><div className="lg:col-span-2 bg-muted rounded-lg p-4"><svg width="100%" height="300" viewBox="0 0 600 300"><rect x="50" y="120" width="60" height="40" fill="#333" stroke="#FFD700" strokeWidth="3" /><line x1="110" y1="130" x2="200" y2="130" stroke={result.safe ? '#06A77D' : '#E63946'} strokeWidth="4" /><rect x="200" y="110" width="30" height="40" fill="#666" stroke="#000" strokeWidth="2" /><line x1="230" y1="130" x2="350" y2="130" stroke={result.safe ? '#06A77D' : '#E63946'} strokeWidth="4" /><circle cx="350" cy="130" r="15" fill="#FF6B35" stroke="#000" strokeWidth="2" /><line x1="350" y1="145" x2="200" y2="200" stroke="#333" strokeWidth="4" /><line x1="200" y1="200" x2="110" y2="150" stroke="#333" strokeWidth="4" /><text x="50" y="100" fontSize="14">Battery</text><text x="350" y="100" fontSize="14">Igniter</text></svg></div></div>}
      testTab={<div className="p-4">Circuit test - igniter activation...</div>}
      mathTab={<div className="p-4">V = IR, P = I²R electrical power...</div>}
      workedExampleTab={<div className="p-4">Example: 12V battery, 6Ω total resistance...</div>}
      calculusTab={<div className="p-4">dP/dR shows power-resistance relationship...</div>}
      optimizeTab={<div className="p-4">Minimize cost while meeting power requirement...</div>}
    />
  );
}
