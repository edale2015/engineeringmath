/**
 * Candy Tower Data Model
 * Pure TypeScript types — no React imports.
 * All physics calculations use these structures.
 */

// ─── Geometry ────────────────────────────────────────────────────────────────

/** A 2D point in the tower coordinate system (metres). */
export interface Vec2 {
  x: number;
  y: number;
}

// ─── Structural elements ──────────────────────────────────────────────────────

/**
 * A structural node (joint) in the tower.
 * Nodes are at grid intersections; members connect pairs of nodes.
 */
export interface TowerNode {
  id: string;
  /** Position in metres, origin at ground centre. */
  pos: Vec2;
  /** Applied external force at this node (N). Accumulated from all active load actors. */
  fx: number;
  fy: number;
  /** True when placed as a marshmallow joint marker (cosmetic snap target, not structural). */
  isJoint?: boolean;
}

/** The type of candy structural member. */
export type MemberKind =
  | 'column'
  | 'beam'
  | 'diagonal-left'
  | 'diagonal-right'
  | 'floor'
  | 'foundation';

/** A structural member connecting two nodes. */
export interface TowerMember {
  id: string;
  nodeAId: string;
  nodeBId: string;
  kind: MemberKind;
  /** Cross-sectional area (m²). Increases with candy layers. */
  area: number;
  /** Young's modulus (Pa). Depends on material. */
  modulus: number;
  /** Tensile capacity (N). */
  tensileCapacity: number;
  /** Compressive capacity (N) — may be overridden by buckling. */
  compressiveCapacity: number;
  /** Number of candy layers (1 = single, up to 4). */
  layers: number;
  materialId: string;
  /** Unit cost per metre of this material ($/m). */
  costPerMetre: number;
  /** Whether this member is currently active in the model. */
  active: boolean;
  /**
   * Ghost state — member was deleted but kept as a restoration ghost.
   * Ghost members do not enter the solver.
   */
  isGhost: boolean;
}

/** A boundary support (pin or roller) applied to a node. */
export interface TowerSupport {
  id: string;
  nodeId: string;
  /** 'pin' restrains both x and y; 'roller-x' only x; 'roller-y' only y. */
  type: 'pin' | 'roller-x' | 'roller-y';
}

// ─── Materials ───────────────────────────────────────────────────────────────

/** Material definition for candy structural members. */
export interface MaterialDefinition {
  id: string;
  name: string;
  /** Display colour for the SVG. */
  colour: string;
  /** Young's modulus (Pa). */
  modulus: number;
  /** Tensile strength per unit area (Pa). */
  tensileStrength: number;
  /** Compressive strength per unit area (Pa). */
  compressiveStrength: number;
  /** Cost per metre per layer ($/m). */
  costPerMetrePerLayer: number;
  /** Density (kg/m³) for mass/weight calculations. */
  density: number;
}

// ─── Loads ───────────────────────────────────────────────────────────────────

/** Type of animated load actor. */
export type LoadActorKind =
  | 'monkey'
  | 'wolf'
  | 'elephant'
  | 'banana'
  | 'wind-left'
  | 'wind-right'
  | 'wind-roof'
  | 'lightning'
  | 'earthquake';

/** A load contributed by a single actor to the global load vector. */
export interface LoadVector {
  /** The actor that generated this load. */
  actorKind: LoadActorKind;
  /** Node id this force is applied to. */
  nodeId: string;
  /** Force in x direction (N). Positive = rightward. */
  fx: number;
  /** Force in y direction (N). Positive = upward. */
  fy: number;
}

/** Settings for a specific load actor in the current test scenario. */
export interface LoadActorState {
  kind: LoadActorKind;
  /** Whether this actor is currently active. */
  active: boolean;
  /** Primary magnitude setting (N for forces, Mw for earthquake). */
  magnitude: number;
  /** Which story or floor the actor targets (0 = ground, 1 = first floor, etc.). */
  targetStory: number;
  /** Additional actor-specific parameters. */
  params: Record<string, number>;
}

// ─── Solver ──────────────────────────────────────────────────────────────────

/** Per-member result from the truss solver. */
export interface MemberResult {
  memberId: string;
  /** Axial force (N). Positive = tension, negative = compression. */
  axialForce: number;
  isTension: boolean;
  isCompression: boolean;
  /** Stress = axialForce / area (Pa). */
  stress: number;
  /** Utilization = |axialForce| / capacity (0–1+). */
  utilization: number;
  /** Safety factor = capacity / |demand| (>1 = safe). */
  safetyFactor: number;
  /** Axial displacement (elongation/shortening) in metres. */
  deformation: number;
  /** Euler buckling capacity Pcr (N). Only relevant for compression. */
  bucklingCapacity: number;
  /** True if this member has buckled. */
  hasBuckled: boolean;
}

