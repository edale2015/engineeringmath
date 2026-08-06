/**
 * loadActors.ts — Pure-TypeScript load-actor engine.
 * No React imports. All functions are deterministic and testable.
 *
 * Responsibilities:
 *   • Compute LoadVectors for each animated actor (monkey, wolf, elephant, …)
 *   • Apply accumulated loads to a TowerState copy
 *   • Binary-search the failure point for a given actor kind
 */

import type {
  TowerState, TowerNode, LoadVector, LoadActorState, LoadActorKind, FailureResult,
} from './towerModel';
import { solve } from './trussEngine';

// ─── Private helpers ──────────────────────────────────────────────────────────

function supportedIds(state: TowerState): Set<string> {
  return new Set(state.supports.map(s => s.nodeId));
}

/** Unsupported nodes (free to move). */
function freeNodes(state: TowerState): TowerNode[] {
  const sup = supportedIds(state);
  return state.nodes.filter(n => !sup.has(n.id));
}

/** Nodes at the highest y level (roof). */
function roofNodes(state: TowerState): TowerNode[] {
  const free = freeNodes(state);
  if (free.length === 0) return [];
  const maxY = Math.max(...free.map(n => n.pos.y));
  return free.filter(n => Math.abs(n.pos.y - maxY) < 0.01);
}

/** Free nodes at or near a target story (y = targetStory ± 0.5 m). */
function nodesAtStory(state: TowerState, targetStory: number): TowerNode[] {
  const free = freeNodes(state);
  const targets = free.filter(n => Math.abs(n.pos.y - targetStory) < 0.6);
  if (targets.length > 0) return targets;
  // Fallback: find the closest free nodes to the target story
  if (free.length === 0) return [];
  const sorted = [...free].sort((a, b) => Math.abs(a.pos.y - targetStory) - Math.abs(b.pos.y - targetStory));
  return [sorted[0]];
}

/**
 * Distribute a total horizontal force proportionally to node height.
 * This matches the wind-pressure intuition: higher floors experience more wind.
 */
function heightProportionalLoads(
  state: TowerState,
  totalFx: number,
  actorKind: LoadActorKind,
): LoadVector[] {
  const free = freeNodes(state);
  if (free.length === 0) return [];
  const totalHeight = free.reduce((s, n) => s + Math.max(0, n.pos.y), 0);
  if (totalHeight === 0) {
    // All nodes at ground — split equally
    const share = totalFx / free.length;
    return free.map(n => ({ actorKind, nodeId: n.id, fx: share, fy: 0 }));
  }
  return free
    .map(n => ({
      actorKind,
      nodeId: n.id,
      fx: totalFx * (Math.max(0, n.pos.y) / totalHeight),
      fy: 0,
    }))
    .filter(lv => Math.abs(lv.fx) > 0.001);
}

// ─── Per-actor load computation ───────────────────────────────────────────────

/**
 * Monkey — braces feet and pushes horizontally at a selected story.
 * @param magnitude  Force in Newtons (typical: 2 000–8 000 N).
 * @param targetStory  Model-space y level to push at (metres).
 */
export function computeMonkeyLoads(
  state: TowerState,
  magnitude: number,
  targetStory: number,
  direction: 1 | -1 = 1,
): LoadVector[] {
  if (magnitude === 0) return [];
  const targets = nodesAtStory(state, targetStory);
  if (targets.length === 0) return [];
  // Push from left (dir=1) targets leftmost node; push from right (dir=-1) targets rightmost
  const target = direction === 1
    ? targets.reduce((a, b) => (a.pos.x <= b.pos.x ? a : b))
    : targets.reduce((a, b) => (a.pos.x >= b.pos.x ? a : b));
  return [{ actorKind: 'monkey', nodeId: target.id, fx: magnitude * direction, fy: 0 }];
}

/**
 * Wolf — inhales and exhales a gust distributed over tower height.
 *
 * @param windSpeed     Sustained wind speed in m/s (typical: 10–40 m/s).
 * @param direction     +1 = left-to-right (positive fx), -1 = right-to-left.
 * @param gustFraction  0 = steady; 0–1 reduces effective load (gusting average ≈ 0.7×).
 *                      Educational model: a gusting wind averages less force than sustained.
 */
