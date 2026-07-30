/**
 * useTowerState — Undo/redo/save/restore/reset hook for the Candy Tower.
 *
 * Wraps TowerState in a history stack so every mutation is undoable.
 * All state transitions are pure: the hook never mutates snapshots in-place.
 *
 * Pass `storageKey` to enable automatic localStorage persistence.
 */
import { useState, useCallback } from 'react';
import { TowerState, createDefaultTowerState } from '../engines/towerModel';

const MAX_HISTORY = 100;

export interface TowerStateSnapshot {
  state: TowerState;
  timestamp: number;
  label: string;
}

export interface UseTowerStateReturn {
  /** Current live state. */
  state: TowerState;
  /** Replace the current state with a new one (pushes undo entry). */
  dispatch: (newState: TowerState, label?: string) => void;
  /** Undo the last mutation. No-op if at the beginning of history. */
  undo: () => void;
  /** Redo the next mutation. No-op if at the end of history. */
  redo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  /** Return a serialisable snapshot of the current state. */
  save: () => TowerStateSnapshot;
  /** Replace the current state with a saved snapshot (pushes undo entry). */
  restore: (snapshot: TowerStateSnapshot) => void;
  /** Reset to a clean default state (pushes undo entry). */
  reset: () => void;
  /** Number of entries in the undo stack. */
  historyLength: number;
}

function loadFromStorage(key: string, fallback: TowerState): TowerState {
  try {
    const raw = localStorage.getItem(key);
    if (raw) return JSON.parse(raw) as TowerState;
  } catch {
    // ignore
  }
  return fallback;
}

export function useTowerState(initial?: TowerState, storageKey?: string): UseTowerStateReturn {
  const initialState = storageKey
    ? loadFromStorage(storageKey, initial ?? createDefaultTowerState())
    : (initial ?? createDefaultTowerState());

  // past[0] is oldest, past[past.length-1] is the entry just before present
  const [past, setPast] = useState<TowerState[]>([]);
  const [present, setPresent] = useState<TowerState>(initialState);
  const [future, setFuture] = useState<TowerState[]>([]);

  const dispatch = useCallback((newState: TowerState, _label?: string) => {
    if (storageKey) {
      try { localStorage.setItem(storageKey, JSON.stringify(newState)); } catch { /* quota */ }
    }
    setPast(prev => {
      const next = [...prev, present];
      return next.length > MAX_HISTORY ? next.slice(next.length - MAX_HISTORY) : next;
    });
    setPresent(newState);
    setFuture([]);
  }, [present, storageKey]);

  const undo = useCallback(() => {
    setPast(prev => {
      if (prev.length === 0) return prev;
      const previous = prev[prev.length - 1];
      const newPast = prev.slice(0, prev.length - 1);
      setFuture(f => [present, ...f]);
      setPresent(previous);
      return newPast;
    });
  }, [present]);

  const redo = useCallback(() => {
    setFuture(prev => {
      if (prev.length === 0) return prev;
      const next = prev[0];
      const newFuture = prev.slice(1);
      setPast(p => [...p, present]);
      setPresent(next);
      return newFuture;
    });
  }, [present]);

  const save = useCallback((): TowerStateSnapshot => ({
    state: structuredClone(present),
    timestamp: Date.now(),
    label: `snapshot-${Date.now()}`,
  }), [present]);

  const restore = useCallback((snapshot: TowerStateSnapshot) => {
    dispatch(structuredClone(snapshot.state), `restore-${snapshot.label}`);
  }, [dispatch]);

  const reset = useCallback(() => {
    dispatch(createDefaultTowerState(), 'reset');
  }, [dispatch]);

  return {
    state: present,
    dispatch,
    undo,
    redo,
    canUndo: past.length > 0,
    canRedo: future.length > 0,
    save,
    restore,
    reset,
    historyLength: past.length,
  };
}