/** Full result from one solve pass. */
export interface SolverResult {
  /** Whether the structure is statically stable (non-mechanism). */
  isStable: boolean;
  /** True if K was singular/near-singular (mechanism detected). */
  isMechanism: boolean;
  /** Human-readable reason for mechanism (if any). */
  mechanismReason: string;
  /** Per-member results keyed by member id. */
  members: Record<string, MemberResult>;
  /** Nodal displacements (m) keyed by node id. */
  displacements: Record<string, Vec2>;
  /** Support reactions (N) keyed by support id. */
  reactions: Record<string, Vec2>;
  /** Maximum nodal displacement magnitude (m). */
  maxDisplacement: number;
  /** Overturning moment about the base (N·m). */
  overturningMoment: number;
  /** Resisting moment at the base (N·m). */
  resistingMoment: number;
  /** Governing safety factor (minimum across all members, or 0 if mechanism). */
  safetyFactor: number;
  /** Total material cost ($). */
  totalCost: number;
  /** Id of the first failed member (if any). */
  firstFailedMemberId: string | null;
  /** Human-readable failure reason. */
  failureReason: string;
  /** Repair suggestion. */
  repairSuggestion: string;
}

/** Result of a failure analysis or binary-search failure-point search. */
export interface FailureResult {
  /** Load magnitude at which the first failure occurred. */
  failureLoad: number;
  /** Id of the first member to fail. */
  memberId: string | null;
  /** Failure mode. */
  mode: 'tension' | 'compression' | 'buckling' | 'mechanism' | 'overturning';
  /** Human-readable description. */
  description: string;
  /** Repair suggestion. */
  suggestion: string;
}

// ─── Simulation state ────────────────────────────────────────────────────────

/** State of the Test tab animation loop. */
export interface SimulationState {
  isPlaying: boolean;
  isSlowMotion: boolean;
  /** Current animation time within the scenario (seconds). */
  time: number;
  /** Active actors in the current test scenario. */
  actors: LoadActorState[];
  /** Last solver result (updated each animation frame). */
  lastResult: SolverResult | null;
  /** Whether the test has reached failure. */
  hasFailed: boolean;
  /** Displacement magnification factor for visual display. */
  displayMagnification: number;
}

// ─── Composite tower state ───────────────────────────────────────────────────

/** The complete Candy Tower state — serialisable and suitable for undo/redo. */
export interface TowerState {
  /** Format version for migrations. */
  version: 1;
  nodes: TowerNode[];
  members: TowerMember[];
  supports: TowerSupport[];
  materials: MaterialDefinition[];
  /** Active load actors. */
  loads: LoadActorState[];
  /** Id of the currently active doll (from stateStore). */
  activeDollId: string | null;
  simulation: SimulationState;
}

// ─── Default materials ────────────────────────────────────────────────────────

export const DEFAULT_MATERIALS: MaterialDefinition[] = [
  {
    id: 'candy-cane',
    name: 'Candy Cane',
    colour: '#FF6B9D',
    modulus: 1_000_000_000,   // 1 GPa (candy-stiff)
    tensileStrength: 20_000_000,
    compressiveStrength: 15_000_000,
    costPerMetrePerLayer: 10,
    density: 1400,
  },
  {
    id: 'chocolate',
    name: 'Chocolate Bar',
    colour: '#7B4F2A',
    modulus: 800_000_000,
    tensileStrength: 12_000_000,
    compressiveStrength: 18_000_000,
    costPerMetrePerLayer: 8,
    density: 1300,
  },
  {
    id: 'marshmallow',
    name: 'Marshmallow',
    colour: '#FFF5E4',
    modulus: 100_000_000,
    tensileStrength: 3_000_000,
    compressiveStrength: 2_000_000,
    costPerMetrePerLayer: 4,
    density: 500,
  },
  {
    id: 'wafer-stick',
    name: 'Wafer Stick',
    colour: '#F5DEB3',
    modulus: 300_000_000,
    tensileStrength: 5_000_000,
    compressiveStrength: 8_000_000,
    costPerMetrePerLayer: 6,
    density: 800,
  },
  {
    id: 'licorice',
    name: 'Licorice',
    colour: '#2D1B4E',
    modulus: 200_000_000,
    tensileStrength: 15_000_000,
    compressiveStrength: 5_000_000,
    costPerMetrePerLayer: 5,
    density: 1100,
  },
  {
    id: 'gummy-bear',
    name: 'Gummy Bear',
    colour: '#FF9F1C',
    modulus: 500_000_000,
    tensileStrength: 8_000_000,
    compressiveStrength: 6_000_000,
    costPerMetrePerLayer: 12,
    density: 1200,
  },
];

// ─── Default empty state ─────────────────────────────────────────────────────

export function createDefaultTowerState(): TowerState {
  return {
    version: 1,
    nodes: [],
    members: [],
    supports: [],
    materials: DEFAULT_MATERIALS,
    loads: [],
    activeDollId: null,
    simulation: {
      isPlaying: false,
      isSlowMotion: false,
      time: 0,
      actors: [],
      lastResult: null,
      hasFailed: false,
      displayMagnification: 50,
    },
  };
}

// TowerBuildState is the full serialisable state used during construction.
// Undo/redo stacks and selectedMemberId are managed by the useTowerState hook.
export type TowerBuildState = TowerState;