export function computeWolfLoads(
  state: TowerState,
  windSpeed: number,
  direction: 1 | -1 = 1,
  gustFraction = 0,
): LoadVector[] {
  // Simplified drag: F ≈ 0.5 × ρ × v² × A_tributary (ρ_air = 1.2 kg/m³, A_trib = 1 m²)
  const sustainedForce = 0.5 * 1.2 * windSpeed * windSpeed;
  if (sustainedForce < 0.001) return [];
  // Gusting reduces the effective (time-averaged) lateral load by up to 30 %
  const gustReduction = gustFraction * 0.3;
  const totalForce = sustainedForce * (1 - gustReduction) * direction;
  return heightProportionalLoads(state, totalForce, 'wolf');
}

/**
 * Elephants — walk onto the roof and apply a point gravity load.
 * @param count  Number of elephants (integer ≥ 1). Each weighs ~50 kN.
 */
export function computeElephantLoads(
  state: TowerState,
  count: number,
  weightN = 50_000, // 5 tonnes per elephant
  targetY?: number, // model-space y of target floor (undefined = roof)
): LoadVector[] {
  const targets = targetY !== undefined ? nodesAtStory(state, targetY) : roofNodes(state);
  if (targets.length === 0) return [];
  const forcePerNode = -(count * weightN) / targets.length;
  return targets.map(n => ({ actorKind: 'elephant' as LoadActorKind, nodeId: n.id, fx: 0, fy: forcePerNode }));
}

/**
 * Banana bundles — stacked onto the roof node one at a time.
 * @param count  Number of bundles (integer ≥ 1). Each weighs ~150 kg.
 */
export function computeBananaLoads(
  state: TowerState,
  count: number,
  targetY?: number, // model-space y of target floor (undefined = roof)
  bundleWeightN?: number, // per-bundle weight in N (default 1500 N = 150 kg)
): LoadVector[] {
  const BUNDLE_WEIGHT_N = bundleWeightN ?? 1_500; // 150 kg × g ≈ 1.47 kN, round to 1.5 kN
  const targets = targetY !== undefined ? nodesAtStory(state, targetY) : roofNodes(state);
  if (targets.length === 0) return [];
  const forcePerNode = -(count * BUNDLE_WEIGHT_N) / targets.length;
  return targets.map(n => ({ actorKind: 'banana' as LoadActorKind, nodeId: n.id, fx: 0, fy: forcePerNode }));
}

/**
 * Steady wind (left, right, or roof gust).
 * @param direction  'wind-left' | 'wind-right' | 'wind-roof'
 * @param magnitude  Total force in Newtons.
 */
export function computeWindLoads(
  state: TowerState,
  direction: 'wind-left' | 'wind-right' | 'wind-roof',
  magnitude: number,
): LoadVector[] {
  if (direction === 'wind-roof') {
    // Roof Gust: horizontal force applied only at the topmost (roof) nodes.
    // A positive magnitude with sign +1 pushes right; sign -1 pushes left.
    // The third argument carries the direction sign (default +1 = rightward).
    const targets = roofNodes(state);
    if (targets.length === 0) return [];
    // Note: caller passes sign via the `magnitude` sign — positive = rightward.
    const forcePerNode = magnitude / targets.length;
    return targets.map(n => ({ actorKind: direction, nodeId: n.id, fx: forcePerNode, fy: 0 }));
  }
  const sign = direction === 'wind-right' ? 1 : -1;
  return heightProportionalLoads(state, magnitude * sign, direction);
}

/**
 * Earthquake — floor-level inertia forces from horizontal base shaking.
 *
 * Educational formula:
 *   PGA (g) ≈ 0.5 × 10^(Mw − 5.5) / max(distKm, 5) × soilFactor
 *   F_floor  = floorMass × PGA × 9.81 (N)
 *
 * Soil factors: hard = 0.5, medium = 1.0, soft = 2.0
 *
 * @param Mw         Moment magnitude (0 – 9).
 * @param distanceKm Source-to-site distance (km).
 * @param soilType   'hard' | 'medium' | 'soft'
 * @param direction  +1 = rightward, −1 = leftward (alternates each cycle).
 */
