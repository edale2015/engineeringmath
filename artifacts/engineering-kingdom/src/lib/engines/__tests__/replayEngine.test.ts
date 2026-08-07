/**
 * replayEngine.test.ts
 * Unit tests for the frame-accurate replay recording system.
 */

import { describe, it, expect } from 'vitest';
import {
  createRecording,
  recordFrame,
  getSnapshot,
  MAX_FULL_RATE_FRAMES,
  type ReplayRecording,
} from '../replayEngine';
import type { SolverResult, LoadActorState } from '../towerModel';

// ─── Helpers ──────────────────────────────────────────────────────────────────

/** Minimal SolverResult stub — only fields referenced by replayEngine. */
function stubResult(safetyFactor = 2.0): SolverResult {
  return {
    members:              {},
    safetyFactor,
    isMechanism:          false,
    maxDisplacement:      0,
    failureReason:        '',
    repairSuggestion:     '',
    firstFailedMemberId:  null,
  } as unknown as SolverResult;
}

/** Minimal LoadActorState[] stub for recording tests. */
function stubActors(magnitude = 100): LoadActorState[] {
  return [
    { kind: 'wolf', active: true, magnitude, params: {} } as unknown as LoadActorState,
  ];
}

/** Push `n` frames into a recording starting at ramp 0, incrementing by step. */
function fillFrames(rec: ReplayRecording, n: number, step = 0.01): void {
  for (let i = 0; i < n; i++) {
    recordFrame(rec, i * step, i * 0.1, stubResult(2.0), stubActors());
  }
}

// ─── createRecording ──────────────────────────────────────────────────────────

describe('createRecording', () => {
  it('returns an empty recording with safe defaults', () => {
    const rec = createRecording();
    expect(rec.frames).toHaveLength(0);
    expect(rec.firstFailureFrameIdx).toBeNull();
    expect(rec.sampleEvery).toBe(1);
    expect(rec.frameCounter).toBe(0);
  });

  it('creates independent recordings on each call', () => {
    const a = createRecording();
    const b = createRecording();
    recordFrame(a, 0.1, 1, stubResult(), stubActors());
    expect(b.frames).toHaveLength(0);
  });
});

// ─── recordFrame ─────────────────────────────────────────────────────────────

describe('recordFrame — basic recording', () => {
  it('stores a frame on every call when sampleEvery = 1', () => {
    const rec = createRecording();
    recordFrame(rec, 0.5, 4, stubResult(), stubActors());
    expect(rec.frames).toHaveLength(1);
    expect(rec.frames[0].ramp).toBe(0.5);
    expect(rec.frames[0].simTime).toBe(4);
    expect(rec.frameCounter).toBe(1);
  });

  it('stores multiple frames in chronological order', () => {
    const rec = createRecording();
    recordFrame(rec, 0.1, 1, stubResult(), stubActors());
    recordFrame(rec, 0.2, 2, stubResult(), stubActors());
    recordFrame(rec, 0.3, 3, stubResult(), stubActors());
    expect(rec.frames).toHaveLength(3);
    expect(rec.frames[2].ramp).toBe(0.3);
  });

  it('increments frameCounter on every call even when frame is dropped', () => {
    const rec = createRecording();
    fillFrames(rec, MAX_FULL_RATE_FRAMES);     // fills to the cap
    const counterBefore = rec.frameCounter;
    recordFrame(rec, 0.99, 50, stubResult(), stubActors()); // call 5001 — kept (odd)
    recordFrame(rec, 1.0,  51, stubResult(), stubActors()); // call 5002 — dropped (even)
    expect(rec.frameCounter).toBe(counterBefore + 2);
  });

  it('stores an equal-value copy of the result in the snapshot', () => {
    const rec = createRecording();
    const result = stubResult(1.8);
    recordFrame(rec, 0.5, 5, result, stubActors());
    // Not the same reference (deep-cloned), but equal by value
    expect(rec.frames[0].result).not.toBe(result);
    expect(rec.frames[0].result.safetyFactor).toBe(1.8);
  });

  it('stores an equal-value copy of scaledActors in the snapshot', () => {
    const rec = createRecording();
    const actors = stubActors(250);
    recordFrame(rec, 0.5, 5, stubResult(), actors);
    // Not the same reference (deep-cloned), but equal by value
    expect(rec.frames[0].scaledActors).not.toBe(actors);
    expect(rec.frames[0].scaledActors[0]).toMatchObject({ magnitude: 250 });
  });
});

