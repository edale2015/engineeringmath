import type { FailureEvent } from '../stateStore';

export interface MemberResult {
  id: string;
  demand: number;
  capacity: number;
  utilization: number;
  mode: string;
}

export function analyzeFailures(members: MemberResult[]): FailureEvent[] {
  const failures: FailureEvent[] = [];

  // Sort by utilization descending
  const sorted = [...members].sort((a, b) => b.utilization - a.utilization);

  sorted.forEach((member) => {
    if (member.utilization > 1.0) {
      failures.push({
        mode: member.mode,
        partId: member.id,
        demand: member.demand,
        capacity: member.capacity,
        utilization: member.utilization,
        explanation: `${member.mode} failure: demand (${member.demand.toFixed(1)}) exceeds capacity (${member.capacity.toFixed(1)})`,
        suggestedRepair: getSuggestedRepair(member),
      });
    }
  });

  return failures;
}

function getSuggestedRepair(member: MemberResult): string {
  const overage = ((member.utilization - 1.0) * 100).toFixed(0);
  
  if (member.mode.includes('stress') || member.mode.includes('tension')) {
    return `Increase cross-sectional area by at least ${overage}% or use stronger material`;
  }
  
  if (member.mode.includes('buckling') || member.mode.includes('compression')) {
    return `Increase member thickness or add bracing to reduce effective length`;
  }
  
  if (member.mode.includes('deflection')) {
    return `Increase beam depth or add intermediate supports`;
  }
  
  if (member.mode.includes('shear')) {
    return `Increase web thickness or add shear reinforcement`;
  }
  
  if (member.mode.includes('moment') || member.mode.includes('bending')) {
    return `Increase section modulus or reduce span length`;
  }

  return `Reduce load by ${overage}% or strengthen this component`;
}

export function findFailurePoint(
  calculate: (load: number) => MemberResult[],
  startLoad: number,
  loadStep: number,
  maxIterations: number = 50
): number {
  let low = 0;
  let high = startLoad * 3;
  let safeLoad = 0;

  for (let i = 0; i < maxIterations; i++) {
    const testLoad = (low + high) / 2;
    const results = calculate(testLoad);
    const maxUtil = Math.max(...results.map(r => r.utilization));

    if (maxUtil <= 1.0) {
      safeLoad = testLoad;
      low = testLoad;
    } else {
      high = testLoad;
    }

    if (Math.abs(high - low) < loadStep * 0.1) break;
  }

  return safeLoad;
}

export default {
  analyzeFailures,
  findFailurePoint,
};
