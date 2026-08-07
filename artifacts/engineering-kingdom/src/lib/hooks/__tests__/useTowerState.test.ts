import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useTowerState } from '../useTowerState';
import { createDefaultTowerState, TowerState, DEFAULT_MATERIALS } from '../../engines/towerModel';

// ─── localStorage test helpers ───────────────────────────────────────────────
const TEST_KEY = '__vitest_tower_state__';

function clearKey() {
  localStorage.removeItem(TEST_KEY);
}

/** Write a raw value to the storage key (bypassing the hook) to simulate reload. */
function seedStorage(value: unknown) {
  localStorage.setItem(TEST_KEY, JSON.stringify(value));
}

/** Re-mount the hook with the same storageKey — simulates a page reload. */
function mountWithKey(initial?: TowerState) {
  return renderHook(() => useTowerState(initial, TEST_KEY));
}

function stateWithLabel(label: string): TowerState {
  const s = createDefaultTowerState();
  // embed label as activeDollId for easy testing
  return { ...s, activeDollId: label };
}

describe('useTowerState — initial state', () => {
  it('starts with a default tower state', () => {
    const { result } = renderHook(() => useTowerState());
    expect(result.current.state.version).toBe(1);
    expect(result.current.canUndo).toBe(false);
    expect(result.current.canRedo).toBe(false);
    expect(result.current.historyLength).toBe(0);
  });

  it('accepts a custom initial state', () => {
    const init = stateWithLabel('my-doll');
    const { result } = renderHook(() => useTowerState(init));
    expect(result.current.state.activeDollId).toBe('my-doll');
  });
});

describe('useTowerState — dispatch', () => {
  it('updates present state', () => {
    const { result } = renderHook(() => useTowerState());
    act(() => { result.current.dispatch(stateWithLabel('a')); });
    expect(result.current.state.activeDollId).toBe('a');
  });

  it('pushes to undo stack after dispatch', () => {
    const { result } = renderHook(() => useTowerState());
    act(() => { result.current.dispatch(stateWithLabel('a')); });
    expect(result.current.canUndo).toBe(true);
    expect(result.current.historyLength).toBe(1);
  });

  it('clears redo stack on new dispatch', () => {
    const { result } = renderHook(() => useTowerState());
    act(() => { result.current.dispatch(stateWithLabel('a')); });
    act(() => { result.current.undo(); });
    expect(result.current.canRedo).toBe(true);
    act(() => { result.current.dispatch(stateWithLabel('b')); });
    expect(result.current.canRedo).toBe(false);
  });
});

describe('useTowerState — undo / redo', () => {
  it('undo restores previous state', () => {
    const { result } = renderHook(() => useTowerState());
    act(() => { result.current.dispatch(stateWithLabel('a')); });
    act(() => { result.current.dispatch(stateWithLabel('b')); });
    act(() => { result.current.undo(); });
    expect(result.current.state.activeDollId).toBe('a');
    expect(result.current.canRedo).toBe(true);
  });

  it('redo restores undone state', () => {
    const { result } = renderHook(() => useTowerState());
    act(() => { result.current.dispatch(stateWithLabel('a')); });
    act(() => { result.current.undo(); });
    act(() => { result.current.redo(); });
    expect(result.current.state.activeDollId).toBe('a');
    expect(result.current.canRedo).toBe(false);
  });

  it('undo is no-op at the beginning of history', () => {
    const { result } = renderHook(() => useTowerState());
    act(() => { result.current.undo(); });
    expect(result.current.state.version).toBe(1);
  });

  it('redo is no-op at the end of history', () => {
    const { result } = renderHook(() => useTowerState());
    act(() => { result.current.redo(); });
    expect(result.current.state.version).toBe(1);
  });

  it('supports multiple undo steps', () => {
    const { result } = renderHook(() => useTowerState());
    act(() => { result.current.dispatch(stateWithLabel('a')); });
    act(() => { result.current.dispatch(stateWithLabel('b')); });
    act(() => { result.current.dispatch(stateWithLabel('c')); });
    act(() => { result.current.undo(); });
    act(() => { result.current.undo(); });
    expect(result.current.state.activeDollId).toBe('a');
  });
});

