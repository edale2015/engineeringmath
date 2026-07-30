export interface ProjectDefinition {
  id: string;
  title: string;
  world: string;
  description: string;
  icon: string;
  difficulty: number;
}

export const projectDefinitions: ProjectDefinition[] = [
  {
    id: 'spring-shot',
    title: 'Spring Shot',
    world: 'Structures',
    description: 'Launch candy projectiles with spring-powered catapult physics',
    icon: '🎯',
    difficulty: 1,
  },
  {
    id: 'candy-tower',
    title: 'Candy Tower',
    world: 'Structures',
    description: 'Build multi-story towers and defend against monkey pushes and wolf huffs',
    icon: '🏗️',
    difficulty: 2,
  },
  {
    id: 'beam-bridge',
    title: 'Beam Bridge',
    world: 'Structures',
    description: 'Design bridges to support walking elephants and banana carts',
    icon: '🌉',
    difficulty: 2,
  },
  {
    id: 'suspension-bridge',
    title: 'Suspension Bridge',
    world: 'Structures',
    description: 'Engineer cable suspension bridges for animal parades and earthquakes',
    icon: '🌁',
    difficulty: 3,
  },
  {
    id: 'sailboat',
    title: 'Sailboat',
    world: 'Water',
    description: 'Balance buoyancy and stability with cargo and passengers in waves',
    icon: '⛵',
    difficulty: 2,
  },
  {
    id: 'submarine',
    title: 'Submarine',
    world: 'Water',
    description: 'Control ballast tanks to achieve neutral buoyancy at depth',
    icon: '🛥️',
    difficulty: 3,
  },
  {
    id: 'blimp',
    title: 'Blimp',
    world: 'Air',
    description: 'Lighter-than-air flight with helium cells and payload management',
    icon: '🎈',
    difficulty: 2,
  },
  {
    id: 'airplane',
    title: 'Airplane',
    world: 'Air',
    description: 'Generate lift and minimize drag for stable flight with cargo',
    icon: '✈️',
    difficulty: 3,
  },
  {
    id: 'helicopter',
    title: 'Helicopter',
    world: 'Air',
    description: 'Control rotor thrust and power for rescue missions in gusts',
    icon: '🚁',
    difficulty: 3,
  },
  {
    id: 'quadcopter',
    title: 'Quadcopter',
    world: 'Air',
    description: 'Balance four rotors to deliver packages through ring obstacles',
    icon: '🛸',
    difficulty: 3,
  },
  {
    id: 'rocket',
    title: 'Rocket',
    world: 'Air',
    description: 'Optimize thrust, mass ratio, and drag for maximum altitude',
    icon: '🚀',
    difficulty: 4,
  },
  {
    id: 'launch-controller',
    title: 'Launch Controller',
    world: 'Power',
    description: 'Design electrical circuits with switches, resistors, and igniters',
    icon: '⚡',
    difficulty: 2,
  },
  {
    id: 'catapults',
    title: 'Catapults',
    world: 'Power',
    description: 'Build trebuchets and catapults with counterweights and slings',
    icon: '⚔️',
    difficulty: 3,
  },
  {
    id: 'hydraulic-arm',
    title: 'Hydraulic Arm',
    world: 'Power',
    description: 'Apply hydraulic pressure multiplication to lift heavy loads',
    icon: '🦾',
    difficulty: 3,
  },
  {
    id: 'water-turbine',
    title: 'Water Turbine',
    world: 'Power',
    description: 'Harness waterfall flow for rotational power and torque',
    icon: '💧',
    difficulty: 2,
  },
  {
    id: 'gear-train',
    title: 'Gear Train',
    world: 'Power',
    description: 'Chain gears for mechanical advantage and speed reduction',
    icon: '⚙️',
    difficulty: 2,
  },
  {
    id: 'pendulum-clock',
    title: 'Pendulum Clock',
    world: 'Power',
    description: 'Tune pendulum length for precise timekeeping with escapements',
    icon: '⏰',
    difficulty: 2,
  },
  {
    id: 'crane',
    title: 'Crane',
    world: 'Power',
    description: 'Prevent tipping with counterweights and cable tension limits',
    icon: '🏗️',
    difficulty: 4,
  },
  {
    id: 'rube-goldberg',
    title: 'Rube Goldberg',
    world: 'Power',
    description: 'Chain reaction machine with energy cascades through stages',
    icon: '🎪',
    difficulty: 4,
  },
];

export function getProjectById(id: string): ProjectDefinition | undefined {
  return projectDefinitions.find((p) => p.id === id);
}

export function getProjectsByWorld(world: string): ProjectDefinition[] {
  return projectDefinitions.filter((p) => p.world === world);
}

export const worlds = ['Structures', 'Water', 'Air', 'Power'];

export default projectDefinitions;
