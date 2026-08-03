import { useState, useEffect, useCallback } from 'react';

export interface DollState {
  id: string;
  name: string;
  learningLens: 'picture' | 'builder' | 'engineer';
  skin: string;
  hairStyle: string;
  hairColor: string;
  hat: string;
  glasses: string;
  shirt: string;
  pants: string;
  skirt: string;
  dress: string;
  shoes: string;
  facialHair: string;
  tool: string;
  backpack: string;
  pet: string;
}

export interface PartState {
  id: string;
  type: string;
  properties: Record<string, number>;
}

export interface LoadActor {
  id: string;
  type: 'point' | 'distributed' | 'lateral' | 'moving' | 'gust' | 'impact' | 'oscillatory' | 'fluid' | 'thermal' | 'electrical';
  magnitude: number;
  position: { x: number; y: number };
  direction: number;
  active: boolean;
}

export interface FailureEvent {
  mode: string;
  partId: string | null;
  demand: number;
  capacity: number;
  utilization: number;
  explanation: string;
  suggestedRepair: string;
}

export interface EquationSubstitution {
  formula: string;
  substitution: string;
  result: string;
  unit: string;
}

export interface AnalysisResult {
  safe: boolean;
  safetyFactor: number;
  cost: number;
  materialUsed: number;
  performance: number;
  metrics: Record<string, string | number>;
  failures: FailureEvent[];
  substitutions: EquationSubstitution[];
  recommendations: string[];
}

export interface ProjectSession {
  projectId: string;
  controls: Record<string, number>;
  parts: Record<string, PartState>;
  activeLoads: LoadActor[];
  lastResult?: AnalysisResult;
  /** Project-owned serialisable editor state. */
  savedDesign?: unknown;
}

export interface ProjectProgress {
  projectId: string;
  bestScore: number;
  testsRun: number;
  safePassed: boolean;
  optimizationRun: boolean;
}

export interface UserPreferences {
  soundEnabled: boolean;
  narrationEnabled: boolean;
  reducedMotion: boolean;
  theme: 'light' | 'dark';
}

export interface AppState {
  schemaVersion: number;
  activeDollIndex: number;
  dolls: DollState[];
  projectSessions: Record<string, ProjectSession>;
  progress: Record<string, ProjectProgress>;
  learnedEquations: Record<string, boolean>;
  preferences: UserPreferences;
}

const STORAGE_KEY = 'engineering-kingdom-state';
const CURRENT_SCHEMA_VERSION = 2;

function getDefaultDolls(): DollState[] {
  return [
    {
      id: 'doll-0',
      name: 'Alex',
      learningLens: 'builder',
      skin: '#F4A460',
      hairStyle: 'short-curly',
      hairColor: '#8B4513',
      hat: 'hardhat-orange',
      glasses: 'safety-goggles',
      shirt: 'polo-blue',
      pants: 'cargo-khaki',
      skirt: '',
      dress: '',
      shoes: 'boots-brown',
      facialHair: '',
      tool: 'wrench',
      backpack: 'blueprint-tube',
      pet: 'robot-dog',
    },
    {
      id: 'doll-1',
      name: 'Sam',
      learningLens: 'picture',
      skin: '#D2B48C',
      hairStyle: 'ponytail',
      hairColor: '#2C1810',
      hat: 'baseball-cap',
      glasses: '',
      shirt: 'tshirt-red',
      pants: 'jeans-blue',
      skirt: '',
      dress: '',
      shoes: 'sneakers-white',
      facialHair: '',
      tool: 'hammer',
      backpack: 'toolbelt',
      pet: 'parrot',
    },
    {
      id: 'doll-2',
      name: 'Jordan',
      learningLens: 'engineer',
      skin: '#E8BEAC',
      hairStyle: 'long-straight',
      hairColor: '#FFD700',
      hat: 'beret-purple',
      glasses: 'round-glasses',
      shirt: 'labcoat-white',
      pants: 'slacks-gray',
      skirt: '',
      dress: '',
      shoes: 'oxfords-black',
      facialHair: '',
      tool: 'calculator',
      backpack: 'messenger-bag',
      pet: 'owl',
    },
  ];
}

function getDefaultState(): AppState {
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    activeDollIndex: 0,
    dolls: getDefaultDolls(),
    projectSessions: {},
    progress: {},
    learnedEquations: {},
    preferences: {
      soundEnabled: true,
      narrationEnabled: true,
      reducedMotion: false,
      theme: 'light',
    },
  };
}

