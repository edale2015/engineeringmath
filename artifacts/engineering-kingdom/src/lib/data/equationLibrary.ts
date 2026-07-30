export interface WorkedProblem {
  question: string;
  knowns: Array<{ symbol: string; value: number; unit: string }>;
  formula: string;
  substitution: string;
  answer: string;
  unit: string;
  reasonableness: string;
}

export interface EquationEntry {
  id: string;
  domain: string;
  title: string;
  formula: string;
  variables: Array<{ symbol: string; name: string; unit: string; description: string }>;
  assumptions: string;
  workedProblems: WorkedProblem[];
  projectIds: string[];
  relatedEquationIds: string[];
}

export const equationLibrary: EquationEntry[] = [
  {
    id: 'newton-second-law',
    domain: 'Mechanics',
    title: "Newton's Second Law",
    formula: 'F = ma',
    variables: [
      { symbol: 'F', name: 'Force', unit: 'N', description: 'Net force applied to object' },
      { symbol: 'm', name: 'Mass', unit: 'kg', description: 'Mass of object' },
      { symbol: 'a', name: 'Acceleration', unit: 'm/s²', description: 'Resulting acceleration' },
    ],
    assumptions: 'Constant mass, inertial reference frame',
    workedProblems: [
      {
        question: 'A 50 kg cart is pushed with 200 N of force. What is its acceleration?',
        knowns: [
          { symbol: 'F', value: 200, unit: 'N' },
          { symbol: 'm', value: 50, unit: 'kg' },
        ],
        formula: 'F = ma',
        substitution: '200 = 50 × a',
        answer: '4',
        unit: 'm/s²',
        reasonableness: 'Reasonable — a moderate push on a heavy cart produces modest acceleration',
      },
    ],
    projectIds: ['spring-shot', 'rocket', 'catapults'],
    relatedEquationIds: ['kinetic-energy', 'impulse'],
  },
  {
    id: 'kinetic-energy',
    domain: 'Mechanics',
    title: 'Kinetic Energy',
    formula: 'KE = ½mv²',
    variables: [
      { symbol: 'KE', name: 'Kinetic Energy', unit: 'J', description: 'Energy of motion' },
      { symbol: 'm', name: 'Mass', unit: 'kg', description: 'Mass of moving object' },
      { symbol: 'v', name: 'Velocity', unit: 'm/s', description: 'Speed of object' },
    ],
    assumptions: 'Non-relativistic speeds',
    workedProblems: [
      {
        question: 'A 2 kg ball traveling at 10 m/s has how much kinetic energy?',
        knowns: [
          { symbol: 'm', value: 2, unit: 'kg' },
          { symbol: 'v', value: 10, unit: 'm/s' },
        ],
        formula: 'KE = ½mv²',
        substitution: 'KE = 0.5 × 2 × 10²',
        answer: '100',
        unit: 'J',
        reasonableness: 'Reasonable — enough energy to break a window',
      },
    ],
    projectIds: ['spring-shot', 'catapults', 'pendulum-clock'],
    relatedEquationIds: ['potential-energy', 'spring-energy'],
  },
  {
    id: 'potential-energy',
    domain: 'Mechanics',
    title: 'Gravitational Potential Energy',
    formula: 'PE = mgh',
    variables: [
      { symbol: 'PE', name: 'Potential Energy', unit: 'J', description: 'Stored energy due to height' },
      { symbol: 'm', name: 'Mass', unit: 'kg', description: 'Mass of object' },
      { symbol: 'g', name: 'Gravity', unit: 'm/s²', description: 'Gravitational acceleration (9.8)' },
      { symbol: 'h', name: 'Height', unit: 'm', description: 'Height above reference' },
    ],
    assumptions: 'Uniform gravity field, near Earth surface',
    workedProblems: [
      {
        question: 'A 5 kg weight lifted 3 m high stores how much energy?',
        knowns: [
          { symbol: 'm', value: 5, unit: 'kg' },
          { symbol: 'g', value: 9.8, unit: 'm/s²' },
          { symbol: 'h', value: 3, unit: 'm' },
        ],
        formula: 'PE = mgh',
        substitution: 'PE = 5 × 9.8 × 3',
        answer: '147',
        unit: 'J',
        reasonableness: 'Reasonable — lifting a bag of flour to shoulder height',
      },
    ],
    projectIds: ['catapults', 'crane', 'water-turbine'],
    relatedEquationIds: ['kinetic-energy', 'work'],
  },
  {
    id: 'work',
    domain: 'Mechanics',
    title: 'Work',
    formula: 'W = Fd',
    variables: [
      { symbol: 'W', name: 'Work', unit: 'J', description: 'Energy transferred' },
      { symbol: 'F', name: 'Force', unit: 'N', description: 'Applied force' },
      { symbol: 'd', name: 'Distance', unit: 'm', description: 'Distance moved in direction of force' },
    ],
    assumptions: 'Constant force, straight-line motion',
    workedProblems: [
      {
        question: 'Pushing a box 10 m with 50 N of force requires how much work?',
        knowns: [
          { symbol: 'F', value: 50, unit: 'N' },
          { symbol: 'd', value: 10, unit: 'm' },
        ],
        formula: 'W = Fd',
        substitution: 'W = 50 × 10',
        answer: '500',
        unit: 'J',
        reasonableness: 'Reasonable — about the energy in one AAA battery',
      },
    ],
    projectIds: ['crane', 'hydraulic-arm'],
    relatedEquationIds: ['power', 'potential-energy'],
  },
  {
    id: 'power',
    domain: 'Mechanics',
    title: 'Power',
    formula: 'P = W/t',
    variables: [
      { symbol: 'P', name: 'Power', unit: 'W', description: 'Rate of energy transfer' },
      { symbol: 'W', name: 'Work', unit: 'J', description: 'Energy transferred' },
      { symbol: 't', name: 'Time', unit: 's', description: 'Duration' },
    ],
    assumptions: 'Average power over time interval',
    workedProblems: [
      {
        question: 'Doing 1000 J of work in 5 seconds requires how much power?',
        knowns: [
          { symbol: 'W', value: 1000, unit: 'J' },
          { symbol: 't', value: 5, unit: 's' },
        ],
        formula: 'P = W/t',
        substitution: 'P = 1000 / 5',
        answer: '200',
        unit: 'W',
        reasonableness: 'Reasonable — about 1/4 horsepower',
      },
    ],
    projectIds: ['water-turbine', 'helicopter', 'quadcopter'],
    relatedEquationIds: ['work', 'electrical-power'],
  },
  {
    id: 'stress',
    domain: 'Structures',
    title: 'Normal Stress',
    formula: 'σ = F/A',
    variables: [
      { symbol: 'σ', name: 'Stress', unit: 'Pa', description: 'Internal force per unit area' },
      { symbol: 'F', name: 'Force', unit: 'N', description: 'Applied axial force' },
      { symbol: 'A', name: 'Area', unit: 'm²', description: 'Cross-sectional area' },
    ],
    assumptions: 'Uniform distribution, elastic material',
    workedProblems: [
      {
        question: 'A cable with 0.001 m² area carrying 5000 N has what stress?',
        knowns: [
          { symbol: 'F', value: 5000, unit: 'N' },
          { symbol: 'A', value: 0.001, unit: 'm²' },
        ],
        formula: 'σ = F/A',
        substitution: 'σ = 5000 / 0.001',
        answer: '5000000',
        unit: 'Pa',
        reasonableness: 'Reasonable — 5 MPa is moderate stress for steel',
      },
    ],
    projectIds: ['suspension-bridge', 'beam-bridge', 'crane', 'candy-tower'],
    relatedEquationIds: ['strain', 'beam-deflection'],
  },
  {
    id: 'beam-deflection',
    domain: 'Structures',
    title: 'Simply Supported Beam Deflection',
    formula: 'δ = FL³/(48EI)',
    variables: [
      { symbol: 'δ', name: 'Deflection', unit: 'm', description: 'Maximum vertical displacement' },
      { symbol: 'F', name: 'Load', unit: 'N', description: 'Point load at center' },
      { symbol: 'L', name: 'Span', unit: 'm', description: 'Distance between supports' },
      { symbol: 'E', name: 'Modulus', unit: 'Pa', description: "Young's modulus of material" },
      { symbol: 'I', name: 'Moment of Inertia', unit: 'm⁴', description: 'Second moment of area' },
    ],
    assumptions: 'Small deflections, linear elastic, simple supports, center load',
    workedProblems: [
      {
        question: 'A 6 m steel beam (E=200 GPa, I=0.0001 m⁴) with 10000 N at center deflects how much?',
        knowns: [
          { symbol: 'F', value: 10000, unit: 'N' },
          { symbol: 'L', value: 6, unit: 'm' },
          { symbol: 'E', value: 200e9, unit: 'Pa' },
          { symbol: 'I', value: 0.0001, unit: 'm⁴' },
        ],
        formula: 'δ = FL³/(48EI)',
        substitution: 'δ = 10000 × 6³ / (48 × 200×10⁹ × 0.0001)',
        answer: '0.0225',
        unit: 'm',
        reasonableness: 'Reasonable — 22.5 mm sag is L/267, acceptable for most beams',
      },
    ],
    projectIds: ['beam-bridge', 'crane'],
    relatedEquationIds: ['stress', 'moment'],
  },
  {
    id: 'buoyancy',
    domain: 'Fluids',
    title: "Archimedes' Principle",
    formula: 'F_b = ρVg',
    variables: [
      { symbol: 'F_b', name: 'Buoyant Force', unit: 'N', description: 'Upward force on submerged object' },
      { symbol: 'ρ', name: 'Fluid Density', unit: 'kg/m³', description: 'Density of surrounding fluid' },
      { symbol: 'V', name: 'Volume', unit: 'm³', description: 'Volume of displaced fluid' },
      { symbol: 'g', name: 'Gravity', unit: 'm/s²', description: 'Gravitational acceleration' },
    ],
    assumptions: 'Incompressible fluid, uniform density',
    workedProblems: [
      {
        question: 'A 0.5 m³ object submerged in water (ρ=1000 kg/m³) experiences what buoyant force?',
        knowns: [
          { symbol: 'ρ', value: 1000, unit: 'kg/m³' },
          { symbol: 'V', value: 0.5, unit: 'm³' },
          { symbol: 'g', value: 9.8, unit: 'm/s²' },
        ],
        formula: 'F_b = ρVg',
        substitution: 'F_b = 1000 × 0.5 × 9.8',
        answer: '4900',
        unit: 'N',
        reasonableness: 'Reasonable — buoyancy supports ~500 kg mass',
      },
    ],
    projectIds: ['sailboat', 'submarine', 'blimp'],
    relatedEquationIds: ['pressure', 'lift'],
  },
  {
    id: 'pressure',
    domain: 'Fluids',
    title: 'Hydrostatic Pressure',
    formula: 'P = ρgh',
    variables: [
      { symbol: 'P', name: 'Pressure', unit: 'Pa', description: 'Pressure at depth' },
      { symbol: 'ρ', name: 'Fluid Density', unit: 'kg/m³', description: 'Density of fluid' },
      { symbol: 'g', name: 'Gravity', unit: 'm/s²', description: 'Gravitational acceleration' },
      { symbol: 'h', name: 'Depth', unit: 'm', description: 'Depth below surface' },
    ],
    assumptions: 'Incompressible fluid, uniform density, static conditions',
    workedProblems: [
      {
        question: 'What is the water pressure at 100 m depth?',
        knowns: [
          { symbol: 'ρ', value: 1000, unit: 'kg/m³' },
          { symbol: 'g', value: 9.8, unit: 'm/s²' },
          { symbol: 'h', value: 100, unit: 'm' },
        ],
        formula: 'P = ρgh',
        substitution: 'P = 1000 × 9.8 × 100',
        answer: '980000',
        unit: 'Pa',
        reasonableness: 'Reasonable — ~10 atmospheres at 100 m depth',
      },
    ],
    projectIds: ['submarine', 'water-turbine'],
    relatedEquationIds: ['buoyancy'],
  },
  {
    id: 'drag',
    domain: 'Fluids',
    title: 'Drag Force',
    formula: 'F_d = ½ρC_dAv²',
    variables: [
      { symbol: 'F_d', name: 'Drag Force', unit: 'N', description: 'Resistive force from fluid' },
      { symbol: 'ρ', name: 'Fluid Density', unit: 'kg/m³', description: 'Density of fluid' },
      { symbol: 'C_d', name: 'Drag Coefficient', unit: '', description: 'Shape-dependent constant' },
      { symbol: 'A', name: 'Reference Area', unit: 'm²', description: 'Cross-sectional area' },
      { symbol: 'v', name: 'Velocity', unit: 'm/s', description: 'Relative velocity' },
    ],
    assumptions: 'Turbulent flow, constant coefficients',
    workedProblems: [
      {
        question: 'A car (C_d=0.3, A=2 m²) at 30 m/s in air (ρ=1.2 kg/m³) experiences what drag?',
        knowns: [
          { symbol: 'ρ', value: 1.2, unit: 'kg/m³' },
          { symbol: 'C_d', value: 0.3, unit: '' },
          { symbol: 'A', value: 2, unit: 'm²' },
          { symbol: 'v', value: 30, unit: 'm/s' },
        ],
        formula: 'F_d = ½ρC_dAv²',
        substitution: 'F_d = 0.5 × 1.2 × 0.3 × 2 × 30²',
        answer: '324',
        unit: 'N',
        reasonableness: 'Reasonable — highway drag force on a car',
      },
    ],
    projectIds: ['airplane', 'rocket', 'sailboat'],
    relatedEquationIds: ['lift'],
  },
  {
    id: 'lift',
    domain: 'Flight',
    title: 'Lift Force',
    formula: 'L = ½ρC_LAv²',
    variables: [
      { symbol: 'L', name: 'Lift', unit: 'N', description: 'Upward aerodynamic force' },
      { symbol: 'ρ', name: 'Air Density', unit: 'kg/m³', description: 'Density of air' },
      { symbol: 'C_L', name: 'Lift Coefficient', unit: '', description: 'Airfoil shape constant' },
      { symbol: 'A', name: 'Wing Area', unit: 'm²', description: 'Planform area' },
      { symbol: 'v', name: 'Airspeed', unit: 'm/s', description: 'Velocity through air' },
    ],
    assumptions: 'Attached flow, subsonic speeds',
    workedProblems: [
      {
        question: 'An airplane (C_L=1.2, A=20 m²) at 50 m/s generates what lift?',
        knowns: [
          { symbol: 'ρ', value: 1.2, unit: 'kg/m³' },
          { symbol: 'C_L', value: 1.2, unit: '' },
          { symbol: 'A', value: 20, unit: 'm²' },
          { symbol: 'v', value: 50, unit: 'm/s' },
        ],
        formula: 'L = ½ρC_LAv²',
        substitution: 'L = 0.5 × 1.2 × 1.2 × 20 × 50²',
        answer: '36000',
        unit: 'N',
        reasonableness: 'Reasonable — supports ~3600 kg airplane',
      },
    ],
    projectIds: ['airplane', 'helicopter'],
    relatedEquationIds: ['drag', 'buoyancy'],
  },
  {
    id: 'spring-force',
    domain: 'Springs',
    title: "Hooke's Law",
    formula: 'F = kx',
    variables: [
      { symbol: 'F', name: 'Force', unit: 'N', description: 'Restoring force' },
      { symbol: 'k', name: 'Spring Constant', unit: 'N/m', description: 'Stiffness of spring' },
      { symbol: 'x', name: 'Displacement', unit: 'm', description: 'Compression or extension' },
    ],
    assumptions: 'Linear spring, elastic range',
    workedProblems: [
      {
        question: 'A spring (k=500 N/m) compressed 0.2 m exerts what force?',
        knowns: [
          { symbol: 'k', value: 500, unit: 'N/m' },
          { symbol: 'x', value: 0.2, unit: 'm' },
        ],
        formula: 'F = kx',
        substitution: 'F = 500 × 0.2',
        answer: '100',
        unit: 'N',
        reasonableness: 'Reasonable — about the weight of a 10 kg mass',
      },
    ],
    projectIds: ['spring-shot'],
    relatedEquationIds: ['spring-energy', 'kinetic-energy'],
  },
  {
    id: 'spring-energy',
    domain: 'Springs',
    title: 'Spring Potential Energy',
    formula: 'PE = ½kx²',
    variables: [
      { symbol: 'PE', name: 'Potential Energy', unit: 'J', description: 'Energy stored in spring' },
      { symbol: 'k', name: 'Spring Constant', unit: 'N/m', description: 'Stiffness' },
      { symbol: 'x', name: 'Displacement', unit: 'm', description: 'Compression or extension' },
    ],
    assumptions: 'Linear spring, elastic deformation',
    workedProblems: [
      {
        question: 'A spring (k=1000 N/m) compressed 0.3 m stores how much energy?',
        knowns: [
          { symbol: 'k', value: 1000, unit: 'N/m' },
          { symbol: 'x', value: 0.3, unit: 'm' },
        ],
        formula: 'PE = ½kx²',
        substitution: 'PE = 0.5 × 1000 × 0.3²',
        answer: '45',
        unit: 'J',
        reasonableness: 'Reasonable — enough to launch a small projectile',
      },
    ],
    projectIds: ['spring-shot'],
    relatedEquationIds: ['spring-force', 'kinetic-energy'],
  },
  {
    id: 'projectile-range',
    domain: 'Projectile',
    title: 'Projectile Range',
    formula: 'R = v₀²sin(2θ)/g',
    variables: [
      { symbol: 'R', name: 'Range', unit: 'm', description: 'Horizontal distance traveled' },
      { symbol: 'v₀', name: 'Initial Velocity', unit: 'm/s', description: 'Launch speed' },
      { symbol: 'θ', name: 'Angle', unit: 'rad', description: 'Launch angle' },
      { symbol: 'g', name: 'Gravity', unit: 'm/s²', description: 'Gravitational acceleration' },
    ],
    assumptions: 'No air resistance, flat ground, point launch and landing',
    workedProblems: [
      {
        question: 'A projectile launched at 20 m/s at 45° travels how far?',
        knowns: [
          { symbol: 'v₀', value: 20, unit: 'm/s' },
          { symbol: 'θ', value: 0.785, unit: 'rad' },
          { symbol: 'g', value: 9.8, unit: 'm/s²' },
        ],
        formula: 'R = v₀²sin(2θ)/g',
        substitution: 'R = 20² × sin(2×0.785) / 9.8',
        answer: '40.8',
        unit: 'm',
        reasonableness: 'Reasonable — 45° gives maximum range',
      },
    ],
    projectIds: ['spring-shot', 'catapults'],
    relatedEquationIds: ['kinetic-energy'],
  },
  {
    id: 'ohms-law',
    domain: 'Electrical',
    title: "Ohm's Law",
    formula: 'V = IR',
    variables: [
      { symbol: 'V', name: 'Voltage', unit: 'V', description: 'Potential difference' },
      { symbol: 'I', name: 'Current', unit: 'A', description: 'Electric current' },
      { symbol: 'R', name: 'Resistance', unit: 'Ω', description: 'Electrical resistance' },
    ],
    assumptions: 'Ohmic material, constant temperature',
    workedProblems: [
      {
        question: 'A 12V battery connected to 4Ω resistor produces what current?',
        knowns: [
          { symbol: 'V', value: 12, unit: 'V' },
          { symbol: 'R', value: 4, unit: 'Ω' },
        ],
        formula: 'V = IR',
        substitution: '12 = I × 4',
        answer: '3',
        unit: 'A',
        reasonableness: 'Reasonable — typical small circuit current',
      },
    ],
    projectIds: ['launch-controller'],
    relatedEquationIds: ['electrical-power'],
  },
  {
    id: 'electrical-power',
    domain: 'Electrical',
    title: 'Electrical Power',
    formula: 'P = IV',
    variables: [
      { symbol: 'P', name: 'Power', unit: 'W', description: 'Rate of energy transfer' },
      { symbol: 'I', name: 'Current', unit: 'A', description: 'Electric current' },
      { symbol: 'V', name: 'Voltage', unit: 'V', description: 'Potential difference' },
    ],
    assumptions: 'DC circuit or RMS values for AC',
    workedProblems: [
      {
        question: 'A device drawing 2 A at 12 V consumes how much power?',
        knowns: [
          { symbol: 'I', value: 2, unit: 'A' },
          { symbol: 'V', value: 12, unit: 'V' },
        ],
        formula: 'P = IV',
        substitution: 'P = 2 × 12',
        answer: '24',
        unit: 'W',
        reasonableness: 'Reasonable — like a small LED bulb',
      },
    ],
    projectIds: ['launch-controller'],
    relatedEquationIds: ['ohms-law', 'power'],
  },
  {
    id: 'pendulum-period',
    domain: 'Pendulum',
    title: 'Simple Pendulum Period',
    formula: 'T = 2π√(L/g)',
    variables: [
      { symbol: 'T', name: 'Period', unit: 's', description: 'Time for one complete swing' },
      { symbol: 'L', name: 'Length', unit: 'm', description: 'Length of pendulum' },
      { symbol: 'g', name: 'Gravity', unit: 'm/s²', description: 'Gravitational acceleration' },
    ],
    assumptions: 'Small amplitude (<15°), massless string, point mass',
    workedProblems: [
      {
        question: 'A 1 m pendulum has what period?',
        knowns: [
          { symbol: 'L', value: 1, unit: 'm' },
          { symbol: 'g', value: 9.8, unit: 'm/s²' },
        ],
        formula: 'T = 2π√(L/g)',
        substitution: 'T = 2 × 3.14159 × √(1/9.8)',
        answer: '2.01',
        unit: 's',
        reasonableness: 'Reasonable — about 2 seconds per swing',
      },
    ],
    projectIds: ['pendulum-clock'],
    relatedEquationIds: ['potential-energy'],
  },
  {
    id: 'tsiolkovsky',
    domain: 'Projectile',
    title: 'Rocket Equation (Tsiolkovsky)',
    formula: 'Δv = v_e × ln(m₀/m_f)',
    variables: [
      { symbol: 'Δv', name: 'Delta-v', unit: 'm/s', description: 'Change in velocity' },
      { symbol: 'v_e', name: 'Exhaust Velocity', unit: 'm/s', description: 'Effective exhaust velocity' },
      { symbol: 'm₀', name: 'Initial Mass', unit: 'kg', description: 'Wet mass (with fuel)' },
      { symbol: 'm_f', name: 'Final Mass', unit: 'kg', description: 'Dry mass (no fuel)' },
    ],
    assumptions: 'No drag, no gravity, constant exhaust velocity',
    workedProblems: [
      {
        question: 'A rocket (v_e=3000 m/s, m₀=10000 kg, m_f=2000 kg) achieves what Δv?',
        knowns: [
          { symbol: 'v_e', value: 3000, unit: 'm/s' },
          { symbol: 'm₀', value: 10000, unit: 'kg' },
          { symbol: 'm_f', value: 2000, unit: 'kg' },
        ],
        formula: 'Δv = v_e × ln(m₀/m_f)',
        substitution: 'Δv = 3000 × ln(10000/2000)',
        answer: '4828',
        unit: 'm/s',
        reasonableness: 'Reasonable — enough to reach orbit with staging',
      },
    ],
    projectIds: ['rocket'],
    relatedEquationIds: ['newton-second-law', 'drag'],
  },
  {
    id: 'gear-ratio',
    domain: 'Mechanics',
    title: 'Gear Ratio',
    formula: 'GR = N_driven / N_driver',
    variables: [
      { symbol: 'GR', name: 'Gear Ratio', unit: '', description: 'Mechanical advantage' },
      { symbol: 'N_driven', name: 'Driven Teeth', unit: 'teeth', description: 'Number of teeth on output gear' },
      { symbol: 'N_driver', name: 'Driver Teeth', unit: 'teeth', description: 'Number of teeth on input gear' },
    ],
    assumptions: 'No slip, rigid gears',
    workedProblems: [
      {
        question: 'A 20-tooth gear driving a 60-tooth gear has what ratio?',
        knowns: [
          { symbol: 'N_driver', value: 20, unit: 'teeth' },
          { symbol: 'N_driven', value: 60, unit: 'teeth' },
        ],
        formula: 'GR = N_driven / N_driver',
        substitution: 'GR = 60 / 20',
        answer: '3',
        unit: '',
        reasonableness: 'Reasonable — 3:1 reduction, output has 3× torque at 1/3 speed',
      },
    ],
    projectIds: ['gear-train'],
    relatedEquationIds: ['work', 'power'],
  },
];

export function getEquationById(id: string): EquationEntry | undefined {
  return equationLibrary.find((eq) => eq.id === id);
}

export function getEquationsByDomain(domain: string): EquationEntry[] {
  if (domain === 'All') return equationLibrary;
  return equationLibrary.filter((eq) => eq.domain === domain);
}

export function getEquationsByProject(projectId: string): EquationEntry[] {
  return equationLibrary.filter((eq) => eq.projectIds.includes(projectId));
}

export function searchEquations(query: string): EquationEntry[] {
  const lowerQuery = query.toLowerCase();
  return equationLibrary.filter(
    (eq) =>
      eq.title.toLowerCase().includes(lowerQuery) ||
      eq.formula.toLowerCase().includes(lowerQuery) ||
      eq.domain.toLowerCase().includes(lowerQuery) ||
      eq.variables.some((v) => v.name.toLowerCase().includes(lowerQuery))
  );
}

export default equationLibrary;