describe('useTowerState — save / restore', () => {
  it('save returns a snapshot with current state', () => {
    const { result } = renderHook(() => useTowerState());
    act(() => { result.current.dispatch(stateWithLabel('saved')); });
    let snap: ReturnType<typeof result.current.save>;
    act(() => { snap = result.current.save(); });
    expect(snap!.state.activeDollId).toBe('saved');
    expect(snap!.timestamp).toBeGreaterThan(0);
  });

  it('restore brings back the snapshotted state', () => {
    const { result } = renderHook(() => useTowerState());
    act(() => { result.current.dispatch(stateWithLabel('snap')); });
    let snap: ReturnType<typeof result.current.save>;
    act(() => { snap = result.current.save(); });
    act(() => { result.current.dispatch(stateWithLabel('after')); });
    act(() => { result.current.restore(snap!); });
    expect(result.current.state.activeDollId).toBe('snap');
  });

  it('restore is undoable', () => {
    const { result } = renderHook(() => useTowerState());
    act(() => { result.current.dispatch(stateWithLabel('before')); });
    let snap: ReturnType<typeof result.current.save>;
    act(() => { snap = result.current.save(); });
    act(() => { result.current.dispatch(stateWithLabel('after')); });
    act(() => { result.current.restore(snap!); });
    act(() => { result.current.undo(); });
    expect(result.current.state.activeDollId).toBe('after');
  });

  it('snapshot is a deep clone — mutations to snapshot do not affect state', () => {
    const { result } = renderHook(() => useTowerState());
    act(() => { result.current.dispatch(stateWithLabel('original')); });
    let snap: ReturnType<typeof result.current.save>;
    act(() => { snap = result.current.save(); });
    snap!.state.activeDollId = 'mutated';
    expect(result.current.state.activeDollId).toBe('original');
  });
});

// ─── localStorage persistence tests ──────────────────────────────────────────

describe('useTowerState — localStorage persistence', () => {
  beforeEach(clearKey);
  afterEach(clearKey);

  it('starts with default state when storage is empty', () => {
    const { result } = mountWithKey();
    expect(result.current.state.nodes).toHaveLength(0);
    expect(Array.isArray(result.current.state.materials)).toBe(true);
    expect(result.current.state.materials.length).toBeGreaterThan(0);
  });

  it('persists state to localStorage on every dispatch', () => {
    const { result } = mountWithKey();
    act(() => { result.current.dispatch(stateWithLabel('persist-me')); });
    const stored = JSON.parse(localStorage.getItem(TEST_KEY)!);
    expect(stored.activeDollId).toBe('persist-me');
  });

  it('restores state from localStorage on remount (simulated reload)', () => {
    // First mount: write a known value
    const { result: first } = mountWithKey();
    act(() => { first.current.dispatch(stateWithLabel('reload-me')); });

    // Second mount with same key: should load 'reload-me' from storage
    const { result: second } = mountWithKey();
    expect(second.current.state.activeDollId).toBe('reload-me');
  });

  it('undo history starts fresh after remount even though present state is restored', () => {
    const { result: first } = mountWithKey();
    act(() => { first.current.dispatch(stateWithLabel('a')); });
    act(() => { first.current.dispatch(stateWithLabel('b')); });
    expect(first.current.canUndo).toBe(true);

    // Remount — undo stack is not persisted, only present is
    const { result: second } = mountWithKey();
    expect(second.current.state.activeDollId).toBe('b');
    expect(second.current.canUndo).toBe(false);   // history starts empty
    expect(second.current.historyLength).toBe(0);
  });

  it('survives a corrupted localStorage value by falling back to default', () => {
    localStorage.setItem(TEST_KEY, '{ not valid json ]]]');
    const { result } = mountWithKey();
    expect(result.current.state.nodes).toHaveLength(0);
    expect(Array.isArray(result.current.state.materials)).toBe(true);
  });

  it('sanitizes materials:{} (object) from an old save format without crashing', () => {
    // Simulate a state saved by an older version where materials was an object
    seedStorage({
      version: 1, nodes: [], members: [], supports: [],
      materials: {},          // ← the old broken format
      loads: [], activeDollId: 'test-doll',
      simulation: { isPlaying: false, isSlowMotion: false, time: 0, actors: [], lastResult: null, hasFailed: false, displayMagnification: 50 },
    });
    const { result } = mountWithKey();
    // Must not throw; materials must be the DEFAULT_MATERIALS fallback
    expect(Array.isArray(result.current.state.materials)).toBe(true);
    expect(result.current.state.materials.length).toBeGreaterThan(0);
    expect(result.current.state.materials).toEqual(DEFAULT_MATERIALS);
    // Other fields are preserved
    expect(result.current.state.activeDollId).toBe('test-doll');
  });

  it('sanitizes missing array fields from a partial save without crashing', () => {
    seedStorage({ version: 1, activeDollId: 'partial' }); // missing nodes/members/supports/loads
    const { result } = mountWithKey();
    expect(result.current.state.nodes).toEqual([]);
    expect(result.current.state.members).toEqual([]);
    expect(result.current.state.supports).toEqual([]);
    expect(result.current.state.loads).toEqual([]);
    expect(Array.isArray(result.current.state.materials)).toBe(true);
  });

  it('does not persist to storage when storageKey is undefined', () => {
    const { result } = renderHook(() => useTowerState());
    act(() => { result.current.dispatch(stateWithLabel('no-key')); });
    expect(localStorage.getItem(TEST_KEY)).toBeNull();
  });
});