function migrateState(stored: any): AppState {
  if (!stored || stored.schemaVersion === CURRENT_SCHEMA_VERSION) {
    return stored || getDefaultState();
  }

  // Migration from v1 to v2
  if (stored.schemaVersion < 2) {
    const migrated: AppState = getDefaultState();
    
    // Migrate old doll data if it exists
    if (stored.doll_0) migrated.dolls[0] = { ...migrated.dolls[0], ...stored.doll_0 };
    if (stored.doll_1) migrated.dolls[1] = { ...migrated.dolls[1], ...stored.doll_1 };
    if (stored.doll_2) migrated.dolls[2] = { ...migrated.dolls[2], ...stored.doll_2 };
    
    // Migrate learned equations
    if (stored.learnedEquations) {
      migrated.learnedEquations = stored.learnedEquations;
    }
    
    return migrated;
  }

  return stored;
}

class StateStore {
  private state: AppState;
  private listeners: Set<(state: AppState) => void> = new Set();

  constructor() {
    const stored = localStorage.getItem(STORAGE_KEY);
    this.state = stored ? migrateState(JSON.parse(stored)) : getDefaultState();
    this.persist();
  }

  getState(): AppState {
    return this.state;
  }

  setState(partial: Partial<AppState>): void {
    this.state = { ...this.state, ...partial };
    this.persist();
    this.notify();
  }

  updateDoll(index: number, updates: Partial<DollState>): void {
    const dolls = [...this.state.dolls];
    dolls[index] = { ...dolls[index], ...updates };
    this.setState({ dolls });
  }

  updateProjectSession(projectId: string, updates: Partial<ProjectSession>): void {
    const projectSessions = { ...this.state.projectSessions };
    projectSessions[projectId] = {
      ...(projectSessions[projectId] || { projectId, controls: {}, parts: {}, activeLoads: [] }),
      ...updates,
    };
    this.setState({ projectSessions });
  }

  updateProgress(projectId: string, updates: Partial<ProjectProgress>): void {
    const progress = { ...this.state.progress };
    progress[projectId] = {
      ...(progress[projectId] || { projectId, bestScore: 0, testsRun: 0, safePassed: false, optimizationRun: false }),
      ...updates,
    };
    this.setState({ progress });
  }

  resetProject(projectId: string): void {
    const projectSessions = { ...this.state.projectSessions };
    delete projectSessions[projectId];
    this.setState({ projectSessions });
  }

  resetAll(): void {
    this.state = getDefaultState();
    this.persist();
    this.notify();
  }

  exportProgress(): string {
    return JSON.stringify(this.state, null, 2);
  }

  importProgress(json: string): void {
    try {
      const imported = JSON.parse(json);
      this.state = migrateState(imported);
      this.persist();
      this.notify();
    } catch (err) {
      console.error('Failed to import progress:', err);
    }
  }

  subscribe(listener: (state: AppState) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private persist(): void {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
  }

  private notify(): void {
    this.listeners.forEach(listener => listener(this.state));
  }
}

const stateStore = new StateStore();

export function getState(): AppState {
  return stateStore.getState();
}

export function setState(partial: Partial<AppState>): void {
  stateStore.setState(partial);
}

export function updateDoll(index: number, updates: Partial<DollState>): void {
  stateStore.updateDoll(index, updates);
}

export function updateProjectSession(projectId: string, updates: Partial<ProjectSession>): void {
  stateStore.updateProjectSession(projectId, updates);
}

export function updateProgress(projectId: string, updates: Partial<ProjectProgress>): void {
  stateStore.updateProgress(projectId, updates);
}

export function resetProject(projectId: string): void {
  stateStore.resetProject(projectId);
}

export function resetAll(): void {
  stateStore.resetAll();
}

export function saveProjectDesign(projectId: string, design: unknown): void {
  stateStore.updateProjectSession(projectId, { savedDesign: structuredClone(design) });
}

export function loadProjectDesign<T>(projectId: string): T | undefined {
  const design = stateStore.getState().projectSessions[projectId]?.savedDesign;
  return design === undefined ? undefined : structuredClone(design) as T;
}

export function exportProgress(): string {
  return stateStore.exportProgress();
}

export function importProgress(json: string): void {
  stateStore.importProgress(json);
}

export function updatePreferences(updates: Partial<UserPreferences>): void {
  stateStore.setState({
    preferences: { ...stateStore.getState().preferences, ...updates },
  });
}

export function useAppState(): [AppState, (partial: Partial<AppState>) => void] {
  const [state, setLocalState] = useState<AppState>(stateStore.getState());

  useEffect(() => {
    const unsubscribe = stateStore.subscribe(setLocalState);
    return unsubscribe;
  }, []);

  const updateState = useCallback((partial: Partial<AppState>) => {
    stateStore.setState(partial);
  }, []);

  return [state, updateState];
}

export default stateStore;
