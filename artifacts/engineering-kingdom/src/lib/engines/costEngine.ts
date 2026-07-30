import type { PartState } from '../stateStore';

export interface CostBreakdown {
  total: number;
  material: number;
  connections: number;
  foundation: number;
  energy: number;
  details: Record<string, number>;
}

const MATERIAL_COSTS: Record<string, number> = {
  steel: 2.5,
  aluminum: 3.8,
  wood: 1.2,
  concrete: 0.8,
  cable: 4.5,
  fabric: 2.0,
  composite: 6.0,
};

const CONNECTION_COST_PER_JOINT = 15;
const FOUNDATION_COST_BASE = 50;

export function computeCost(parts: PartState[], projectType?: string): CostBreakdown {
  let materialCost = 0;
  let connectionCost = 0;
  let foundationCost = 0;
  let energyCost = 0;
  const details: Record<string, number> = {};

  let connectionCount = 0;
  let hasFoundation = false;

  parts.forEach((part) => {
    const volume = part.properties.volume || 1;
    const length = part.properties.length || 1;
    const area = part.properties.area || 1;
    const material = part.properties.material || 'steel';
    
    const unitCost = MATERIAL_COSTS[material] || MATERIAL_COSTS.steel;
    const partCost = unitCost * (volume || length || area);
    
    materialCost += partCost;
    details[part.id] = partCost;

    // Count connections
    if (part.type.includes('joint') || part.type.includes('connection')) {
      connectionCount++;
    }

    if (part.type.includes('foundation') || part.type.includes('footing')) {
      hasFoundation = true;
    }

    // Energy costs for powered systems
    if (part.properties.power) {
      energyCost += part.properties.power * 0.1;
    }
  });

  connectionCost = connectionCount * CONNECTION_COST_PER_JOINT;
  
  if (hasFoundation || projectType === 'structure') {
    foundationCost = FOUNDATION_COST_BASE;
  }

  const total = materialCost + connectionCost + foundationCost + energyCost;

  return {
    total,
    material: materialCost,
    connections: connectionCost,
    foundation: foundationCost,
    energy: energyCost,
    details,
  };
}

export default {
  computeCost,
};