export function computeEarthquakeLoads(
  state: TowerState,
  Mw: number,
  distanceKm: number,
  soilType: 'hard' | 'medium' | 'soft' | 'very-soft',
  direction = 1,
): LoadVector[] {
  const soilFactor = soilType === 'hard' ? 0.5 : soilType === 'medium' ? 1.0 : soilType === 'soft' ? 2.0 : 3.5;
  const PGA_g = (0.5 * Math.pow(10, Mw - 5.5)) / Math.max(distanceKm, 5) * soilFactor;
  const PGA_ms2 = PGA_g * 9.81;
  const FLOOR_MASS_KG = 2_000; // educational default per node

  const free = freeNodes(state);
  if (free.length === 0) return [];

  return free.map(n => ({
    actorKind: 'earthquake' as LoadActorKind,
    nodeId: n.id,
    fx: FLOOR_MASS_KG * PGA_ms2 * direction,
    fy: 0,
  }));
}

// ─── Dispatcher ───────────────────────────────────────────────────────────────

/**
 * Compute all LoadVectors for a single LoadActorState.
 * Returns an empty array when the actor is inactive or has zero magnitude.
 */
export function computeActorLoads(state: TowerState, actor: LoadActorState): LoadVector[] {
  if (!actor.active || actor.magnitude <= 0) return [];

  switch (actor.kind) {
    case 'monkey':
      return computeMonkeyLoads(
        state, actor.magnitude, actor.targetStory,
        (actor.params?.direction ?? 1) as 1 | -1,
      );

    case 'wolf': {
      const wolfDir = (actor.params?.direction ?? 1) as 1 | -1;
      const gustFrac = Math.max(0, Math.min(1, actor.params?.gusting ?? 0));
      return computeWolfLoads(state, actor.magnitude, wolfDir, gustFrac);
    }

    case 'elephant': {
      // params.customWeightKN: when set, overrides the mass preset entirely.
      const customKN = actor.params?.customWeightKN as number | undefined;
      let weightN: number;
      if (customKN !== undefined && customKN > 0) {
        weightN = customKN * 1_000;
      } else {
        const massPreset = actor.params?.massPreset ?? 1; // 0=small(25kN), 1=medium(50kN), 2=large(100kN)
        const presetWeights = [25_000, 50_000, 100_000];
        weightN = presetWeights[Math.max(0, Math.min(2, Math.round(massPreset)))] ?? 50_000;
      }
      // Normalize sentinel: floor < 0 (e.g. -1 = "Roof") means use roof nodes
      const rawElephantFloor = actor.params?.floor;
      const targetY = (rawElephantFloor !== undefined && rawElephantFloor >= 0) ? rawElephantFloor : undefined;
      // Guard: zero scaled magnitude → no load applied (prevents full-load at ramp=0 or post-duration)
      const elephantCount = Math.round(actor.magnitude);
      if (elephantCount < 1) return [];
      return computeElephantLoads(state, elephantCount, weightN, targetY);
    }

    case 'banana': {
      // Normalize sentinel: floor < 0 (e.g. -1 = "Roof") means use roof nodes
      const rawFloor = actor.params?.floor;
      const targetY = (rawFloor !== undefined && rawFloor >= 0) ? rawFloor : undefined;
      // params.bundleWeightN: custom per-bundle weight in N (overrides 1500 N default).
      const bundleWeightN = (actor.params?.bundleWeightN as number | undefined) ?? undefined;
      // Guard: zero scaled magnitude → no load applied (prevents full-load at ramp=0 or post-duration)
      const bananaCount = Math.round(actor.magnitude);
      if (bananaCount < 1) return [];
      return computeBananaLoads(state, bananaCount, targetY, bundleWeightN);
    }

    case 'wind-left':
      return computeWindLoads(state, 'wind-left', actor.magnitude);

    case 'wind-right':
      return computeWindLoads(state, 'wind-right', actor.magnitude);

    case 'wind-roof': {
      // Direction: +1 = rightward, -1 = leftward (stored in params.direction)
      const roofDir = (actor.params?.direction ?? 1) as 1 | -1;
      return computeWindLoads(state, 'wind-roof', actor.magnitude * roofDir);
    }

    case 'lightning':
      // Lightning modifies capacity, not forces — handled separately in applyLoadActors.
      return [];

    case 'earthquake': {
      const soilIndex = Math.round(actor.params?.soilType ?? 1);
      const soilOptions = ['hard', 'medium', 'soft', 'very-soft'] as const;
      const soil = soilOptions[Math.max(0, Math.min(3, soilIndex))];
      const dir = (actor.params?.direction ?? 1) as 1 | -1;
      return computeEarthquakeLoads(
        state, actor.magnitude,
        actor.params?.distanceKm ?? 20,
        soil, dir,
      );
    }

    default:
      return [];
  }
}