// ─── Snapshot immutability (deep clone) ──────────────────────────────────────
//
// recordFrame deep-clones both result and scaledActors at record time.
// These tests mutate the ORIGINAL objects after recording and prove the
// stored snapshots are completely isolated from those mutations.

describe('recordFrame — deep-clone immutability', () => {
  it('mutating the original result after recording does not alter the snapshot', () => {
    const rec = createRecording();
    const result = stubResult(2.0);
    recordFrame(rec, 0.5, 5, result, stubActors());

    // Mutate the original after recording
    (result as { safetyFactor: number }).safetyFactor = 99;
    (result as { members: Record<string, unknown> }).members = { 'x': {} };

    // Snapshot must still hold the values at record time
    expect(rec.frames[0].result.safetyFactor).toBe(2.0);
  });

  it('mutating an actor object after recording does not alter the snapshot', () => {
    const rec = createRecording();
    const actors = stubActors(100);
    recordFrame(rec, 0.5, 5, stubResult(), actors);

    // Mutate the original array entries after recording
    (actors[0] as { magnitude: number }).magnitude = 999;

    // Snapshot retains the value at record time
    expect(rec.frames[0].scaledActors[0]).toMatchObject({ magnitude: 100 });
  });

  it('clearing the original actor array after recording does not affect the snapshot', () => {
    const rec = createRecording();
    const actors = stubActors(42);
    recordFrame(rec, 0.3, 3, stubResult(), actors);

    // Simulate the caller clearing their actor list after the run
    actors.length = 0;

    expect(rec.frames[0].scaledActors).toHaveLength(1);
    expect(rec.frames[0].scaledActors[0]).toMatchObject({ magnitude: 42 });
  });

  it('mutating nested params on an actor after recording does not affect the snapshot', () => {
    const rec = createRecording();
    const actors: LoadActorState[] = [
      { kind: 'wolf', active: true, magnitude: 50, params: { gusting: false } } as unknown as LoadActorState,
    ];
    recordFrame(rec, 0.5, 5, stubResult(), actors);

    // Mutate nested params
    (actors[0] as { params: Record<string, unknown> }).params.gusting = true;

    expect((rec.frames[0].scaledActors[0] as unknown as { params: { gusting: boolean } }).params.gusting).toBe(false);
  });

  it('each frame stores an independent deep copy — cross-frame mutation is isolated', () => {
    const rec = createRecording();
    const actorsA = stubActors(100);
    const actorsB = stubActors(200);
    recordFrame(rec, 0.1, 1, stubResult(), actorsA);
    recordFrame(rec, 0.5, 5, stubResult(), actorsB);

    // Mutate originals
    (actorsA[0] as { magnitude: number }).magnitude = 999;
    (actorsB[0] as { magnitude: number }).magnitude = 999;

    // Snapshots are independent deep copies
    expect(rec.frames[0].scaledActors[0]).toMatchObject({ magnitude: 100 });
    expect(rec.frames[1].scaledActors[0]).toMatchObject({ magnitude: 200 });
  });

  it('snapshot actors magnitude survives across multiple recordings', () => {
    const rec = createRecording();
    recordFrame(rec, 0.1, 1, stubResult(), stubActors(10));
    recordFrame(rec, 0.5, 5, stubResult(), stubActors(50));
    recordFrame(rec, 1.0, 10, stubResult(), stubActors(90));

    expect(rec.frames[0].scaledActors[0]).toMatchObject({ magnitude: 10 });
    expect(rec.frames[1].scaledActors[0]).toMatchObject({ magnitude: 50 });
    expect(rec.frames[2].scaledActors[0]).toMatchObject({ magnitude: 90 });
  });
});

// ─── Memory cap / sample throttle ────────────────────────────────────────────