describe('useTowerState — reset', () => {
  it('reset returns to empty default state', () => {
    const { result } = renderHook(() => useTowerState());
    act(() => { result.current.dispatch(stateWithLabel('dirty')); });
    act(() => { result.current.reset(); });
    expect(result.current.state.activeDollId).toBeNull();
    expect(result.current.state.nodes).toHaveLength(0);
  });

  it('reset is undoable', () => {
    const { result } = renderHook(() => useTowerState());
    act(() => { result.current.dispatch(stateWithLabel('before-reset')); });
    act(() => { result.current.reset(); });
    act(() => { result.current.undo(); });
    expect(result.current.state.activeDollId).toBe('before-reset');
  });
});

describe('useTowerState — localStorage persistence', () => {
  const STORAGE_KEY = 'test-tower-persist';

  beforeEach(() => {
    localStorage.clear();
  });

  it('loads initial state from localStorage when storageKey is provided', () => {
    const saved = stateWithLabel('from-storage');
    localStorage.setItem(STORAGE_KEY, JSON.stringify(saved));

    const { result } = renderHook(() => useTowerState(undefined, STORAGE_KEY));
    expect(result.current.state.activeDollId).toBe('from-storage');
  });

  it('saves state to localStorage on every dispatch', () => {
    const { result } = renderHook(() => useTowerState(undefined, STORAGE_KEY));

    act(() => { result.current.dispatch(stateWithLabel('dispatched')); });

    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null') as TowerState | null;
    expect(stored).not.toBeNull();
    expect(stored!.activeDollId).toBe('dispatched');
  });

  it('state survives a simulated page reload — new hook instance reads from storage', () => {
    // First "session": build a tower and dispatch a state
    const { result: session1 } = renderHook(() => useTowerState(undefined, STORAGE_KEY));
    act(() => { session1.current.dispatch(stateWithLabel('persisted-tower')); });

    // Simulate reload: create a fresh hook instance with the same key
    const { result: session2 } = renderHook(() => useTowerState(undefined, STORAGE_KEY));
    expect(session2.current.state.activeDollId).toBe('persisted-tower');
  });

  it('undo after reload works — reload loads storage, undo can revert further dispatches', () => {
    // Session 1: persist a state
    const { result: session1 } = renderHook(() => useTowerState(undefined, STORAGE_KEY));
    act(() => { session1.current.dispatch(stateWithLabel('base')); });

    // Session 2 (reload): loaded state is the base; dispatch another change then undo it
    const { result: session2 } = renderHook(() => useTowerState(undefined, STORAGE_KEY));
    expect(session2.current.state.activeDollId).toBe('base');

    act(() => { session2.current.dispatch(stateWithLabel('on-top')); });
    expect(session2.current.state.activeDollId).toBe('on-top');

    act(() => { session2.current.undo(); });
    expect(session2.current.state.activeDollId).toBe('base');
  });

  it('reset persists the default state to localStorage', () => {
    const { result } = renderHook(() => useTowerState(undefined, STORAGE_KEY));
    act(() => { result.current.dispatch(stateWithLabel('dirty')); });
    act(() => { result.current.reset(); });

    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null') as TowerState | null;
    expect(stored).not.toBeNull();
    // After reset, the stored state should be the default (no activeDollId)
    expect(stored!.activeDollId).toBeNull();
  });
});