// ─── Dynamic actor scaling ────────────────────────────────────────────────────

/**
 * Build a scaled actor list for the solver.
 *
 * For most actors: magnitude → actor.magnitude * ramp.
 *
 * For actors with time-varying modulation:
 *   • wind-roof (pulsed=1): sinusoidal oscillation at params.gustFreq Hz.
 *   • wolf (gusting=1):     half-rectified oscillation at params.gustFreq Hz,
 *                            so the force never fully drops to zero.
 *   • lightning (randomTarget=1): targetMemberIndex cycles through members
 *                            at ~0.5 Hz using simTime, within [0, activeMemberCount).
 *
 * This is the single source of truth for scaled actor magnitudes; call it in
 * the solver loop and everywhere live loads are displayed.
 *
 * @param actors           Raw actor list (unscaled magnitudes, user-set).
 * @param ramp             Current simulation ramp [0, 1].
 * @param simTime          Elapsed simulation time in seconds.
 * @param activeMemberCount  Number of active non-ghost members (for lightning targeting).
 */
/**
 * Additional per-actor params respected by buildScaledActors (all optional):
 *   params.rampRate      — [0.5–3] speed multiplier: actor reaches full force at ramp=1/rampRate.
 *                          Default 1 (normal). Fast=2 means full force at 50% sim.
 *   params.durationFrac  — [0.1–1] temporal envelope: ramp is normalized to [0,1] within
 *                          this window, so all configured items/forces complete their arrival
 *                          by ramp=durationFrac, then cut to zero after. Default 1.
 *                          Exception: lightning damage persists beyond duration (see persistDamage).
 *   params.pulsed        — (wind-roof) 0=steady, 1=sinusoidal oscillation at gustFreq Hz.
 *   params.gustFreq      — (wind-roof pulsed / wolf gusting) oscillation Hz.
 *   params.gusting       — (wolf) 0=steady, 1=half-rectified gust at gustFreq Hz.
 *   params.randomTarget  — (lightning) 0=fixed target, 1=cycle members at 0.5*intensity Hz.
 *   params.intensity     — (lightning) 1–5; amplifies effective damage fraction.
 */