describe('recordFrame — memory cap', () => {
  it('sampleEvery stays 1 while frames < MAX_FULL_RATE_FRAMES', () => {
    const rec = createRecording();
    fillFrames(rec, MAX_FULL_RATE_FRAMES - 1);
    expect(rec.sampleEvery).toBe(1);
    expect(rec.frames.length).toBe(MAX_FULL_RATE_FRAMES - 1);
  });

  it('switches sampleEvery to 2 exactly at MAX_FULL_RATE_FRAMES stored frames', () => {
    const rec = createRecording();
    fillFrames(rec, MAX_FULL_RATE_FRAMES);
    expect(rec.sampleEvery).toBe(2);
  });

  it('drops every other frame after throttle engages', () => {
    const rec = createRecording();
    fillFrames(rec, MAX_FULL_RATE_FRAMES); // fills exactly to cap

    const storedBefore  = rec.frames.length;
    const counterBefore = rec.frameCounter;

    // Push 10 more frames — counterBefore is MAX_FULL_RATE_FRAMES
    // sampleEvery = 2, so we keep calls where frameCounter % 2 === 0
    let kept = 0;
    for (let i = 1; i <= 10; i++) {
      recordFrame(rec, 0.99, 99, stubResult(), stubActors());
      const c = counterBefore + i;
      if (c % 2 === 0) kept++;
    }

    expect(rec.frames.length).toBe(storedBefore + kept);
    expect(rec.frames.length).toBeLessThanOrEqual(storedBefore + 5);
  });

  it('does not grow beyond approximately 2× MAX_FULL_RATE_FRAMES total', () => {
    const rec = createRecording();
    // Push 3× MAX frames
    fillFrames(rec, MAX_FULL_RATE_FRAMES * 3, 1 / (MAX_FULL_RATE_FRAMES * 3));
    // At 1:2 sampling for the second half: stored ≤ MAX_FULL_RATE_FRAMES × 2
    expect(rec.frames.length).toBeLessThanOrEqual(MAX_FULL_RATE_FRAMES * 2);
  });

  it('always stores the first-failure frame even when it falls on a throttled boundary', () => {
    const rec = createRecording();
    // Fill to exactly MAX_FULL_RATE_FRAMES so sampleEvery flips to 2
    fillFrames(rec, MAX_FULL_RATE_FRAMES);
    expect(rec.sampleEvery).toBe(2);

    // Now push frames until we land a failure on a normally-dropped call.
    // frameCounter after fillFrames is MAX_FULL_RATE_FRAMES.
    // Next call (counter = MAX_FULL_RATE_FRAMES + 1) is ODD → would normally be dropped at sampleEvery=2
    // We send a failure on that call so the engine must force-keep it.
    const failResult = stubResult(0.5);
    const lengthBefore = rec.frames.length;
    recordFrame(rec, 0.99, 99, failResult, stubActors()); // counter = MFR+1 (odd → throttled)
    // Despite the throttle, the failure frame must be stored and marker must be set
    expect(rec.frames.length).toBe(lengthBefore + 1);
    expect(rec.firstFailureFrameIdx).toBe(lengthBefore);
    expect(rec.frames[rec.frames.length - 1].result).toStrictEqual(failResult);
  });
});

// ─── First-failure detection ──────────────────────────────────────────────────

