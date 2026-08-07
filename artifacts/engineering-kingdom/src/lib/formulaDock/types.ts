/**
 * formulaDock/types.ts — Shared TypeScript interfaces for the Live Formula Workspace.
 * Pure types only — no React imports, no side-effects.
 */
import type { TowerState, SolverResult, TowerMember } from '../engines/towerModel';
import type { UseTowerStateReturn } from '../hooks/useTowerState';

// ─── Formula identifiers ──────────────────────────────────────────────────────

export type FormulaId =
  | 'pythag'        // c² = x² + y²
  | 'force'         // Fx = Fd · x/c, Fy = Fd · y/c
  | 'equilibrium'   // ΣFx = 0, ΣFy = 0
  | 'stress'        // σ = F / A
  | 'buckling'      // Pcr = π²EI / L²
  | 'overturning'   // Mo = Σ(Fi × hi), Stability = Mr / Mo
  | 'cost'          // Cost = Σ(length × layers × price)
  | 'safetyFactor'; // SF = min(capacity/demand)

export const FORMULA_ORDER: FormulaId[] = [
  'pythag', 'force', 'equilibrium', 'stress',
  'buckling', 'overturning', 'cost', 'safetyFactor',
];

// ─── Variable roles ───────────────────────────────────────────────────────────

export type FormulaVariableRole =
  | 'DESIGN_INPUT'    // Geometry, member shape/size — the child controls this
  | 'LOAD_INPUT'      // External forces (wind, animal loads)
  | 'MATERIAL_INPUT'  // Material selection / candy type
  | 'SOLVER_RESULT'   // Computed by the FEM solver
  | 'DERIVED_RESULT'; // Formula result derived from other values

// ─── Variable color map ───────────────────────────────────────────────────────

/** Canonical color for each variable category per the spec. */
export const VAR_COLORS = {
  horizontal:  '#3b82f6',  // blue     — x / horizontal distance
  vertical:    '#16a34a',  // green    — y / vertical distance
  diagonal:    '#9333ea',  // purple   — c / L / diagonal length
  extForce:    '#dc2626',  // red      — external force
  memberForce: '#7c3aed',  // violet   — member axial force
  area:        '#ea580c',  // orange   — area / candy layers
  stress:      '#991b1b',  // dark red — stress
  reaction:    '#0d9488',  // teal     — support reactions
  cost:        '#b45309',  // gold     — cost
  neutral:     '#6b7280',  // gray     — no special color
} as const;

// ─── Variable definition ──────────────────────────────────────────────────────

export interface FormulaVariableDefinition {
  id: string;
  symbol: string;
  label: string;
  role: FormulaVariableRole;
  units: string;
  min?: number;
  max?: number;
  step?: number;
  /** Whether the user can edit this variable (has a slider or control). */
  editable: boolean;
  color: string;
}

// ─── Computed formula snapshot ────────────────────────────────────────────────

export interface FormulaComputedValues {
  /** Current numerical values keyed by variable id */
  variables: Record<string, number>;
  /** Step-by-step substitution lines, e.g. ["c = √(x² + y²)", "c = √(9 + 16)", "c = 5 m"] */
  substitution: string[];
  /** Final concise answer line */
  answer: string;
  /** Plain-language explanation for the child */
  explanation: string;
  /** Whether the structure is in a good, warning, or failed state for this formula */
  status: 'ok' | 'warning' | 'failed' | 'empty';
  /** Member id to highlight in TrussCanvas when this formula is shown */
  relatedMemberId?: string | null;
  /** Extra context fields (labels, derived text) */
  extra?: Record<string, string | number | boolean>;
}

// ─── Dock UI state ────────────────────────────────────────────────────────────

export type DockViewMode = 'one' | 'pinned' | 'all';

export interface FormulaDockState {
  visible: boolean;
  minimized: boolean;
  viewMode: DockViewMode;
  activeFormulaId: FormulaId;
  pinnedIds: FormulaId[];
  /** Absolute screen position of the floating dock (px from top-left). */
  x: number;
  y: number;
}

export const DOCK_DEFAULT_STATE: FormulaDockState = {
  visible: true,
  minimized: false,
  viewMode: 'one',
  activeFormulaId: 'pythag',
  pinnedIds: [],
  // Positioned on the right-hand side of the viewport by default so it
  // doesn't overlap the main canvas or Test-tab controls.
  // Draggable to anywhere; reset button restores this value.
  x: 880,
  y: 100,
};

// ─── Inputs for formula engine ────────────────────────────────────────────────

export interface FormulaInputs {
  towerState: TowerState;
  solverResult: SolverResult | null;
  /** Shared wind force in Newtons (lifted to CandyTower). */
  windForce: number;
  /** Currently selected member in TrussCanvas (null = auto-pick best diagonal). */
  selectedMemberId?: string | null;
}

// ─── Props for FormulaDock component ─────────────────────────────────────────

export interface FormulaDockProps {
  towerState: TowerState;
  solverResult: SolverResult | null;
  windForce: number;
  setWindForce: (v: number) => void;
  selectedMemberId?: string | null;
  towerHook: UseTowerStateReturn;
  onHighlight?: (memberId: string | null) => void;
  highlightedId?: string | null;
}

// ─── Formula metadata (name, color, formula string) — no computation ─────────

export interface FormulaMetadata {
  id: FormulaId;
  name: string;
  emoji: string;
  color: string;
  symbolicExpression: string;
  description: string;
  variables: FormulaVariableDefinition[];
}