export function buildScaledActors(
  actors: LoadActorState[],
  ramp: number,
  simTime: number,
  activeMemberCount = 0,
): LoadActorState[] {
  return actors.map(a => {
    // ── Per-actor temporal controls ─────────────────────────────────────────
    // rampRate: how fast this actor's force builds — higher = faster.
    const rampRate = Math.max(0.1, (a.params?.rampRate as number | undefined) ?? 1);
    // durationFrac: temporal envelope — ramp is normalized to [0,1] within this window
    // so all configured items/forces complete their arrival by ramp=durationFrac,
    // then cut to zero after. This prevents a short duration from leaving counts
    // half-arrived (e.g. durationFrac=0.5 with 6 elephants: all 6 arrive by mid-sim).
    const durationFrac = Math.max(0.01, Math.min(1, (a.params?.durationFrac as number | undefined) ?? 1));
    // Normalize ramp to [0,1] within the duration window:
    const normalizedRamp = durationFrac < 1 ? Math.min(1, ramp / durationFrac) : ramp;
    // Per-actor effective ramp: builds within window at rampRate, then cuts to zero.
    const actorRamp = ramp <= durationFrac ? Math.min(1, normalizedRamp * rampRate) : 0;
    const baseMag = a.magnitude * actorRamp;

    // Pulsed roof gust — full sinusoidal oscillation between 0 and magnitude.
    if (a.kind === 'wind-roof' && a.params?.pulsed === 1) {
      const hz = (a.params?.gustFreq as number | undefined) ?? 1.5;
      const pulse = Math.abs(Math.sin(simTime * hz * Math.PI));
      return { ...a, magnitude: baseMag * pulse };
    }

    // Gusting wolf — half-rectified envelope (never drops below 50% magnitude).
    if (a.kind === 'wolf' && a.params?.gusting === 1) {
      const hz = (a.params?.gustFreq as number | undefined) ?? 1.0;
      const pulse = 0.5 + 0.5 * Math.abs(Math.sin(simTime * hz * Math.PI));
      return { ...a, magnitude: baseMag * pulse };
    }

    // Lightning — random target cycling + intensity amplification.
    // After durationFrac expires (actorRamp=0, baseMag=0), damage already applied to
    // the structure persists: we flag params.persistDamage=1 so applyLoadActors can
    // continue reducing the struck member's capacity even with zero force magnitude.
    if (a.kind === 'lightning') {
      const intensity = Math.max(1, Math.min(5, (a.params?.intensity as number | undefined) ?? 1));
      // intensity amplifies damageFraction (more intense storm → more structural damage per strike)
      const baseDamage = a.params?.damageFraction ?? 0.5;
      const effectiveDamage = Math.min(0.95, baseDamage * Math.sqrt(intensity));
      // Capture last-known target before it expires (for persistDamage after cutoff)
      const persistDamage = ramp > durationFrac && !a.params?.visualOnly ? 1 : 0;
      const newParams = { ...a.params, damageFraction: effectiveDamage, persistDamage };

      if (a.params?.randomTarget === 1 && activeMemberCount > 0) {
        const cycleHz = 0.5 * intensity;
        // While active: cycle normally. After cutoff: freeze at last index (damage persists).
        const idx = ramp <= durationFrac
          ? Math.floor(simTime * cycleHz) % activeMemberCount
          : Math.floor(((durationFrac / (1 / (cycleHz || 1))) * cycleHz)) % activeMemberCount;
        return { ...a, magnitude: baseMag, params: { ...newParams, targetMemberIndex: idx } };
      }
      return { ...a, magnitude: baseMag, params: newParams };
    }

    return { ...a, magnitude: baseMag };
  });
}

// ─── State mutation ───────────────────────────────────────────────────────────

/**
 * Apply all active load actors to a base TowerState and return a modified copy.
 *
 * Steps:
 *   1. Zero out all node loads (fx, fy = 0).
 *   2. Accumulate LoadVectors from every active actor onto the matching nodes.
 *   3. If a lightning actor is active, reduce the targeted member's capacity.
 */
export function applyLoadActors(base: TowerState, actors: LoadActorState[]): TowerState {
  // ── Step 1: reset node loads ──────────────────────────────────────────────
  let state: TowerState = {
    ...base,
    nodes: base.nodes.map(n => ({ ...n, fx: 0, fy: 0 })),
  };

  // ── Step 2: accumulate forces ─────────────────────────────────────────────
  const allLoads: LoadVector[] = actors.flatMap(a => computeActorLoads(state, a));

  const fxMap: Record<string, number> = {};
  const fyMap: Record<string, number> = {};
  for (const lv of allLoads) {
    fxMap[lv.nodeId] = (fxMap[lv.nodeId] ?? 0) + lv.fx;
    fyMap[lv.nodeId] = (fyMap[lv.nodeId] ?? 0) + lv.fy;
  }

  state = {
    ...state,
    nodes: state.nodes.map(n => ({
      ...n,
      fx: fxMap[n.id] ?? 0,
      fy: fyMap[n.id] ?? 0,
    })),
  };

  // ── Step 3: lightning damage ──────────────────────────────────────────────
  // Applied when: magnitude > 0 (active strike) OR persistDamage=1 (duration elapsed but
  // damage remains — the structure stays weakened after the storm passes).
  // Skip when visualOnly flag is set (educational display-only mode).
  const lightning = actors.find(
    a => a.kind === 'lightning' && a.active && (a.magnitude > 0 || a.params?.persistDamage === 1)
  );
  if (lightning && !lightning.params?.visualOnly) {
    const damageFraction = Math.max(0, Math.min(1, lightning.params?.damageFraction ?? 0.5));
    const targetIdx = Math.floor(lightning.params?.targetMemberIndex ?? 0);
    const activeMembers = state.members.filter(m => m.active && !m.isGhost);
    if (targetIdx >= 0 && targetIdx < activeMembers.length) {
      const targetId = activeMembers[targetIdx].id;
      state = {
        ...state,
        members: state.members.map(m =>
          m.id === targetId
            ? {
                ...m,
                tensileCapacity: m.tensileCapacity * (1 - damageFraction),
                compressiveCapacity: m.compressiveCapacity * (1 - damageFraction),
              }
            : m,
        ),
      };
    }
  }

  return state;
}

