/**
 * replayEngine.ts — Frame-accurate replay system for Candy Tower TestTab.
 *
 * Records one SolverResult per rendered frame into a bounded-growth array,
 * then lets the UI scrub, step, and inspect any recorded frame.
 *
 * Memory cap — two-tier hard limit:
 *   Tier 1 (frames 1 – MAX_FULL_RATE_FRAMES):
 *     Every frame is stored (sampleEvery = 1).
 *   Tier 2 (frames MAX_FULL_RATE_FRAMES+1 – MAX_TOTAL_FRAMES×2):
 *     Every other frame is stored (sampleEvery = 2).
 *   Hard cap: once MAX_TOTAL_FRAMES entries are stored no further frames
 *     are accepted, guaranteeing a fixed upper bound on memory use.
 *
 * Pure TypeScript — no React imports, no DOM dependencies.
 */

import type { SolverResult, LoadActorState } from './towerModel';

// ─── Constants ────────────────────────────────────────────────────────────────

/** Maximum frames stored at 1:1 before the sample rate drops to 1:2. */
export const MAX_FULL_RATE_FRAMES = 5_000;

/**
 * Absolute hard cap on total stored frames (including throttled ones).
 * Once reached, recordFrame becomes a no-op — guaranteeing bounded memory.
 */
export const MAX_TOTAL_FRAMES = MAX_FULL_RATE_FRAMES * 2; // 10 000 frames ≈ ~16 min at 1×

// ─── Types ────────────────────────────────────────────────────────────────────

/** A single solver state captured at one rendered frame. */
export interface FrameSnapshot {
  /** Monotonic frame counter (matches recordFrame call count, not frames[].length). */
  frameIndex:   number;
  /** 0–1 load ramp at this frame. */
  ramp:         number;
  /** Simulation time in seconds at this frame. */
  simTime:      number;
  /** Full solver result at this frame — all member forces, stresses, utilizations. */
  result:       SolverResult;
  /**
   * Scaled actor array at this frame — built by buildScaledActors with the frame's
   * ramp/simTime values.  Stored so replay never recomputes actors from the mutable
   * live `actors` state: post-run edits cannot corrupt the recorded visuals.
   */
  scaledActors: LoadActorState[];
}

/**
 * A complete replay recording captured during one test run.
 * `frames` is bounded to approximately MAX_FULL_RATE_FRAMES entries.
 */
export interface ReplayRecording {
  /** Captured frames in chronological order. */
  frames:               FrameSnapshot[];
  /**
   * Index into `frames[]` where the first member failure occurred
   * (safetyFactor < 1 for the first time).  Null if no failure was recorded.
   */
  firstFailureFrameIdx: number | null;
  /**
   * Sample rate: 1 = keep every frame, 2 = keep every other frame.
   * Automatically switches from 1 → 2 once frames.length reaches MAX_FULL_RATE_FRAMES.
   */
  sampleEvery:          number;
  /** Raw call count — monotonically increasing; may exceed frames.length when sampleEvery > 1. */
  frameCounter:         number;
}

// ─── Factory ──────────────────────────────────────────────────────────────────

/** Create a fresh, empty recording. */
export function createRecording(): ReplayRecording {
  return {
    frames:               [],
    firstFailureFrameIdx: null,
    sampleEvery:          1,
    frameCounter:         0,
  };
}

// ─── Record ───────────────────────────────────────────────────────────────────

/**
 * Push one frame into the recording.
 *
 * Automatically throttles to every-other-frame once MAX_FULL_RATE_FRAMES
 * stored frames are reached.  Mutates `rec` in place (recording is held in
 * a ref, never in React state, to avoid triggering re-renders on every tick).
 */
export function recordFrame(
  rec:          ReplayRecording,
  ramp:         number,
  simTime:      number,
  result:       SolverResult,
  scaledActors: LoadActorState[],
): void {
  rec.frameCounter += 1;

  // Hard cap — once the array is full, stop accepting frames entirely.
  if (rec.frames.length >= MAX_TOTAL_FRAMES) return;

  // Detect first failure *before* the throttle check so we can force-keep the frame.
  // Both safetyFactor < 1 AND isMechanism count as failure so collapse outcomes are
  // always replayable and the timeline marker always appears.
  const isFirstFailure =
    rec.firstFailureFrameIdx === null &&
    (result.safetyFactor < 1 || (result as { isMechanism?: boolean }).isMechanism);

  // Drop throttled frames — but always keep the first-failure frame regardless of
  // the sample boundary so the collapse moment is never lost to tier-2 sampling.
  if (!isFirstFailure && rec.frameCounter % rec.sampleEvery !== 0) return;

  if (isFirstFailure) {
    rec.firstFailureFrameIdx = rec.frames.length;
  }

  // Deep-clone result and scaledActors so the stored snapshot is fully independent of
  // any external references.  This guarantees that mutations to the original solver
  // result or actor array after recording cannot alter historical replay frames.
  const frozenResult       = structuredClone(result) as SolverResult;
  const frozenActors       = structuredClone(scaledActors) as LoadActorState[];

  rec.frames.push({
    frameIndex:   rec.frameCounter,
    ramp,
    simTime,
    result:       frozenResult,
    scaledActors: frozenActors,
  });

  // Engage throttle *after* the push: sampleEvery flips to 2 the moment we
  // reach the cap, so the very next eligible call is already throttled.
  if (rec.sampleEvery === 1 && rec.frames.length >= MAX_FULL_RATE_FRAMES) {
    rec.sampleEvery = 2;
  }
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

/**
 * Get the snapshot at a given frames-array index, clamped to valid range.
 * Returns null when the recording is empty or null.
 */
export function getSnapshot(
  rec:   ReplayRecording | null,
  idx:   number,
): FrameSnapshot | null {
  if (!rec || rec.frames.length === 0) return null;
  const clamped = Math.max(0, Math.min(idx, rec.frames.length - 1));
  return rec.frames[clamped] ?? null;
}