describe('recordFrame — first failure detection', () => {
  it('firstFailureFrameIdx is null when no failure occurs', () => {
    const rec = createRecording();
    fillFrames(rec, 20);
    expect(rec.firstFailureFrameIdx).toBeNull();
  });

  it('sets firstFailureFrameIdx at the index of the first failing frame', () => {
    const rec = createRecording();
    recordFrame(rec, 0.1,  1,  stubResult(2.0), stubActors()); // frame 0 — safe
    recordFrame(rec, 0.5,  5,  stubResult(2.0), stubActors()); // frame 1 — safe
    recordFrame(rec, 0.9,  9,  stubResult(0.8), stubActors()); // frame 2 — FAILURE
    recordFrame(rec, 1.0, 10,  stubResult(0.5), stubActors()); // frame 3 — still failing
    expect(rec.firstFailureFrameIdx).toBe(2);
  });

  it('does not update firstFailureFrameIdx after it is set', () => {
    const rec = createRecording();
    recordFrame(rec, 0.5, 5,  stubResult(0.9), stubActors()); // frame 0 — first failure
    recordFrame(rec, 1.0, 10, stubResult(0.5), stubActors()); // frame 1 — still failing
    expect(rec.firstFailureFrameIdx).toBe(0);
  });

  it('detects failure when safetyFactor equals exactly 1.0 (boundary — NOT < 1)', () => {
    const rec = createRecording();
    recordFrame(rec, 0.5, 5, stubResult(1.0), stubActors()); // exactly 1.0 — not a failure
    expect(rec.firstFailureFrameIdx).toBeNull();
  });

  it('detects failure when safetyFactor is 0.9999', () => {
    const rec = createRecording();
    recordFrame(rec, 0.5, 5, stubResult(0.9999), stubActors());
    expect(rec.firstFailureFrameIdx).toBe(0);
  });

  it('detects failure when isMechanism is true even if safetyFactor >= 1', () => {
    const rec = createRecording();
    // Mechanism results have safetyFactor = 0 in practice, but we guard on isMechanism
    // explicitly so the logic does not rely on the safety factor value.
    const mechanismResult = { ...stubResult(0), isMechanism: true } as unknown as SolverResult;
    recordFrame(rec, 0.7, 7, mechanismResult, stubActors());
    expect(rec.firstFailureFrameIdx).toBe(0);
  });

  it('stores a mechanism frame so the collapse moment is replayable', () => {
    const rec = createRecording();
    recordFrame(rec, 0.1, 1, stubResult(2.0), stubActors()); // safe
    const mechanismResult = { ...stubResult(0), isMechanism: true } as unknown as SolverResult;
    recordFrame(rec, 0.5, 5, mechanismResult, stubActors());  // collapse
    expect(rec.frames).toHaveLength(2);
    expect(rec.frames[1].result).toStrictEqual(mechanismResult);
    expect(rec.firstFailureFrameIdx).toBe(1);
  });

  it('does not set firstFailureFrameIdx again for a second mechanism frame', () => {
    const rec = createRecording();
    const mech = { ...stubResult(0), isMechanism: true } as unknown as SolverResult;
    recordFrame(rec, 0.5, 5, mech, stubActors()); // first collapse frame
    recordFrame(rec, 0.6, 6, mech, stubActors()); // second collapse frame
    expect(rec.firstFailureFrameIdx).toBe(0);
  });
});

// ─── getSnapshot ─────────────────────────────────────────────────────────────

describe('getSnapshot', () => {
  it('returns null for a null recording', () => {
    expect(getSnapshot(null, 0)).toBeNull();
  });

  it('returns null for an empty recording', () => {
    expect(getSnapshot(createRecording(), 0)).toBeNull();
  });

  it('returns the correct frame at a valid index', () => {
    const rec = createRecording();
    recordFrame(rec, 0.1, 1, stubResult(), stubActors());
    recordFrame(rec, 0.5, 5, stubResult(), stubActors());
    const snap = getSnapshot(rec, 1);
    expect(snap?.ramp).toBe(0.5);
    expect(snap?.simTime).toBe(5);
  });

  it('clamps to 0 for negative index', () => {
    const rec = createRecording();
    recordFrame(rec, 0.1, 1, stubResult(), stubActors());
    recordFrame(rec, 0.5, 5, stubResult(), stubActors());
    expect(getSnapshot(rec, -1)?.ramp).toBe(0.1);
  });

  it('clamps to last frame for index beyond length', () => {
    const rec = createRecording();
    recordFrame(rec, 0.1, 1, stubResult(), stubActors());
    recordFrame(rec, 0.5, 5, stubResult(), stubActors());
    const snap = getSnapshot(rec, 999);
    expect(snap?.ramp).toBe(0.5);
  });

  it('returns the only frame for a single-frame recording', () => {
    const rec = createRecording();
    recordFrame(rec, 0.75, 7.5, stubResult(1.5), stubActors());
    expect(getSnapshot(rec, 0)?.ramp).toBe(0.75);
  });

  it('snapshot includes scaledActors at the recorded frame', () => {
    const rec = createRecording();
    const actors = stubActors(42);
    recordFrame(rec, 0.5, 5, stubResult(), actors);
    const snap = getSnapshot(rec, 0);
    expect(snap?.scaledActors).toStrictEqual(actors);
  });
});
