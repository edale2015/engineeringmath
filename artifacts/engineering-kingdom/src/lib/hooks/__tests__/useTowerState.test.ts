import { describe, it, expect } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useTowerState } from '../useTowerState';
import { createDefaultTowerState, TowerState } from '../../engines/towerModel';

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
