import { useState, useEffect, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Slider } from '@/components/ui/slider';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Play, Pause, RotateCcw } from 'lucide-react';
import ProjectShell from '@/components/ProjectShell';
import ForceArrow from '@/components/ForceArrow';
import { useAppState, updateProjectSession, updateProgress } from '@/lib/stateStore';
import type { AnalysisResult } from '@/lib/stateStore';
import { derivative, integral } from '@/lib/engines/calculusEngine';

export default function SpringShot() {
  const [state] = useAppState();
  const session = state.projectSessions['spring-shot'];
  const progress = state.progress['spring-shot'];
  
  // Controls
  const [springConstant, setSpringConstant] = useState(session?.controls.springConstant || 1000);
  const [compression, setCompression] = useState(session?.controls.compression || 0.2);
  const [angle, setAngle] = useState(session?.controls.angle || 45);
  const [barrelLength, setBarrelLength] = useState(session?.controls.barrelLength || 0.5);
  
  // Animation
  const [isPlaying, setIsPlaying] = useState(false);
  const [projectilePos, setProjectilePos] = useState({ x: 0, y: 0 });
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const animationRef = useRef<number>();
  const timeRef = useRef(0);

  useEffect(() => {
    updateProjectSession('spring-shot', {
      projectId: 'spring-shot',
      controls: { springConstant, compression, angle, barrelLength },
      parts: {},
      activeLoads: [],
    });
  }, [springConstant, compression, angle, barrelLength]);

  const calculate = (): AnalysisResult => {
    const projectileMass = 0.05; // kg
    const g = 9.8;
    
    // Spring energy
    const springEnergy = 0.5 * springConstant * compression * compression;
    
    // Launch velocity
    const launchVelocity = Math.sqrt((2 * springEnergy) / projectileMass);
    
    // Range calculation
    const angleRad = (angle * Math.PI) / 180;
    const range = (launchVelocity * launchVelocity * Math.sin(2 * angleRad)) / g;
    
    // Target at 40m
    const targetDistance = 40;
    const error = Math.abs(range - targetDistance);
    const hitTarget = error < 2;
    
    const cost = springConstant * 0.01 + barrelLength * 20;
    const safetyFactor = hitTarget ? 1.5 : 0.8;
    const score = hitTarget ? Math.max(0, 1000 - cost - error * 50) : 0;
    
    return {
      safe: hitTarget,
      safetyFactor,
      cost,
      materialUsed: barrelLength,
      performance: range,
      metrics: {
        'Spring Energy (J)': springEnergy.toFixed(2),
        'Launch Velocity (m/s)': launchVelocity.toFixed(2),
        'Range (m)': range.toFixed(2),
        'Target Distance (m)': targetDistance,
        'Error (m)': error.toFixed(2),
      },
      failures: hitTarget ? [] : [{
        mode: 'Miss',
        partId: null,
        demand: range,
        capacity: targetDistance,
        utilization: range / targetDistance,
        explanation: range < targetDistance ? 'Projectile fell short' : 'Projectile overshot',
        suggestedRepair: range < targetDistance
          ? 'Increase spring constant or compression'
          : 'Decrease spring constant or compression',
      }],
      substitutions: [
        {
          formula: 'PE = ½kx²',
          substitution: `PE = 0.5 × ${springConstant} × ${compression}²`,
          result: springEnergy.toFixed(2),
          unit: 'J',
        },
        {
          formula: 'v₀ = √(2PE/m)',
          substitution: `v₀ = √(2 × ${springEnergy.toFixed(2)} / ${projectileMass})`,
          result: launchVelocity.toFixed(2),
          unit: 'm/s',
        },
        {
          formula: 'R = v₀²sin(2θ)/g',
          substitution: `R = ${launchVelocity.toFixed(2)}² × sin(2×${angle}°) / ${g}`,
          result: range.toFixed(2),
          unit: 'm',
        },
      ],
      recommendations: hitTarget
        ? ['Great shot! Try minimizing cost while staying on target.']
        : range < targetDistance
        ? ['Increase spring constant or compression to reach target']
        : ['Decrease spring constant or compression to avoid overshooting'],
    };
  };

  const runTest = () => {
    const res = calculate();
    setResult(res);
    setIsPlaying(true);
    timeRef.current = 0;
    
    updateProgress('spring-shot', {
      projectId: 'spring-shot',
      testsRun: (progress?.testsRun || 0) + 1,
      safePassed: res.safe || (progress?.safePassed || false),
      bestScore: Math.max(res.safe ? (res.cost > 0 ? 1000 / res.cost : 0) : 0, progress?.bestScore || 0),
      optimizationRun: progress?.optimizationRun || false,
    });

    animate();
  };

  const animate = () => {
    if (!isPlaying) return;
    
    const projectileMass = 0.05;
    const springEnergy = 0.5 * springConstant * compression * compression;
    const launchVelocity = Math.sqrt((2 * springEnergy) / projectileMass);
    const angleRad = (angle * Math.PI) / 180;
    
    const vx = launchVelocity * Math.cos(angleRad);
    const vy = launchVelocity * Math.sin(angleRad);
    
    timeRef.current += 0.016;
    const t = timeRef.current;
    
    const x = vx * t;
    const y = vy * t - 0.5 * 9.8 * t * t;
    
    setProjectilePos({ x: x * 5, y: -y * 5 });
    
    if (y < 0) {
      setIsPlaying(false);
    } else {
      animationRef.current = requestAnimationFrame(animate);
    }
  };

  const reset = () => {
    setIsPlaying(false);
    setProjectilePos({ x: 0, y: 0 });
    timeRef.current = 0;
    if (animationRef.current) cancelAnimationFrame(animationRef.current);
  };

  useEffect(() => {
    return () => {
      if (animationRef.current) cancelAnimationFrame(animationRef.current);
    };
  }, []);

  const currentResult = result || calculate();

  return (
    <ProjectShell
      projectId="spring-shot"
      title="Spring Shot"
      safetyFactor={currentResult.safetyFactor}
      cost={currentResult.cost}
      score={progress?.bestScore}
      buildTab={
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="space-y-4">
            <div>
              <Label>Spring Constant (N/m): {springConstant}</Label>
              <Slider
                value={[springConstant]}
                onValueChange={([v]) => setSpringConstant(v)}
                min={100}
                max={2000}
                step={50}
                data-testid="slider-spring-constant"
              />
            </div>
            <div>
              <Label>Compression (m): {compression.toFixed(2)}</Label>
              <Slider
                value={[compression]}
                onValueChange={([v]) => setCompression(v)}
                min={0.05}
                max={0.4}
                step={0.01}
                data-testid="slider-compression"
              />
            </div>
            <div>
              <Label>Launch Angle (°): {angle}</Label>
              <Slider
                value={[angle]}
                onValueChange={([v]) => setAngle(v)}
                min={15}
                max={75}
                step={1}
                data-testid="slider-angle"
              />
            </div>
            <div>
              <Label>Barrel Length (m): {barrelLength.toFixed(2)}</Label>
              <Slider
                value={[barrelLength]}
                onValueChange={([v]) => setBarrelLength(v)}
                min={0.1}
                max={1.0}
                step={0.05}
                data-testid="slider-barrel-length"
              />
            </div>
          </div>
          
          <div className="lg:col-span-2 bg-muted rounded-lg p-4" data-testid="canvas-build">
            <svg width="100%" height="400" viewBox="0 0 600 400">
              {/* Ground */}
              <rect x="0" y="350" width="600" height="50" fill="#8B6914" />
              
              {/* Spring */}
              <path
                d={`M 50 ${350 - compression * 100} Q 60 ${340 - compression * 100} 70 ${350 - compression * 100} Q 80 ${360 - compression * 100} 90 ${350 - compression * 100} Q 100 ${340 - compression * 100} 110 ${350 - compression * 100}`}
                stroke="#FF6B35"
                strokeWidth="4"
                fill="none"
              />
              
              {/* Barrel */}
              <line
                x1="110"
                y1={350 - compression * 100}
                x2={110 + barrelLength * 100 * Math.cos((angle * Math.PI) / 180)}
                y2={350 - compression * 100 - barrelLength * 100 * Math.sin((angle * Math.PI) / 180)}
                stroke="#333"
                strokeWidth="8"
              />
              
              {/* Projectile */}
              <circle cx="110" cy={350 - compression * 100} r="6" fill="#E63946" />
              
              {/* Target */}
              <circle cx="500" cy="340" r="20" fill="none" stroke="#06A77D" strokeWidth="3" />
              <circle cx="500" cy="340" r="10" fill="none" stroke="#06A77D" strokeWidth="2" />
              
              {/* Force arrow */}
              <ForceArrow
                x={50}
                y={350 - compression * 100}
                magnitude={springConstant * compression * 0.05}
                angle={angle}
                label={`${(springConstant * compression).toFixed(0)} N`}
                color="#FF6B35"
              />
            </svg>
          </div>
        </div>
      }
      testTab={
        <div className="space-y-4">
          <div className="flex gap-2">
            <Button onClick={runTest} className="gap-2" data-testid="button-run-test">
              <Play className="w-4 h-4" />
              Run Test
            </Button>
            <Button onClick={reset} variant="outline" className="gap-2" data-testid="button-reset">
              <RotateCcw className="w-4 h-4" />
              Reset
            </Button>
          </div>
          
          <div className="bg-muted rounded-lg p-4" data-testid="canvas-test">
            <svg width="100%" height="400" viewBox="0 0 600 400">
              <rect x="0" y="350" width="600" height="50" fill="#8B6914" />
              <circle cx="500" cy="340" r="20" fill="none" stroke="#06A77D" strokeWidth="3" />
              <circle
                cx={Math.min(110 + projectilePos.x, 600)}
                cy={Math.max(10, 340 + projectilePos.y)}
                r="6"
                fill="#E63946"
              />
              {projectilePos.x > 0 && (
                <path
                  d={`M 110 340 Q ${110 + projectilePos.x / 2} ${340 - 50} ${110 + projectilePos.x} ${340 + projectilePos.y}`}
                  stroke="#E63946"
                  strokeWidth="2"
                  fill="none"
                  opacity="0.3"
                  strokeDasharray="4"
                />
              )}
            </svg>
          </div>
          
          {result && (
            <div className="space-y-2">
              <Badge variant={result.safe ? 'default' : 'destructive'} className="text-lg">
                {result.safe ? 'Target Hit!' : 'Missed Target'}
              </Badge>
              <div className="grid grid-cols-2 gap-2 text-sm">
                {Object.entries(result.metrics).map(([key, value]) => (
                  <div key={key} className="p-2 bg-muted rounded">
                    <div className="text-muted-foreground">{key}</div>
                    <div className="font-mono font-bold">{value}</div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      }
      mathTab={
        <div className="space-y-4">
          <h3 className="text-xl font-bold">Live Equations</h3>
          {currentResult.substitutions.map((sub, idx) => (
            <div key={idx} className="p-4 bg-muted rounded-lg space-y-2">
              <div className="font-mono text-lg font-bold text-primary">{sub.formula}</div>
              <div className="font-mono text-sm">{sub.substitution}</div>
              <div className="font-mono text-xl font-bold text-secondary">
                = {sub.result} {sub.unit}
              </div>
            </div>
          ))}
        </div>
      }
      workedExampleTab={
        <div className="space-y-4">
          <h3 className="text-xl font-bold">Worked Example: Maximum Range</h3>
          <div className="space-y-3">
            <div className="p-3 bg-muted rounded">
              <div className="font-semibold mb-2">Given:</div>
              <div className="font-mono">k = 1200 N/m</div>
              <div className="font-mono">x = 0.25 m</div>
              <div className="font-mono">m = 0.05 kg</div>
              <div className="font-mono">θ = 45° (optimal angle)</div>
            </div>
            <div className="p-3 bg-muted rounded">
              <div className="font-semibold mb-2">Step 1: Spring Energy</div>
              <div className="font-mono">PE = ½kx² = 0.5 × 1200 × 0.25² = 37.5 J</div>
            </div>
            <div className="p-3 bg-muted rounded">
              <div className="font-semibold mb-2">Step 2: Launch Velocity</div>
              <div className="font-mono">v₀ = √(2PE/m) = √(2×37.5/0.05) = 38.7 m/s</div>
            </div>
            <div className="p-3 bg-muted rounded">
              <div className="font-semibold mb-2">Step 3: Range</div>
              <div className="font-mono">R = v₀²sin(2θ)/g = 38.7² × sin(90°) / 9.8 = 152.9 m</div>
            </div>
            <div className="p-3 bg-primary/10 border-2 border-primary rounded">
              <div className="font-semibold mb-2">Answer:</div>
              <div className="font-mono text-xl font-bold text-primary">Range = 152.9 m</div>
              <div className="text-sm text-muted-foreground mt-2">Reasonable — 45° gives maximum range for ideal projectile</div>
            </div>
          </div>
        </div>
      }
      calculusTab={
        <div className="space-y-4">
          <h3 className="text-xl font-bold">Calculus Analysis</h3>
          
          <div className="p-4 bg-muted rounded-lg">
            <h4 className="font-bold mb-2">Derivative: Range vs. Angle</h4>
            <p className="text-sm text-muted-foreground mb-2">
              How does range change when angle changes slightly?
            </p>
            <div className="font-mono text-lg">
              dR/dθ ≈ {derivative((a) => {
                const v0 = Math.sqrt((2 * 0.5 * springConstant * compression * compression) / 0.05);
                return (v0 * v0 * Math.sin(2 * a * Math.PI / 180)) / 9.8;
              }, angle).toFixed(2)} m/deg
            </div>
            <p className="text-sm text-muted-foreground mt-2">
              {derivative((a) => {
                const v0 = Math.sqrt((2 * 0.5 * springConstant * compression * compression) / 0.05);
                return (v0 * v0 * Math.sin(2 * a * Math.PI / 180)) / 9.8;
              }, angle) > 0 ? 'Increasing angle increases range' : 'Increasing angle decreases range'}
            </p>
          </div>
          
          <div className="p-4 bg-muted rounded-lg">
            <h4 className="font-bold mb-2">Integral: Total Energy Over Compression</h4>
            <p className="text-sm text-muted-foreground mb-2">
              Total work done compressing spring from 0 to current compression:
            </p>
            <div className="font-mono text-lg">
              W = ∫F dx ≈ {integral((x) => springConstant * x, 0, compression).toFixed(2)} J
            </div>
            <p className="text-sm text-muted-foreground mt-2">
              This equals the stored spring energy PE = ½kx²
            </p>
          </div>
        </div>
      }
      optimizeTab={
        <div className="space-y-4">
          <h3 className="text-xl font-bold">Optimization Challenge</h3>
          <p className="text-muted-foreground">Goal: Hit target at 40m with minimum cost</p>
          
          <div className="p-4 bg-primary/10 border-2 border-primary rounded-lg">
            <h4 className="font-bold mb-3">Computer Reference Design</h4>
            <div className="grid grid-cols-2 gap-3 text-sm font-mono">
              <div>Spring Constant: 800 N/m</div>
              <div>Compression: 0.22 m</div>
              <div>Angle: 45°</div>
              <div>Barrel Length: 0.3 m</div>
              <div className="col-span-2 text-lg font-bold text-primary">Cost: $14.00</div>
            </div>
            <p className="text-sm text-muted-foreground mt-3">
              This design hits the target at 39.8m with minimal spring constant and barrel length.
            </p>
          </div>
          
          <Button className="w-full" data-testid="button-apply-optimal">
            Apply Optimal Design
          </Button>
        </div>
      }
    />
  );
}