// ─── Failure search ───────────────────────────────────────────────────────────

/**
 * Binary-search for the maximum safe load magnitude of a given actor.
 *
 * Ramps the target actor from 0 → maxMagnitude, calling solve() at each step,
 * and returns the highest safe magnitude and first failed member.
 *
 * @param base           Base tower state (no loads applied).
 * @param actors         Current actor list (all may be active simultaneously).
 * @param rampActorKind  Which actor to ramp (its magnitude is overridden each iteration).
 * @param maxMagnitude   Upper bound for the binary search (default: 50 000 N or Mw=9).
 * @param iterations     Number of bisection iterations (default: 24 → ~6× precision).
 */
export function findFailurePoint(
  base: TowerState,
  actors: LoadActorState[],
  rampActorKind: LoadActorKind,
  maxMagnitude = 50_000,
  iterations = 24,
): FailureResult {
  // Quick mechanism check
  const zeroActors = actors.map(a =>
    a.kind === rampActorKind ? { ...a, active: true, magnitude: 0 } : a,
  );
  const baseResult = solve(applyLoadActors(base, zeroActors));
  if (baseResult.isMechanism) {
    return {
      failureLoad: 0,
      memberId: null,
      mode: 'mechanism',
      description: 'Structure is a mechanism — it cannot carry any load. Add diagonal bracing!',
      suggestion: 'Add at least one diagonal brace to every rectangular bay.',
    };
  }

  let lo = 0;
  let hi = maxMagnitude;

  for (let iter = 0; iter < iterations; iter++) {
    const mid = (lo + hi) / 2;
    const testActors = actors.map(a =>
      a.kind === rampActorKind ? { ...a, active: true, magnitude: mid } : a,
    );
    const result = solve(applyLoadActors(base, testActors));

    if (result.isMechanism || result.safetyFactor < 1.0) {
      hi = mid;
    } else {
      lo = mid;
    }
  }

  const failureLoad = lo;

  // Solve once at the failing upper bound to get accurate failure metadata.
  const failActors = actors.map(a =>
    a.kind === rampActorKind ? { ...a, active: true, magnitude: hi } : a,
  );
  const failResult = solve(applyLoadActors(base, failActors));

  // Find the first member that actually failed (util ≥ 1 or buckled).
  const failedEntry = Object.values(failResult.members)
    .filter(r => r.utilization >= 1.0 || r.hasBuckled)
    .sort((a, b) => b.utilization - a.utilization)[0] ?? null;

  const failedId = failedEntry?.memberId ?? failResult.firstFailedMemberId ?? null;
  const mr = failedEntry ?? (failedId ? failResult.members[failedId] : null);

  let mode: FailureResult['mode'] = 'compression';
  if (failResult.isMechanism) mode = 'mechanism';
  else if (mr?.hasBuckled) mode = 'buckling';
  else if (mr?.isTension) mode = 'tension';
  else mode = 'compression';

  const kN = (failureLoad / 1000).toFixed(2);

  return {
    failureLoad,
    memberId: failedId,
    mode,
    description: failedId
      ? `First failure at ${kN} kN — member ${failedId.slice(0, 8)} (${mode})`
      : `Maximum safe load: ${kN} kN (no member reached capacity)`,
    suggestion: failResult.repairSuggestion || 'Reinforce the highest-utilization member.',
  };
}
