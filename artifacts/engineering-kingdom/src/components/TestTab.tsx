/**
 * TestTab.tsx — Animated test panel for the Candy Tower project.
 *
 * Phase 5 — Task #25: Progressive deformation, Stress Vision & failure animation.
 *
 * New in this phase:
 *   - Timeline scrubber (interactive, drag to any load %)
 *   - Step Back; Speed x0.5 / x1 / x2
 *   - Stress Vision: 5-band utilization colour coding + member click detail panel
 *   - Load Path view: glow scaled by axial force + support reaction arrows
 *   - Progressive failure sequence: 10 visual stages, cascade failures, report card
 *   - Candy-themed failure effects (per material)
 *   - Displacement shown in true mm + visual scale factor
 *   - Reduced-motion aware throughout
 */

import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import type { ReactNode } from 'react';
import DollAvatar, { type DollPose } from './DollAvatar';
import ForceArrow from './ForceArrow';
import { getState } from '@/lib/stateStore';
import { modelToSVG, CANVAS_W, CANVAS_H, GROUND_SVG_Y } from '@/lib/engines/trussHelpers';
import {
  applyLoadActors, computeActorLoads, findFailurePoint, buildScaledActors,
} from '@/lib/engines/loadActors';
import { solve } from '@/lib/engines/trussEngine';
import type {
  TowerState, SolverResult, LoadActorState, FailureResult, MaterialDefinition,
} from '@/lib/engines/towerModel';
import {
  createRecording, recordFrame, getSnapshot,
  type ReplayRecording, type FrameSnapshot,
} from '@/lib/engines/replayEngine';

// ─── Constants ──────────────────────────────────────────────────────────────
const RAMP_DURATION_S = 8;
const TICK_MS         = 100;
const DISP_MAG_DEFAULT = 120;   // visual magnification for node displacement

/** Duration (ms) of each of the 10 failure-sequence stages. */
const FAILURE_STAGE_MS = [350, 300, 300, 500, 400, 600, 250, 350, 500, 300];

// ─── Types ──────────────────────────────────────────────────────────────────
type AnimPhase  = 'idle' | 'approaching' | 'preparing' | 'acting' | 'reacting';
type SimPhase   = 'idle' | 'playing' | 'warning' | 'failed' | 'safe';
type SpeedOpt        = 0.5 | 1 | 2;
type ReplaySpeedOpt  = 0.5 | 1 | 2 | 4;

/** Base ms per replay frame at 1× speed.  Tick = REPLAY_TICK_MS / replaySpeed. */
const REPLAY_TICK_MS = 100;

/** Progressive failure sequence state. */
interface FailSeqState {
  /** 0–9: which visual stage we are in (see FAILURE_STAGE_MS). */
  stage: number;
  /** Member currently being failed. */
  activeId: string;
  /** Accumulated failed member ids across all cascade cycles. */
  allFailedIds: string[];
  /** Tower state with all failed-so-far members inactive. */
  cascadeTower: TowerState;
  /** Solver result on the cascade tower. */
  cascadeResult: SolverResult | null;
  /** Whether the final outcome is determined. */
  outcome: 'in_progress' | 'collapsed' | 'damaged_stable';
}

// ─── Animation phase helper ──────────────────────────────────────────────────
function actorPhase(ramp: number, isPlaying: boolean): AnimPhase {
  if (!isPlaying && ramp === 0) return 'idle';
  if (ramp < 0.15) return 'approaching';
  if (ramp < 0.4)  return 'preparing';
  if (ramp < 0.95) return 'acting';
  return 'reacting';
}

// ─── Earthquake shake envelope ───────────────────────────────────────────────
// Produces a realistic amplitude envelope:
//   • Primary wave: builds to peak at ramp≈0.55, eases out by ramp≈0.82
//   • Brief lull at ramp≈0.88
//   • Aftershock spike at ramp≈0.94–1.0
function earthquakeEnvelope(ramp: number): number {
  if (ramp <= 0) return 0;
  const primary = ramp < 0.55
    ? ramp / 0.55                                  // ramp up
    : Math.max(0, 1 - (ramp - 0.55) / 0.27);      // ease out after peak
  const aftershock = ramp >= 0.90
    ? Math.sin(((ramp - 0.90) / 0.10) * Math.PI) * 0.45
    : 0;
  return Math.min(1.4, primary + aftershock);
}

// ─── Wind gust phase ─────────────────────────────────────────────────────────
type GustPhase = 'gather' | 'gust' | 'sustain' | 'release';
function windGustPhase(ramp: number): GustPhase {
  if (ramp < 0.15) return 'gather';
  if (ramp < 0.50) return 'gust';
  if (ramp < 0.82) return 'sustain';
  return 'release';
}

// ─── Story levels ────────────────────────────────────────────────────────────
function getStoryLevels(state: TowerState): number[] {
  const sup = new Set(state.supports.map(s => s.nodeId));
  const freeYs = state.nodes
    .filter(n => !sup.has(n.id))
    .map(n => Math.round(n.pos.y * 10) / 10);
  return [...new Set(freeYs)].sort((a, b) => a - b);
}

// ─── Default actors ──────────────────────────────────────────────────────────
function defaultActors(): LoadActorState[] {
  return [
    { kind: 'monkey',     active: false, magnitude: 3_000, targetStory: 2,
      params: { direction: 1 } },
    { kind: 'wolf',       active: false, magnitude: 20,    targetStory: 0,
      params: { direction: 1, gusting: 0 } },
    { kind: 'elephant',   active: false, magnitude: 1,     targetStory: 0,
      params: { massPreset: 1, floor: -1 } },
    { kind: 'banana',     active: false, magnitude: 5,     targetStory: 0,
      params: { floor: -1 } },
    { kind: 'wind-left',  active: false, magnitude: 2_000, targetStory: 0, params: {} },
    { kind: 'wind-right', active: false, magnitude: 2_000, targetStory: 0, params: {} },
    { kind: 'wind-roof',  active: false, magnitude: 1_500, targetStory: 0, params: {} },
    { kind: 'earthquake', active: false, magnitude: 6,     targetStory: 0,
      params: { distanceKm: 20, soilType: 1, direction: 1 } },
    { kind: 'lightning',  active: false, magnitude: 1,     targetStory: 0,
      params: { targetMemberIndex: 0, damageFraction: 0.5 } },
  ];
}

// ─── Actor metadata ───────────────────────────────────────────────────────────
const ACTOR_META: Record<string, {
  emoji: string; label: string; unit: string; min: number; max: number; step: number;
}> = {
  'monkey':     { emoji: '🐒', label: 'Monkey Push',  unit: 'N',   min: 100,  max: 15_000, step: 100 },
  'wolf':       { emoji: '🐺', label: 'Wolf Wind',    unit: 'm/s', min: 1,    max: 40,     step: 1   },
  'elephant':   { emoji: '🐘', label: 'Elephants',    unit: 'x',   min: 0,    max: 6,      step: 1   },
  'banana':     { emoji: '🍌', label: 'Banana Cargo', unit: 'x',   min: 1,    max: 12,     step: 1   },
  'wind-left':  { emoji: '🌬️', label: 'Wind Left',   unit: 'N',   min: 100,  max: 20_000, step: 100 },
  'wind-right': { emoji: '💨', label: 'Wind Right',   unit: 'N',   min: 100,  max: 20_000, step: 100 },
  'wind-roof':  { emoji: '🌀', label: 'Roof Gust',   unit: 'N',   min: 100,  max: 10_000, step: 100 },
  'earthquake': { emoji: '🌍', label: 'Earthquake',  unit: 'Mw',  min: 4,    max: 9,      step: 0.1 },
  'lightning':  { emoji: '⚡', label: 'Lightning',   unit: '%',   min: 10,   max: 90,     step: 5   },
};

const SOIL_LABELS  = ['Rock (hard)', 'Firm soil', 'Soft soil', 'Very soft'];
const MASS_LABELS  = ['Small (25 kN)', 'Medium (50 kN)', 'Large (100 kN)'];

// ─── Colour helpers ───────────────────────────────────────────────────────────

/** 5-band utilization colour for Stress Vision and default member coloring. */
export function utilColor(util: number): string {
  if (util >= 1.0)  return '#7f1d1d'; // dark-red — failed
  if (util >= 0.95) return '#dc2626'; // red — critical
  if (util >= 0.8)  return '#f97316'; // orange — warning
  if (util >= 0.5)  return '#eab308'; // yellow — loaded
  return '#22c55e';                   // green — safe
}

/** Material colour from the tower's material list. */
function materialColor(materialId: string, materials: MaterialDefinition[]): string {
  return materials.find(m => m.id === materialId)?.colour ?? '#94a3b8';
}

/** Load-path stroke opacity scaled by fraction of max axial force. */
function loadPathOpacity(axial: number, maxAxial: number): number {
  if (maxAxial <= 0 || axial === 0) return 0;
  return 0.15 + 0.75 * Math.min(1, Math.abs(axial) / maxAxial);
}

// ─── Deformed SVG helper ──────────────────────────────────────────────────────
function deformedSVG(
  nodeId: string, base: TowerState, result: SolverResult | null, mag: number,
): { x: number; y: number } {
  const node = base.nodes.find(n => n.id === nodeId);
  if (!node) return { x: 0, y: 0 };
  const disp = result?.displacements?.[nodeId];
  if (!disp || result?.isMechanism) return modelToSVG(node.pos);
  return modelToSVG({ x: node.pos.x + disp.x * mag, y: node.pos.y + disp.y * mag });
}

// ─── SVG: Crack overlay ───────────────────────────────────────────────────────
function CrackOverlay({ x1, y1, x2, y2, grow = 1 }: {
  x1: number; y1: number; x2: number; y2: number; grow?: number;
}) {
  const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
  const dx = (x2 - x1) * 0.15 * grow, dy = (y2 - y1) * 0.15 * grow;
  return (
    <g>
      <line x1={x1} y1={y1} x2={mx - dy} y2={my + dx} stroke="#fff" strokeWidth={2.5} strokeLinecap="round" />
      <line x1={mx - dy} y1={my + dx} x2={mx + dy} y2={my - dx} stroke="#fff" strokeWidth={2.5} strokeLinecap="round" />
      <line x1={mx + dy} y1={my - dx} x2={x2} y2={y2} stroke="#fff" strokeWidth={2.5} strokeLinecap="round" />
      {grow > 1.5 && (
        <>
          <line x1={mx - dy * 0.5} y1={my + dx * 0.5} x2={mx - dy * 1.5} y2={my - dx} stroke="#fff" strokeWidth={1.5} strokeLinecap="round" />
          <line x1={mx + dy * 0.5} y1={my - dx * 0.5} x2={mx + dy * 1.5} y2={my + dx} stroke="#fff" strokeWidth={1.5} strokeLinecap="round" />
        </>
      )}
    </g>
  );
}

// ─── SVG: Candy failure effect (per material) ─────────────────────────────────
function CandyFailureEffect({ x1, y1, x2, y2, materialId, stage }: {
  x1: number; y1: number; x2: number; y2: number;
  materialId: string; stage: number;
}) {
  const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;

  if (materialId === 'marshmallow') {
    // Marshmallow squish: scale pulse
    const s = stage >= 5 ? 1.4 - stage * 0.06 : 1 + Math.sin(stage * 1.2) * 0.2;
    return (
      <ellipse cx={mx} cy={my} rx={12 * s} ry={8 / Math.max(0.5, s)}
        fill="#FFF5E4" opacity={Math.max(0, 1 - (stage - 5) * 0.15)} />
    );
  }
  if (materialId === 'licorice') {
    // Licorice stretch: elongate along member axis
    const stretch = 1 + stage * 0.15;
    const dx = (x2 - x1) * stretch, dy = (y2 - y1) * stretch;
    return (
      <line x1={mx - dx / 2} y1={my - dy / 2} x2={mx + dx / 2} y2={my + dy / 2}
        stroke="#2D1B4E" strokeWidth={3} strokeDasharray={`${stage * 4},${stage * 2}`}
        opacity={Math.max(0, 1 - (stage - 6) * 0.2)} />
    );
  }
  if (materialId === 'wafer-stick') {
    // Wafer crumble: scattered small rectangles
    return (
      <g opacity={Math.max(0, 1 - (stage - 4) * 0.12)}>
        {[0, 1, 2, 3, 4].map(i => (
          <rect key={i} x={mx + (i - 2) * 7 + Math.sin(stage + i) * 4}
            y={my - stage * 2 - i * 3} width={5} height={3}
            fill="#F5DEB3" rx={1} opacity={0.8} />
        ))}
      </g>
    );
  }
  if (materialId === 'gummy-bear') {
    // Gummy wobble: rotation
    const angle = Math.sin(stage * 1.8) * (8 + stage * 3);
    return (
      <text x={mx} y={my} fontSize="16" textAnchor="middle"
        style={{ transform: `rotate(${angle}deg)`, transformOrigin: `${mx}px ${my}px` }}
        opacity={Math.max(0, 1 - (stage - 6) * 0.2)}>
        🐻
      </text>
    );
  }
  // Default (candy-cane, chocolate): crack with glow
  const dashLen = Math.max(2, 20 - stage * 2);
  return (
    <g>
      <line x1={x1} y1={y1} x2={x2} y2={y2}
        stroke="#fff7" strokeWidth={8}
        strokeDasharray={`${dashLen},${dashLen / 2}`}
        opacity={Math.max(0, 0.8 - (stage - 5) * 0.1)} />
    </g>
  );
}

// ─── SVG: Support reaction arrows ─────────────────────────────────────────────
function SupportReactionArrows({ state, result }: {
  state: TowerState; result: SolverResult | null;
}) {
  if (!result || result.isMechanism) return null;
  const arrows: ReactNode[] = [];
  for (const sp of state.supports) {
    const r = result.reactions[sp.id];
    if (!r) continue;
    const node = state.nodes.find(n => n.id === sp.nodeId);
    if (!node) continue;
    const pos = modelToSVG(node.pos);
    const rx = r.x, ry = r.y;
    // Horizontal reaction
    if (Math.abs(rx) > 10) {
      const dir = rx > 0 ? 1 : -1;
      const len = Math.min(40, Math.abs(rx) / 500);
      arrows.push(
        <g key={`${sp.id}-rx`}>
          <line
            x1={pos.x} y1={pos.y}
            x2={pos.x + dir * len} y2={pos.y}
            stroke="#0891b2" strokeWidth={2} markerEnd="url(#arrow-react)"
          />
          <text x={pos.x + dir * (len + 4)} y={pos.y - 4}
            fontSize="8" fill="#0891b2" textAnchor={dir > 0 ? 'start' : 'end'} fontWeight="600">
            {(Math.abs(rx) / 1000).toFixed(1)}kN
          </text>
        </g>,
      );
    }
    // Vertical reaction — uses a separate purple marker distinct from the cyan horizontal one
    if (Math.abs(ry) > 10) {
      const dir = ry > 0 ? -1 : 1; // SVG y is flipped
      const len = Math.min(40, Math.abs(ry) / 500);
      arrows.push(
        <g key={`${sp.id}-ry`}>
          <line
            x1={pos.x} y1={pos.y}
            x2={pos.x} y2={pos.y + dir * len}
            stroke="#7c3aed" strokeWidth={2} markerEnd="url(#arrow-react-v)"
          />
          <text x={pos.x + 5} y={pos.y + dir * (len / 2)}
            fontSize="8" fill="#7c3aed" textAnchor="start" fontWeight="600">
            {(Math.abs(ry) / 1000).toFixed(1)}kN
          </text>
        </g>,
      );
    }
  }
  return (
    <>
      <defs>
        {/* Horizontal reaction — cyan */}
        <marker id="arrow-react" markerWidth="6" markerHeight="5" refX="6" refY="2.5" orient="auto">
          <polygon points="0 0, 6 2.5, 0 5" fill="#0891b2" />
        </marker>
        {/* Vertical reaction — purple */}
        <marker id="arrow-react-v" markerWidth="6" markerHeight="5" refX="6" refY="2.5" orient="auto">
          <polygon points="0 0, 6 2.5, 0 5" fill="#7c3aed" />
        </marker>
      </defs>
      {arrows}
    </>
  );
}

// ─── SVG: Per-floor wind arrows ───────────────────────────────────────────────
// ─── SVG: Wind resultant arrow ────────────────────────────────────────────────
// When ≥2 horizontal-load actors are active, draws a bold Σ arrow at mid-height.
// Accepts pre-scaled actors from buildScaledActors — no internal ramp multiplication.
function WindResultantArrow({ scaledActors, state }: {
  scaledActors: LoadActorState[]; state: TowerState;
}) {
  const horizontalActors = scaledActors.filter(a => a.active && a.magnitude > 0 &&
    (a.kind === 'wind-left' || a.kind === 'wind-right' || a.kind === 'wolf' ||
     a.kind === 'wind-roof' || a.kind === 'monkey' || a.kind === 'earthquake'));
  if (horizontalActors.length < 2) return null;

  // Sum all horizontal loads using pre-scaled magnitudes
  let totalFx = 0;
  horizontalActors.forEach(actor => {
    const loads = computeActorLoads(state, actor);
    loads.forEach(lv => { totalFx += lv.fx; });
  });
  if (Math.abs(totalFx) < 1) return null;

  // Draw at vertical midpoint of the structure
  const freeNodes = state.nodes.filter(n => !state.supports.find(s => s.nodeId === n.id));
  if (freeNodes.length === 0) return null;
  const midY = freeNodes.reduce((s, n) => s + n.pos.y, 0) / freeNodes.length;
  const midXModel = freeNodes.reduce((s, n) => s + n.pos.x, 0) / freeNodes.length;
  const anchor = modelToSVG({ x: midXModel, y: midY });

  const isRight = totalFx > 0;
  const arrowLen = Math.min(55, Math.abs(totalFx) / 500 + 20);
  const x1 = isRight ? anchor.x - arrowLen : anchor.x + arrowLen;
  const kN = (Math.abs(totalFx) / 1000).toFixed(1);

  return (
    <g>
      {/* Bold resultant arrow */}
      <line x1={x1} y1={anchor.y} x2={anchor.x} y2={anchor.y}
        stroke="#dc2626" strokeWidth={4.5} strokeLinecap="round"
        markerEnd="url(#arrow-resultant)" />
      {/* Label */}
      <rect x={(x1 + anchor.x) / 2 - 22} y={anchor.y - 18} width={44} height={13}
        rx={4} fill="#dc2626" opacity={0.88} />
      <text x={(x1 + anchor.x) / 2} y={anchor.y - 9}
        fontSize="8.5" textAnchor="middle" fill="white" fontWeight="bold">
        Σ {kN} kN
      </text>
      <defs>
        <marker id="arrow-resultant" markerWidth="7" markerHeight="6"
          refX="7" refY="3" orient="auto">
          <polygon points="0 0, 7 3, 0 6" fill="#dc2626" />
        </marker>
      </defs>
    </g>
  );
}

function WindFloorArrows({ actors, scaledActors, state, ramp }: {
  actors: LoadActorState[];      // raw actors (for active detection + gust-phase label)
  scaledActors: LoadActorState[]; // pre-scaled from buildScaledActors (drives all forces)
  state: TowerState; ramp: number;
}) {
  // Gust-phase label — based on raw actor active state and ramp position
  const primaryWind = actors.find(a => a.active && a.magnitude > 0 &&
    (a.kind === 'wind-left' || a.kind === 'wind-right'));
  const gustPhase = primaryWind ? windGustPhase(ramp) : null;
  const GUST_LABELS: Record<GustPhase, string> = {
    gather:  '🌀 Gathering…',
    gust:    '💨 Gusting!',
    sustain: '💨 Sustained',
    release: '🍃 Releasing…',
  };

  const arrows: ReactNode[] = [];
  const sup = new Set(state.supports.map(s => s.nodeId));

  // ── Per-floor lateral arrows (wind-left, wind-right, wolf) ─────────────────
  const lateralKinds = new Set(['wind-left', 'wind-right', 'wolf']);
  scaledActors
    .filter(a => a.active && a.magnitude > 0 && lateralKinds.has(a.kind))
    .forEach(actor => {
      const loads = computeActorLoads(state, actor); // magnitude already scaled
      loads.forEach(lv => {
        const node = state.nodes.find(n => n.id === lv.nodeId);
        if (!node || sup.has(node.id) || Math.abs(lv.fx) < 1) return;
        const p = modelToSVG(node.pos);
        const isRight = lv.fx > 0;
        const len = Math.min(35, Math.abs(lv.fx) / 200);
        const x1 = isRight ? p.x - len : p.x + len;
        arrows.push(
          <g key={`wind-${actor.kind}-${lv.nodeId}`}>
            <line x1={x1} y1={p.y} x2={p.x} y2={p.y}
              stroke={actor.kind === 'wolf' ? '#9333ea' : '#2563eb'}
              strokeWidth={2} strokeLinecap="round" markerEnd="url(#arrow-wind)" />
            <text x={isRight ? x1 - 4 : x1 + 4} y={p.y - 5}
              fontSize="8" fill="#1d4ed8" textAnchor={isRight ? 'end' : 'start'}>
              {(Math.abs(lv.fx) / 1000).toFixed(1)}kN
            </text>
          </g>,
        );
      });
    });

  // ── Roof-gust horizontal arrows (wind-roof — distinct teal colour) ──────────
  scaledActors
    .filter(a => a.active && a.magnitude > 0 && a.kind === 'wind-roof')
    .forEach(actor => {
      const loads = computeActorLoads(state, actor);
      loads.forEach(lv => {
        const node = state.nodes.find(n => n.id === lv.nodeId);
        if (!node || sup.has(node.id) || Math.abs(lv.fx) < 1) return;
        const p = modelToSVG(node.pos);
        const isRight = lv.fx > 0;
        const len = Math.min(38, Math.abs(lv.fx) / 200 + 8);
        const x1 = isRight ? p.x - len : p.x + len;
        arrows.push(
          <g key={`roof-gust-${lv.nodeId}`}>
            <line x1={x1} y1={p.y} x2={p.x} y2={p.y}
              stroke="#0891b2" strokeWidth={2.5} strokeLinecap="round"
              strokeDasharray="5,3"
              markerEnd="url(#arrow-roof)" />
            <text x={isRight ? x1 - 4 : x1 + 4} y={p.y + 10}
              fontSize="8" fill="#0e7490" textAnchor={isRight ? 'end' : 'start'}>
              🌀{(Math.abs(lv.fx) / 1000).toFixed(1)}kN
            </text>
          </g>,
        );
      });
    });

  const hasAnyArrow = arrows.length > 0 || (gustPhase !== null && ramp > 0.05);
  if (!hasAnyArrow) return null;

  // Find a good Y position for the gust-phase label (just above the top arrow)
  const topNodeY = state.nodes
    .filter(n => !sup.has(n.id))
    .reduce((best, n) => (n.pos.y > best ? n.pos.y : best), -Infinity);
  const labelY = modelToSVG({ x: 0, y: topNodeY }).y - 18;

  return (
    <>
      <defs>
        <marker id="arrow-wind" markerWidth="6" markerHeight="5" refX="6" refY="2.5" orient="auto">
          <polygon points="0 0, 6 2.5, 0 5" fill="#2563eb" />
        </marker>
        <marker id="arrow-roof" markerWidth="6" markerHeight="5" refX="6" refY="2.5" orient="auto">
          <polygon points="0 0, 6 2.5, 0 5" fill="#0891b2" />
        </marker>
      </defs>
      {arrows}
      {/* Gust-phase label */}
      {gustPhase && ramp > 0.05 && (
        <text x={CANVAS_W / 2} y={labelY}
          fontSize="9" textAnchor="middle" fill="#1d4ed8" fontWeight="bold"
          opacity={0.85}>
          {GUST_LABELS[gustPhase]}
        </text>
      )}
      {/* Vector-sum resultant when ≥2 horizontal actors */}
      <WindResultantArrow scaledActors={scaledActors} state={state} />
    </>
  );
}

// ─── SVG: Single banana (local coords, tip to the right, ~14×10 units) ──────
function SvgBanana({ angle = 0 }: { angle?: number }) {
  // Curved wedge: fat outer arc + thinner inner arc back, forming a crescent
  return (
    <g transform={`rotate(${angle})`}>
      <path
        d="M -1 4 C -9 -4 -5 -13 3 -11 C 7 -10 6 -2 -1 4 Z"
        fill="#FFE033" stroke="#C89A14" strokeWidth={0.6}
      />
      {/* Stem nub at both tips */}
      <circle cx={-1} cy={4} r={1.2} fill="#6B4F1E" />
      <circle cx={3} cy={-11} r={1.2} fill="#6B4F1E" />
    </g>
  );
}

// ─── SVG: Banana bunch (3 bananas fanned from centre) ────────────────────────
function SvgBananaBunch({ cx, cy, idx, reducedMotion }: {
  cx: number; cy: number; idx: number; reducedMotion: boolean;
}) {
  // Chain: drop-in → continuous wobble (banana-drop-wobble CSS class)
  const cls = !reducedMotion ? 'banana-drop-wobble' : undefined;
  const delay = `${Math.min(idx * 0.13, 0.65)}s`;
  return (
    <g className={cls} style={{ animationDelay: delay, transformOrigin: `${cx}px ${cy}px` }}>
      {/* Three bananas fanned: -25°, 0°, +25° */}
      <g transform={`translate(${cx - 2},${cy - 3}) rotate(-25,2,3)`}><SvgBanana /></g>
      <g transform={`translate(${cx},${cy - 3})`}><SvgBanana angle={0} /></g>
      <g transform={`translate(${cx + 2},${cy - 3}) rotate(25,-2,3)`}><SvgBanana /></g>
      {/* Bunch knot */}
      <ellipse cx={cx} cy={cy - 2} rx={3.5} ry={2} fill="#C89A14" />
    </g>
  );
}

// ─── SVG: Banana stack ────────────────────────────────────────────────────────
// BananaStack receives a pre-scaled actor from displayActors.
// visible = Math.round(actor.magnitude) mirrors the solver's Math.round(bananaCount) guard,
// so the sprite count and kN label always match applyLoadActors exactly.
function BananaStack({ actor, state, isCollapsed, reducedMotion }: {
  actor: LoadActorState; state: TowerState;
  isCollapsed: boolean; reducedMotion: boolean;
}) {
  if (!actor.active || actor.magnitude <= 0) return null;
  const targetY = actor.params?.floor !== undefined && actor.params.floor >= 0
    ? actor.params.floor : null;
  const sup = new Set(state.supports.map(s => s.nodeId));
  const free = state.nodes.filter(n => !sup.has(n.id));
  if (free.length === 0) return null;

  const floorNodes = targetY !== null
    ? (free.filter(n => Math.abs(n.pos.y - targetY) < 0.6).length > 0
        ? free.filter(n => Math.abs(n.pos.y - targetY) < 0.6) : free)
    : (() => { const mx = Math.max(...free.map(n => n.pos.y)); return free.filter(n => Math.abs(n.pos.y - mx) < 0.01); })();

  const center = floorNodes.reduce((a, b) => Math.abs(a.pos.x) <= Math.abs(b.pos.x) ? a : b);
  const p = modelToSVG(center.pos);
  // Each bundle i is placed when actor.magnitude >= i + 0.5.
  // This gives staged one-at-a-time arrival while visible total = Math.round(magnitude)
  // — the same value the solver uses for Math.round(bananaCount).
  const maxBundles = 12;
  const bundleWeightN = (actor.params?.bundleWeightN ?? 1_500);
  const cols = 4;
  const cellW = 16, cellH = 18;
  // Determine which bundles are currently placed (magnitude has crossed their threshold)
  const placed = Array.from({ length: maxBundles }, (_, i) => actor.magnitude >= i + 0.5);
  const visible = placed.filter(Boolean).length; // = Math.round(magnitude) ✓
  const totalLoadKN = (visible * bundleWeightN) / 1_000;
  return (
    <g>
      {placed.map((isPlaced, i) => {
        if (!isPlaced) return null;
        const col = i % cols;
        const row = Math.floor(i / cols);
        const bx = p.x + (col - (cols - 1) / 2) * cellW;
        const by = p.y - 18 - row * cellH;
        // Newest bundle (just crossed its i+0.5 threshold) gets staged arrival animation
        const isNewest = (i === visible - 1) &&
          actor.magnitude >= i + 0.5 && actor.magnitude < i + 1.5;
        // On collapse: scatter each bunch via CSS vars
        const scatterX = (((i * 37 + 13) % 80) - 40);
        const scatterY = -(((i * 23 + 7)  % 60));
        const scatterR = ((i * 53) % 360);
        const tClass = isCollapsed && !reducedMotion
          ? 'banana-tumble'
          : (isNewest && !reducedMotion) ? 'banana-arrive' : undefined;
        // CSS vars drive the tumble keyframe destination
        const animStyle: React.CSSProperties = isCollapsed && !reducedMotion
          ? { '--bx': `${scatterX}px`, '--by': `${scatterY}px`, '--br': `${scatterR}deg`,
              animationDelay: `${i * 0.06}s` } as React.CSSProperties
          : {};
        return (
          <g key={i} className={tClass} style={animStyle}>
            <SvgBananaBunch cx={bx} cy={by} idx={i} reducedMotion={reducedMotion} />
          </g>
        );
      })}
      {visible > 0 && !isCollapsed && (
        <text x={p.x} y={p.y - 18 - Math.ceil(visible / cols) * cellH - 6}
          fontSize="10" textAnchor="middle" fill="#78350f" fontWeight="bold">
          ×{visible} ({totalLoadKN.toFixed(1)} kN)
        </text>
      )}
    </g>
  );
}

// ─── SVG: Single elephant (local coords, centre at 0,0, feet ≈ y=+12) ───────
function SvgElephant({ walkT, isNew, reducedMotion }: {
  walkT: number; isNew: boolean; reducedMotion: boolean;
}) {
  const swing = reducedMotion ? 0 : Math.sin(walkT);
  const bob   = reducedMotion ? 0 : Math.abs(Math.sin(walkT)) * 1.5;
  // Alternate leg lift: front-left & back-right vs front-right & back-left
  const lFrontLift = swing > 0 ? -swing * 5 : 0;
  const rFrontLift = swing < 0 ? swing * 5 : 0;
  const lBackLift  = swing < 0 ? -swing * 5 : 0;
  const rBackLift  = swing > 0 ? swing * 5 : 0;

  const stompCls = (isNew && !reducedMotion) ? 'stomp-shake' : undefined;
  return (
    <g className={stompCls} transform={`translate(0,${-bob})`}>
      {/* Ear (behind body) */}
      <ellipse cx={-8} cy={-14} rx={8} ry={10} fill="#B0B0B0" />
      <ellipse cx={-8} cy={-14} rx={5} ry={7}  fill="#D0C0C0" />
      {/* Body */}
      <ellipse cx={0} cy={-10} rx={14} ry={11} fill="#9E9E9E" />
      {/* Head */}
      <circle  cx={10} cy={-20} r={9}           fill="#B0B0B0" />
      {/* Trunk: curves down then curls up slightly */}
      <path d="M 14 -14 Q 22 -8 20 2 Q 18 8 14 6"
        fill="none" stroke="#9E9E9E" strokeWidth={4.5} strokeLinecap="round" />
      {/* Tusk */}
      <line x1={16} y1={-13} x2={24} y2={-10}
        stroke="#FFFDE7" strokeWidth={2} strokeLinecap="round" />
      {/* Eye */}
      <circle cx={14} cy={-22} r={2.2} fill="#222" />
      <circle cx={14.6} cy={-22.6} r={0.8} fill="white" />
      {/* Legs — simple rounded rectangles shifted vertically to simulate stomp */}
      <rect x={-11} y={-1 + lBackLift}  width={5} height={13} rx={2.5} fill="#8A8A8A" />
      <rect x={-3}  y={-1 + lFrontLift} width={5} height={13} rx={2.5} fill="#8A8A8A" />
      <rect x={5}   y={-1 + rFrontLift} width={5} height={13} rx={2.5} fill="#8A8A8A" />
      <rect x={12}  y={-1 + rBackLift}  width={5} height={13} rx={2.5} fill="#8A8A8A" />
      {/* Tail */}
      <path d="M -14 -8 Q -20 -4 -18 2"
        fill="none" stroke="#9E9E9E" strokeWidth={2.5} strokeLinecap="round" />
    </g>
  );
}

// ─── SVG: Elephant entry ──────────────────────────────────────────────────────
function ElephantEntry({ actor, state, ramp, simTime, simPhase, reducedMotion }: {
  actor: LoadActorState; state: TowerState; ramp: number;
  simTime: number; simPhase: SimPhase; reducedMotion: boolean;
}) {
  // actor is already pre-scaled from displayActors; magnitude=0 means no elephants active
  if (!actor.active || actor.magnitude < 0.5) return null;
  const targetY = actor.params?.floor !== undefined && actor.params.floor >= 0
    ? actor.params.floor : null;
  const sup = new Set(state.supports.map(s => s.nodeId));
  const free = state.nodes.filter(n => !sup.has(n.id));
  if (free.length === 0) return null;

  const floorNodes = targetY !== null
    ? (free.filter(n => Math.abs(n.pos.y - targetY) < 0.6).length > 0
        ? free.filter(n => Math.abs(n.pos.y - targetY) < 0.6) : free)
    : (() => { const mx = Math.max(...free.map(n => n.pos.y)); return free.filter(n => Math.abs(n.pos.y - mx) < 0.01); })();

  const center = modelToSVG(floorNodes.reduce((a, b) => Math.abs(a.pos.x) <= Math.abs(b.pos.x) ? a : b).pos);
  // visible = round(scaled magnitude) — mirrors solver's Math.round(elephantCount) exactly
  const visible = Math.round(actor.magnitude);
  const preset  = actor.params?.massPreset ?? 1;
  // Effective weight per elephant: customWeightKN overrides massPreset (mirrors computeActorLoads)
  const presetWeightKN = [25, 50, 100][Math.max(0, Math.min(2, Math.round(preset)))] ?? 50;
  const wKN = actor.params?.customWeightKN !== undefined
    ? actor.params.customWeightKN
    : presetWeightKN;
  const walkT = simTime * 7;
  const isSafe = simPhase === 'safe';

  // Ground deflection arrows — downward arrows scaled by pre-rounded count (matches solver exactly)
  const totalLoadKN = visible * wKN;
  const arrowScale  = Math.min(28, totalLoadKN / 20);   // up to 28 px

  return (
    <g>
      {/* Ground deflection indicator — downward arrows under elephants */}
      {visible > 0 && ramp > 0.15 && !isSafe && (
        <g opacity={0.7}>
          {Array.from({ length: Math.min(visible, 6) }).map((_, i) => {
            const ax = center.x + (i - (Math.min(visible, 6) - 1) / 2) * 28;
            const ay = center.y + 4;
            return (
              <g key={`defl-${i}`}>
                <line x1={ax} y1={ay} x2={ax} y2={ay + arrowScale}
                  stroke="#78350f" strokeWidth={2.5} markerEnd="url(#arrow-stomp)"
                  strokeLinecap="round" />
              </g>
            );
          })}
          <defs>
            <marker id="arrow-stomp" markerWidth="5" markerHeight="4" refX="5" refY="2" orient="auto">
              <polygon points="0 0, 5 2, 0 4" fill="#78350f" />
            </marker>
          </defs>
          <text x={center.x} y={center.y + arrowScale + 18}
            fontSize="8" textAnchor="middle" fill="#78350f" fontWeight="bold">
            ↓ {totalLoadKN.toFixed(0)} kN
          </text>
        </g>
      )}

      {/* Elephants — each arrives one at a time (staged entrance), slides off when safe */}
      {/* Elephant i is placed when magnitude >= i + 0.5, matching the solver's round() guard */}
      {Array.from({ length: Math.min(Math.ceil(actor.magnitude + 0.5), 8) }, (_, i) => {
        if (actor.magnitude < i + 0.5) return null; // not arrived yet
        const ex = center.x + (i - (visible - 1) / 2) * 28;
        const ey = center.y - 12;
        const elWalkT = walkT + i * (Math.PI / 3);
        // Newest elephant (just crossed threshold) gets arrival animation
        const isNewest = (i === visible - 1) &&
          actor.magnitude >= i + 0.5 && actor.magnitude < i + 1.5;
        // 'failed' phase: tower collapses — elephants scramble off (child-safe cushion exit)
        // 'safe' phase: tower survives — elephants depart calmly (departure slide)
        const isFailed = simPhase === 'failed';
        const slideCls = ((isFailed || isSafe) && !reducedMotion) ? 'elephant-cushion-slide' : undefined;
        const arriveCls = (!isFailed && !isSafe && isNewest && !reducedMotion) ? 'elephant-arrive' : undefined;
        return (
          <g key={`el-${i}-${visible}`} className={slideCls ?? arriveCls}>
            <g transform={`translate(${ex},${ey})`}>
              <SvgElephant walkT={elWalkT} isNew={i === visible - 1} reducedMotion={reducedMotion} />
            </g>
          </g>
        );
      })}

      {visible > 0 && !isSafe && (
        <text x={center.x} y={center.y - 42}
          fontSize="10" textAnchor="middle" fill="#1e3a5f" fontWeight="bold">
          {visible}×{wKN}kN = {(visible * wKN).toFixed(0)}kN
        </text>
      )}
    </g>
  );
}

// ─── SVG: Lightning bolt (staged cloud → bolt → flash → badge) ───────────────
function LightningBolt({ actor, state, ramp, simTime }: {
  actor: LoadActorState; state: TowerState; ramp: number; simTime: number;
}) {
  if (!actor.active || ramp < 0.08) return null;
  const active = state.members.filter(m => m.active && !m.isGhost);
  const idx = Math.floor(actor.params?.targetMemberIndex ?? 0);
  const target = active[Math.max(0, Math.min(idx, active.length - 1))];
  if (!target) return null;
  const nA = state.nodes.find(n => n.id === target.nodeAId);
  const nB = state.nodes.find(n => n.id === target.nodeBId);
  if (!nA || !nB) return null;
  const sA = modelToSVG(nA.pos), sB = modelToSVG(nB.pos);
  const mx = (sA.x + sB.x) / 2, my = (sA.y + sB.y) / 2;
  const blink = (Math.floor(simTime * 4) % 2 === 0);
  const dmg = Math.round((actor.params?.damageFraction ?? 0.5) * 100);

  // Stage 1 (ramp 0.08–0.32): cloud gathers — ellipses scale in
  const cloudScale = ramp < 0.32 ? Math.min(1, (ramp - 0.08) / 0.24) : 1;
  // Stage 2 (ramp 0.32–0.58): bolt draws down — use strokeDashoffset
  const showBolt = ramp >= 0.32;
  const boltProgress = ramp < 0.58 ? Math.min(1, (ramp - 0.32) / 0.26) : 1;
  // Stage 3 (ramp 0.58–0.76): member flash
  const showFlash = ramp >= 0.58;
  // Stage 4 (ramp 0.76+): strength-reduction badge
  const showBadge = ramp >= 0.76;

  // Total bolt path length (approximate for dasharray)
  const boltLen = Math.abs(my - 46) + 20;
  const boltDash = boltProgress * boltLen;

  return (
    <g>
      {/* Stage 1: Cloud (grows in) */}
      <g transform={`scale(${cloudScale})`} style={{ transformOrigin: `${mx}px 33px` }}>
        <ellipse cx={mx}      cy={30} rx={32} ry={17} fill="#374151" opacity={0.92} />
        <ellipse cx={mx - 20} cy={37} rx={20} ry={13} fill="#4b5563" />
        <ellipse cx={mx + 20} cy={37} rx={20} ry={13} fill="#4b5563" />
        {/* Lightning symbol on cloud */}
        <text x={mx} y={35} fontSize="11" textAnchor="middle" fill="#fef08a" fontWeight="bold"
          opacity={cloudScale}>⛈</text>
      </g>

      {/* Stage 2: Bolt path draws down */}
      {showBolt && (
        <polyline
          points={`${mx},46 ${mx - 9},${my - 22} ${mx + 7},${my - 22} ${mx},${my}`}
          stroke="#fef08a" strokeWidth={blink ? 3.5 : 2} fill="none" strokeLinejoin="round"
          strokeDasharray={`${boltLen}`}
          strokeDashoffset={`${boltLen - boltDash}`}
          opacity={0.92}
        />
      )}

      {/* Stage 3: Target member flashes */}
      {showFlash && (
        <line x1={sA.x} y1={sA.y} x2={sB.x} y2={sB.y}
          stroke="#fef08a" strokeWidth={blink ? 7 : 3} opacity={blink ? 0.95 : 0.45}
          strokeLinecap="round" />
      )}

      {/* Stage 4: Strength-reduction badge */}
      {showBadge && (
        <g>
          <rect x={mx - 48} y={my + 9} width={96} height={17} rx={5}
            fill="#7f1d1d" opacity={0.88} />
          <text x={mx} y={my + 20} fontSize="9.5" textAnchor="middle"
            fill="#fca5a5" fontWeight="bold">
            -{dmg}% strength (educational model)
          </text>
        </g>
      )}
    </g>
  );
}

// ─── SVG: Earthquake shake ────────────────────────────────────────────────────
// EarthquakeShake — receives pre-scaled actor from displayActors so amplitude/gating
// uses the scaled magnitude (which is 0 after durationFrac expires, stopping the shake).
// rawRamp is only used for the aftershock phase trigger (independent of actor duration).
function EarthquakeShake({ actor, simTime, rawRamp, children }: {
  actor: LoadActorState | undefined; simTime: number; rawRamp: number; children: ReactNode;
}) {
  // Gate: no active scaled actor, or scaled magnitude already zeroed by durationFrac
  if (!actor?.active || actor.magnitude <= 0) return <>{children}</>;
  // Scale amplitude by the ramp-based envelope (builds → eases → aftershock)
  const baseAmp = Math.min(7, (actor.magnitude - 4) * 1.6);
  const envelope = earthquakeEnvelope(rawRamp);
  const amp = baseAmp * envelope;
  // Primary horizontal shake at 10 Hz; secondary vertical at 7 Hz
  const shakeX = Math.sin(simTime * 10) * amp;
  const shakeY = Math.cos(simTime * 7)  * amp * 0.38;
  // Aftershock: extra jitter at high frequency when rawRamp ≥ 0.90
  const afterX = rawRamp >= 0.90 ? Math.sin(simTime * 18) * baseAmp * 0.3 : 0;
  return <g transform={`translate(${shakeX + afterX},${shakeY})`}>{children}</g>;
}

// ─── SVG: Wolf sprite ─────────────────────────────────────────────────────────
// Drawn at local origin (0,0) = body centre facing RIGHT.
// Parent <g> handles position & horizontal flip.
function SvgWolfBody({ phase, simTime, isGusting, isHowling, reducedMotion, soundEnabled }: {
  phase: AnimPhase; simTime: number; isGusting: boolean; isHowling: boolean;
  reducedMotion: boolean; soundEnabled: boolean;
}) {
  const walkT = reducedMotion ? 0 : simTime * 8;
  const swing = Math.sin(walkT);
  const bob   = reducedMotion ? 0 : Math.abs(Math.sin(walkT)) * 1.5;

  // Cheek inflation: 'preparing' → max; 'acting' → deflated (blown out)
  const cheekRx = phase === 'preparing' ? 7 : phase === 'acting' ? 3 : 5;
  const cheekRy = phase === 'preparing' ? 5 : phase === 'acting' ? 2.5 : 4;
  const cheekCls = (phase === 'preparing' && !reducedMotion) ? 'wolf-cheek-puff' : undefined;

  // Mouth open when blowing
  const mouthOpen = phase === 'acting';

  // Leg swing during approach
  const lFrontLift = (phase === 'approaching' && !reducedMotion) ? swing * 5 : 0;
  const rFrontLift = (phase === 'approaching' && !reducedMotion) ? -swing * 5 : 0;

  // Candy-wrapper debris particles — colourful parallelograms blown by the gust
  const WRAPPER_COLORS = ['#FF6B9D', '#FFE033', '#F97316', '#A855F7', '#22C55E', '#38BDF8'];
  const gustParticles = (phase === 'acting' && !reducedMotion)
    ? [0, 1, 2, 3, 4, 5].map(i => {
        const t = ((simTime * 1.5 + i * 0.19) % 1);
        const spin = (simTime * 4 + i * 72) * (Math.PI / 180);
        return {
          px:  22 + t * 60,
          py: -22 + Math.sin(simTime * 4.5 + i * 1.3) * 7,
          opacity: Math.max(0, 1 - t * 1.1),
          spin,
          color: WRAPPER_COLORS[i % WRAPPER_COLORS.length],
          w: 7 + t * 4,
          h: 3.5,
        };
      })
    : [];

  return (
    <g transform={`translate(0,${-bob})`}>
      {/* Tail */}
      <path d="M -12 -8 Q -24 -20 -20 -30"
        fill="none" stroke="#8B8B8B" strokeWidth={4} strokeLinecap="round" />
      <circle cx={-20} cy={-30} r={4} fill="#D8D8D8" />

      {/* Body */}
      <ellipse cx={0} cy={-10} rx={13} ry={9} fill="#8B8B8B" />

      {/* Legs */}
      <rect x={-10} y={-2 + lFrontLift} width={5} height={12} rx={2} fill="#767676" />
      <rect x={-2}  y={-2 + rFrontLift} width={5} height={12} rx={2} fill="#767676" />
      <rect x={5}   y={-2}  width={5} height={12} rx={2} fill="#767676" />

      {/* Neck */}
      <ellipse cx={9} cy={-17} rx={6} ry={7} fill="#9A9A9A" />

      {/* Head */}
      <circle cx={10} cy={-24} r={11} fill="#A0A0A0" />

      {/* Ears (pointed) */}
      <polygon points="-1,-24 2,-38 8,-26" fill="#8B8B8B" />
      <polygon points="3,-25  6,-39 12,-27" fill="#8B8B8B" />
      <polygon points="0,-25  3,-36  7,-27" fill="#C8A090" />

      {/* Snout */}
      <ellipse cx={19} cy={-22} rx={8} ry={5.5} fill="#C8B090" />
      {/* Nose */}
      <ellipse cx={26} cy={-22} rx={2.5} ry={2}  fill="#222" />
      {/* Nose shine */}
      <circle  cx={25} cy={-23} r={0.8} fill="white" opacity={0.7} />

      {/* Cheeks (inflate when puffing) */}
      <ellipse cx={8}  cy={-20} rx={cheekRx} ry={cheekRy}
        fill="#F0D0B0" opacity={0.85}
        className={cheekCls} style={cheekCls ? undefined : undefined} />
      <ellipse cx={18} cy={-20} rx={cheekRx} ry={cheekRy}
        fill="#F0D0B0" opacity={0.85}
        className={cheekCls} />

      {/* Eyes */}
      <circle cx={6}  cy={-27} r={2.2} fill="#222" />
      <circle cx={14} cy={-27} r={2.2} fill="#222" />
      <circle cx={6.7}  cy={-27.7} r={0.8} fill="white" />
      <circle cx={14.7} cy={-27.7} r={0.8} fill="white" />

      {/* Mouth */}
      {mouthOpen ? (
        <ellipse cx={22} cy={-19} rx={3.5} ry={2.5} fill="#5a2a2a" />
      ) : (
        <path d="M 16 -18 Q 20 -16 24 -18"
          stroke="#5a2a2a" strokeWidth={1.2} fill="none" strokeLinecap="round" />
      )}

      {/* Candy-wrapper debris particles — colourful twisting wrappers */}
      {gustParticles.map((p, i) => (
        <g key={i}
          transform={`translate(${p.px},${p.py}) rotate(${p.spin * 57.3})`}
          opacity={p.opacity}>
          {/* Wrapper body */}
          <rect x={-p.w / 2} y={-p.h / 2} width={p.w} height={p.h}
            rx={1.5} fill={p.color} />
          {/* Twist tails on each end */}
          <path d={`M ${-p.w / 2} 0 Q ${-p.w / 2 - 3} ${-p.h} ${-p.w / 2 - 5} 0`}
            fill={p.color} opacity={0.7} />
          <path d={`M ${p.w / 2} 0 Q ${p.w / 2 + 3} ${p.h} ${p.w / 2 + 5} 0`}
            fill={p.color} opacity={0.7} />
        </g>
      ))}

      {/* Howl indicator — musical note above head when safe; suppressed when muted */}
      {isHowling && !reducedMotion && soundEnabled && (
        <g className="wolf-howl">
          <text x={10} y={-44} fontSize="13" textAnchor="middle" opacity={0.85}>🎵</text>
        </g>
      )}
    </g>
  );
}

export function WolfSprite({ actor, simTime, ramp, simPhase, reducedMotion, soundEnabled }: {
  actor: LoadActorState; simTime: number; ramp: number;
  simPhase: SimPhase; reducedMotion: boolean; soundEnabled: boolean;
}) {
  if (!actor.active) return null;
  const phase = actorPhase(ramp, ramp > 0);
  const isRight = (actor.params?.direction ?? 1) > 0;
  const isGusting = (actor.params?.gusting ?? 0) > 0;
  const isHowling = simPhase === 'safe';

  // Walk bob on approach
  const walkBob = (phase === 'approaching' && !reducedMotion)
    ? Math.sin(simTime * 4) * 3 : 0;
  const x = isRight
    ? 30 + walkBob
    : CANVAS_W - 30 - walkBob;
  const y = GROUND_SVG_Y;   // feet on the ground line

  // Gust-flicker opacity; steady when howling
  const gustAlpha = (!isHowling && isGusting && phase === 'acting')
    ? 0.5 + 0.5 * Math.abs(Math.sin(simTime * 4)) : 1;

  return (
    <g opacity={gustAlpha}
      transform={`translate(${x},${y}) scale(${isRight ? 1 : -1},1)`}>
      <SvgWolfBody phase={isHowling ? 'reacting' : phase}
        simTime={simTime} isGusting={isGusting} isHowling={isHowling}
        reducedMotion={reducedMotion} soundEnabled={soundEnabled} />
      {/* Speed label */}
      <text x={0} y={14} fontSize="8" textAnchor="middle" fill="#6b21a8"
        transform={`scale(${isRight ? 1 : -1},1)`}>
        {actor.magnitude}m/s
      </text>
    </g>
  );
}

// ─── SVG: Monkey body ─────────────────────────────────────────────────────────
// Local origin (0,0) = foot level, facing RIGHT by default.
// Parent flips with scale(-1,1) when monkey is on the right side.
function SvgMonkeyBody({ phase, simPhase, simTime, ramp, isCollapsed, reducedMotion }: {
  phase: AnimPhase; simPhase: SimPhase; simTime: number; ramp: number;
  isCollapsed: boolean; reducedMotion: boolean;
}) {
  const isWalking    = phase === 'approaching' && !reducedMotion;
  const isScratch    = phase === 'preparing';      // scratching head, eyeing the tower
  const isPushing    = phase === 'acting';
  // Monkey is an adversary: it WANTS the tower to fall.
  // → Surprised (upset) when tower survives (safe), celebrates when tower collapses (failed).
  const isSurprised   = simPhase === 'safe'   && !isCollapsed;
  const isCelebrating = simPhase === 'failed' && !reducedMotion && !isCollapsed;

  const walkT = reducedMotion ? 0 : simTime * 9;
  const swing = isWalking ? Math.sin(walkT) : 0;
  const bob   = isWalking ? Math.abs(Math.sin(walkT)) * 2 : 0;

  // Push force scales with ramp: arm extends further at high ramp (push harder)
  const pushExtend = isPushing ? Math.min(1, (ramp - 0.4) / 0.55) : 0;

  // Arm tip positions
  let lArmX: number, lArmY: number, rArmX: number, rArmY: number;
  if (isCelebrating) {
    lArmX = -8;  lArmY = -40;
    rArmX = 8;   rArmY = -40;
  } else if (isSurprised || isCollapsed) {
    lArmX = -22; lArmY = -22;
    rArmX = 20;  rArmY = -20;
  } else if (isScratch) {
    // Left arm raised — scratching head while studying the story
    const scratchT = simTime * 5;
    lArmX = -6 + Math.sin(scratchT) * 2;
    lArmY = -36 + Math.cos(scratchT * 1.3) * 2;
    rArmX = 12;  rArmY = -18;
  } else if (isPushing) {
    // Right arm reaches toward tower — extends further as ramp increases
    lArmX = -16 - pushExtend * 4;  lArmY = -19 + pushExtend * 2;
    rArmX = 20  + pushExtend * 8;  rArmY = -22 - pushExtend * 3;
  } else {
    lArmX = -14 + swing * 9;   lArmY = -20 - Math.abs(swing) * 5;
    rArmX =  14 - swing * 9;   rArmY = -20 - Math.abs(swing) * 5;
  }

  // Leg tip positions — feet spread wide when pushing (planted)
  const footSpread = isPushing ? pushExtend * 4 : 0;
  const lLegX = isWalking ? -4 + swing * 7 : -4 - footSpread;
  const rLegX = isWalking ?  4 - swing * 7 :  4 + footSpread;
  const lLegY = isWalking ? 8 - Math.abs(swing) * 3 : 8;
  const rLegY = isWalking ? 8 + Math.abs(swing) * 3 : 8;

  // Body lean: increases with ramp during pushing (leans harder into push)
  const bodyLean = isPushing ? -8 - pushExtend * 8 : isSurprised || isCollapsed ? 14 : 0;

  const celebCls = isCelebrating ? 'monkey-celebrate' : undefined;
  const tumbleCls = isCollapsed && !reducedMotion ? 'monkey-tumble' : undefined;

  // Outer <g> carries the CSS animation class (no SVG transform so CSS doesn't conflict).
  // Inner <g> carries the bob translation — these must live on separate elements.
  return (
    <g className={tumbleCls ?? celebCls}
       style={{ transformBox: 'fill-box', transformOrigin: 'center center' }}>
    <g transform={`translate(0,${-bob})`}>
      {/* Tail (behind body) */}
      <path d="M 8 -7 Q 22 -14 20 -28"
        fill="none" stroke="#7B4F2A" strokeWidth={3} strokeLinecap="round" />

      {/* Body + belly */}
      <g transform={`rotate(${bodyLean})`} style={{ transformOrigin: '0px -12px' }}>
        <ellipse cx={0} cy={-12} rx={9} ry={11} fill="#7B4F2A" />
        <ellipse cx={0} cy={-11} rx={6} ry={7}  fill="#BF8A5E" />
      </g>

      {/* Left arm */}
      <line x1={-9} y1={-18} x2={lArmX} y2={lArmY}
        stroke="#7B4F2A" strokeWidth={4} strokeLinecap="round" />
      <circle cx={lArmX} cy={lArmY} r={2.8} fill="#7B4F2A" />

      {/* Right arm */}
      <line x1={9} y1={-18} x2={rArmX} y2={rArmY}
        stroke="#7B4F2A" strokeWidth={4} strokeLinecap="round" />
      <circle cx={rArmX} cy={rArmY} r={2.8} fill="#7B4F2A" />

      {/* Legs */}
      <line x1={-4} y1={-2} x2={lLegX} y2={lLegY}
        stroke="#7B4F2A" strokeWidth={5} strokeLinecap="round" />
      <line x1={4}  y1={-2} x2={rLegX} y2={rLegY}
        stroke="#7B4F2A" strokeWidth={5} strokeLinecap="round" />

      {/* Ears */}
      <circle cx={-10} cy={-28} r={5}   fill="#7B4F2A" />
      <circle cx={-10} cy={-28} r={3.2} fill="#C8956C" />
      <circle cx={10}  cy={-28} r={5}   fill="#7B4F2A" />
      <circle cx={10}  cy={-28} r={3.2} fill="#C8956C" />

      {/* Head — tilts up slightly when scratching */}
      <g transform={isScratch ? 'rotate(-12, 0, -28)' : 'rotate(0)'}>
        <circle cx={0} cy={-28} r={10} fill="#A07840" />
        <ellipse cx={0} cy={-25} rx={6} ry={5} fill="#C8956C" />
        <circle cx={-3} cy={-30} r={2.2} fill="#111" />
        <circle cx={3}  cy={-30} r={2.2} fill="#111" />
        <circle cx={-2.3} cy={-30.6} r={0.8} fill="white" />
        <circle cx={3.7}  cy={-30.6} r={0.8} fill="white" />
        {isSurprised || isCollapsed ? (
          <ellipse cx={0} cy={-23} rx={2.5} ry={3.5} fill="#222" />
        ) : isCelebrating ? (
          <path d="M -4 -22 Q 0 -18 4 -22"
            stroke="#222" strokeWidth={1.5} fill="none" strokeLinecap="round" />
        ) : (
          <path d="M -3 -23 Q 0 -20.5 3 -23"
            stroke="#222" strokeWidth={1.2} fill="none" strokeLinecap="round" />
        )}
      </g>

      {/* Force label — shows increasing kN as ramp rises */}
      {isPushing && pushExtend > 0.3 && (
        <text x={28 + pushExtend * 6} y={-26} fontSize="7" fill="#c2410c" fontWeight="bold"
          textAnchor="start">
          {(pushExtend * 100).toFixed(0)}%💪
        </text>
      )}
    </g>
    </g>
  );
}

// ─── SVG: Monkey sprite ───────────────────────────────────────────────────────
function MonkeySprite({ actor, state, simTime, ramp, simPhase, isCollapsed, reducedMotion }: {
  actor: LoadActorState; state: TowerState; simTime: number; ramp: number;
  simPhase: SimPhase; isCollapsed: boolean; reducedMotion: boolean;
}) {
  if (!actor.active) return null;
  const sup = new Set(state.supports.map(s => s.nodeId));
  const free = state.nodes.filter(n => !sup.has(n.id));
  const atStory = free.filter(n => Math.abs(n.pos.y - actor.targetStory) < 0.8);
  const targets = atStory.length > 0 ? atStory : free;
  if (targets.length === 0) return null;

  // isRight=true → monkey on the right side, faces left (will flip horizontally)
  const isRight = (actor.params?.direction ?? 1) < 0;
  const edge = isRight
    ? targets.reduce((a, b) => a.pos.x >= b.pos.x ? a : b)
    : targets.reduce((a, b) => a.pos.x <= b.pos.x ? a : b);
  const ePos = modelToSVG(edge.pos);
  const phase = actorPhase(ramp, ramp > 0);

  const walkOffset = phase === 'approaching'
    ? (isRight ? 80 : -80) * (1 - ramp / 0.15)
    : phase === 'preparing' ? (isRight ? 36 : -36) : (isRight ? 30 : -30);
  const walkBob = (!reducedMotion && phase === 'approaching')
    ? Math.sin(simTime * 5) * 3 : 0;
  const x = ePos.x + walkOffset + walkBob;
  const y = ePos.y;   // feet at the floor node level

  // Growing orange force arrow from monkey to tower when acting
  const arrowLen  = Math.min(Math.abs(walkOffset) - 4, 50) * ramp;
  const arrowX2   = isRight ? x + arrowLen : x - arrowLen;

  return (
    <g>
      {/* Force arrow grows with ramp */}
      {phase === 'acting' && (
        <g>
          <line x1={x} y1={y - 12} x2={arrowX2} y2={y - 12}
            stroke="#f97316" strokeWidth={2.5 + ramp * 2}
            strokeDasharray={`${5 + ramp * 4},3`} strokeLinecap="round"
            markerEnd="url(#arrow-force)" />
          <text x={(x + ePos.x) / 2} y={y - 20}
            fontSize="9" textAnchor="middle" fill="#c2410c" fontWeight="bold">
            {(actor.magnitude / 1000).toFixed(1)} kN
          </text>
        </g>
      )}

      {/* Monkey character — flip horizontally when on the right */}
      <g transform={`translate(${x},${y}) scale(${isRight ? -1 : 1},1)`}>
        <SvgMonkeyBody
          phase={phase} simPhase={simPhase}
          simTime={simTime} ramp={ramp}
          isCollapsed={isCollapsed}
          reducedMotion={reducedMotion}
        />
      </g>
    </g>
  );
}

// ─── Actor control panel ──────────────────────────────────────────────────────
function ActorControlPanel({
  actor, storyLevels, memberCount, onUpdate,
}: {
  actor: LoadActorState; storyLevels: number[]; memberCount: number;
  onUpdate: (kind: string, patch: Partial<LoadActorState>) => void;
}) {
  const meta = ACTOR_META[actor.kind];
  if (!meta) return null;
  const setParam = (key: string, value: number) =>
    onUpdate(actor.kind, { params: { ...actor.params, [key]: value } });
  const floorOpts = [
    { label: 'Roof', value: -1 },
    ...storyLevels.map(y => ({ label: `Floor y=${y.toFixed(1)}m`, value: y })),
  ];

  return (
    <div className="ml-7 mt-0.5 flex flex-col gap-1 text-xs">
      {/* Magnitude */}
      <div className="flex items-center gap-1">
        <span className="text-gray-400 w-14 shrink-0">
          {actor.kind === 'elephant' ? 'Count' : actor.kind === 'banana' ? 'Bundles' :
           actor.kind === 'wolf' ? 'Wind' : actor.kind === 'lightning' ? 'Damage' :
           actor.kind === 'earthquake' ? 'Magnitude' : 'Force'}
        </span>
        {(actor.kind === 'elephant' || actor.kind === 'banana') ? (
          <div className="flex items-center gap-1">
            <button
              aria-label={`Decrease ${actor.kind === 'elephant' ? 'elephant count' : 'bundle count'}`}
              className="w-5 h-5 rounded bg-gray-200 text-gray-700 font-bold leading-none flex items-center justify-center hover:bg-gray-300"
              onClick={() => onUpdate(actor.kind, { magnitude: Math.max(meta.min, actor.magnitude - meta.step) })}>
              -
            </button>
            <span className="w-6 text-center font-bold">{Math.round(actor.magnitude)}</span>
            <button
              aria-label={`Increase ${actor.kind === 'elephant' ? 'elephant count' : 'bundle count'}`}
              className="w-5 h-5 rounded bg-gray-200 text-gray-700 font-bold leading-none flex items-center justify-center hover:bg-gray-300"
              onClick={() => onUpdate(actor.kind, { magnitude: Math.min(meta.max, actor.magnitude + meta.step) })}>
              +
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-1 flex-1">
            <input type="range" min={meta.min} max={meta.max} step={meta.step}
              aria-label={`${actor.kind} ${actor.kind === 'wolf' ? 'wind speed' : actor.kind === 'lightning' ? 'damage fraction' : actor.kind === 'earthquake' ? 'magnitude' : 'force'} value`}
              value={actor.magnitude}
              onChange={e => onUpdate(actor.kind, { magnitude: Number(e.target.value) })}
              className="flex-1 accent-primary h-1.5" />
            <span className="text-gray-500 whitespace-nowrap w-14 text-right">
              {actor.kind === 'lightning'
                ? `${Math.round((actor.params?.damageFraction ?? 0.5) * 100)}%`
                : `${actor.magnitude}${meta.unit}`}
            </span>
          </div>
        )}
      </div>

      {/* Monkey controls */}
      {actor.kind === 'monkey' && (
        <>
          <div className="flex items-center gap-1">
            <span className="text-gray-400 w-14 shrink-0">Story</span>
            <select value={actor.targetStory}
              onChange={e => onUpdate(actor.kind, { targetStory: Number(e.target.value) })}
              className="text-xs border rounded px-1 py-0.5 flex-1">
              {storyLevels.map(y => <option key={y} value={y}>y={y.toFixed(1)}m</option>)}
            </select>
          </div>
          <div className="flex items-center gap-1">
            <span className="text-gray-400 w-14 shrink-0">Direction</span>
            <div className="flex gap-1">
              {([1, -1] as const).map(d => (
                <button key={d} onClick={() => setParam('direction', d)}
                  className={`px-2 py-0.5 rounded text-xs font-semibold transition ${
                    (actor.params?.direction ?? 1) === d ? 'bg-primary text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}>
                  {d === 1 ? '→ Right' : '← Left'}
                </button>
              ))}
            </div>
          </div>
          {/* Push speed: rampRate scales how fast force builds — wired to buildScaledActors */}
          <div className="flex items-center gap-1">
            <span className="text-gray-400 w-14 shrink-0">Push speed</span>
            <div className="flex gap-1">
              {([0.5, 1, 2] as const).map(r => (
                <button key={r} onClick={() => setParam('rampRate', r)}
                  className={`px-2 py-0.5 rounded text-xs font-semibold transition ${
                    (actor.params?.rampRate ?? 1) === r ? 'bg-primary text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}>
                  {r === 0.5 ? 'Slow' : r === 1 ? 'Normal' : 'Fast'}
                </button>
              ))}
            </div>
          </div>
          {/* Duration: fraction of simulation the monkey stays active */}
          <div className="flex items-center gap-1">
            <span className="text-gray-400 w-14 shrink-0">Duration</span>
            <input type="range" min={0.1} max={1} step={0.1}
              aria-label="Monkey push duration as fraction of simulation"
              value={actor.params?.durationFrac ?? 1}
              onChange={e => setParam('durationFrac', Number(e.target.value))}
              className="flex-1 accent-primary h-1.5" />
            <span className="text-gray-500 w-10 text-right">
              {Math.round((actor.params?.durationFrac ?? 1) * 100)}%
            </span>
          </div>
        </>
      )}

      {/* Wolf controls */}
      {actor.kind === 'wolf' && (
        <>
          <div className="flex items-center gap-1">
            <span className="text-gray-400 w-14 shrink-0">Direction</span>
            <div className="flex gap-1">
              {([1, -1] as const).map(d => (
                <button key={d} onClick={() => setParam('direction', d)}
                  className={`px-2 py-0.5 rounded text-xs font-semibold transition ${
                    (actor.params?.direction ?? 1) === d ? 'bg-primary text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}>
                  {d === 1 ? '→ L-R' : '← R-L'}
                </button>
              ))}
            </div>
          </div>
          <div className="flex items-center gap-1">
            <span className="text-gray-400 w-14 shrink-0">Pattern</span>
            <div className="flex gap-1">
              {[0, 1].map(g => (
                <button key={g} onClick={() => setParam('gusting', g)}
                  className={`px-2 py-0.5 rounded text-xs font-semibold transition ${
                    (actor.params?.gusting ?? 0) === g ? 'bg-primary text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}>
                  {g === 0 ? 'Steady' : 'Gusting'}
                </button>
              ))}
            </div>
          </div>
          {/* Gust frequency — only shown in Gusting mode; directly affects solver magnitude oscillation */}
          {(actor.params?.gusting ?? 0) === 1 && (
            <div className="flex items-center gap-1">
              <span className="text-gray-400 w-14 shrink-0">Gust Hz</span>
              <input type="range" min={0.25} max={3} step={0.25}
                aria-label="Wolf gust frequency in Hz"
                value={actor.params?.gustFreq ?? 1.0}
                onChange={e => setParam('gustFreq', Number(e.target.value))}
                className="flex-1 accent-primary h-1.5" />
              <span className="text-gray-500 w-10 text-right">
                {(actor.params?.gustFreq ?? 1.0).toFixed(2)}Hz
              </span>
            </div>
          )}
          {/* Duration: fraction of simulation the wolf blows */}
          <div className="flex items-center gap-1">
            <span className="text-gray-400 w-14 shrink-0">Duration</span>
            <input type="range" min={0.1} max={1} step={0.1}
              aria-label="Wolf blow duration as fraction of simulation"
              value={actor.params?.durationFrac ?? 1}
              onChange={e => setParam('durationFrac', Number(e.target.value))}
              className="flex-1 accent-primary h-1.5" />
            <span className="text-gray-500 w-10 text-right">
              {Math.round((actor.params?.durationFrac ?? 1) * 100)}%
            </span>
          </div>
        </>
      )}

      {/* Elephant controls */}
      {actor.kind === 'elephant' && (
        <>
          <div className="flex items-center gap-1">
            <span className="text-gray-400 w-14 shrink-0">Mass</span>
            <div className="flex flex-col gap-0.5 flex-1">
              {MASS_LABELS.map((label, i) => (
                <button key={i}
                  onClick={() => { const { customWeightKN: _cwk, ...rest } = actor.params ?? {}; onUpdate(actor.kind, { params: { ...rest, massPreset: i } }); }}
                  className={`px-2 py-0.5 rounded text-xs font-semibold transition text-left ${
                    actor.params?.customWeightKN === undefined && Math.round(actor.params?.massPreset ?? 1) === i
                      ? 'bg-primary text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}>
                  {label}
                </button>
              ))}
            </div>
          </div>
          {/* Custom weight: overrides preset — directly wired to solver load */}
          <div className="flex items-center gap-1">
            <span className="text-gray-400 w-14 shrink-0">Custom kN</span>
            <input type="range" min={5} max={300} step={5}
              aria-label="Custom elephant weight in kilonewtons"
              value={actor.params?.customWeightKN ?? [25, 50, 100][Math.round(actor.params?.massPreset ?? 1)]}
              onChange={e => setParam('customWeightKN', Number(e.target.value))}
              className="flex-1 accent-primary h-1.5" />
            <span className="text-gray-500 w-12 text-right">
              {actor.params?.customWeightKN !== undefined
                ? `${actor.params.customWeightKN}kN`
                : [25, 50, 100][Math.round(actor.params?.massPreset ?? 1)] + 'kN'}
            </span>
          </div>
          <div className="flex items-center gap-1">
            <span className="text-gray-400 w-14 shrink-0">Floor</span>
            <select value={actor.params?.floor ?? -1}
              onChange={e => setParam('floor', Number(e.target.value))}
              className="text-xs border rounded px-1 py-0.5 flex-1">
              {floorOpts.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </div>
        </>
      )}

      {/* Banana controls */}
      {actor.kind === 'banana' && (
        <>
          <div className="flex items-center gap-1">
            <span className="text-gray-400 w-14 shrink-0">Floor</span>
            <select value={actor.params?.floor ?? -1}
              onChange={e => setParam('floor', Number(e.target.value))}
              className="text-xs border rounded px-1 py-0.5 flex-1">
              {floorOpts.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </div>
          {/* Stacking speed: rampRate scales how fast bundles appear and load builds */}
          <div className="flex items-center gap-1">
            <span className="text-gray-400 w-14 shrink-0">Stack speed</span>
            <div className="flex gap-1">
              {([0.5, 1, 2] as const).map(r => (
                <button key={r} onClick={() => setParam('rampRate', r)}
                  className={`px-2 py-0.5 rounded text-xs font-semibold transition ${
                    (actor.params?.rampRate ?? 1) === r ? 'bg-primary text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}>
                  {r === 0.5 ? 'Slow' : r === 1 ? 'Normal' : 'Fast'}
                </button>
              ))}
            </div>
          </div>
          {/* Bundle weight: heavier bundles increase vertical load per bundle — wired to solver */}
          <div className="flex items-center gap-1">
            <span className="text-gray-400 w-14 shrink-0">kg/bundle</span>
            <input type="range" min={50} max={500} step={50}
              aria-label="Banana bundle weight in kilograms"
              value={(actor.params?.bundleWeightN ?? 1_500) / 10}
              onChange={e => setParam('bundleWeightN', Number(e.target.value) * 10)}
              className="flex-1 accent-primary h-1.5" />
            <span className="text-gray-500 w-12 text-right">
              {Math.round((actor.params?.bundleWeightN ?? 1_500) / 10)}kg
            </span>
          </div>
        </>
      )}

      {/* Earthquake controls */}
      {actor.kind === 'earthquake' && (
        <>
          <div className="flex items-center gap-1">
            <span className="text-gray-400 w-14 shrink-0">Distance</span>
            <input type="range" min={5} max={500} step={5}
              aria-label="Earthquake epicentre distance in kilometres"
              value={actor.params?.distanceKm ?? 20}
              onChange={e => setParam('distanceKm', Number(e.target.value))}
              className="flex-1 accent-primary h-1.5" />
            <span className="text-gray-500 w-12 text-right">{actor.params?.distanceKm ?? 20}km</span>
          </div>
          <div className="flex items-center gap-1">
            <span className="text-gray-400 w-14 shrink-0">Ground</span>
            <div className="flex flex-col gap-0.5 flex-1">
              {SOIL_LABELS.map((label, i) => (
                <button key={i} onClick={() => setParam('soilType', i)}
                  className={`px-2 py-0.5 rounded text-xs font-semibold transition text-left ${
                    Math.round(actor.params?.soilType ?? 1) === i ? 'bg-primary text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}>
                  {label}
                </button>
              ))}
            </div>
          </div>
          <div className="flex items-center gap-1">
            <span className="text-gray-400 w-14 shrink-0">Shaking</span>
            <div className="flex gap-1">
              {([1, -1] as const).map(d => (
                <button key={d} onClick={() => setParam('direction', d)}
                  className={`px-2 py-0.5 rounded text-xs font-semibold transition ${
                    (actor.params?.direction ?? 1) === d ? 'bg-primary text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}>
                  {d === 1 ? '→ Right' : '← Left'}
                </button>
              ))}
            </div>
          </div>
          {/* Duration: fraction of simulation during which earthquake forces are applied */}
          <div className="flex items-center gap-1">
            <span className="text-gray-400 w-14 shrink-0">Duration</span>
            <input type="range" min={0.1} max={1} step={0.1}
              aria-label="Earthquake duration as fraction of simulation"
              value={actor.params?.durationFrac ?? 1}
              onChange={e => setParam('durationFrac', Number(e.target.value))}
              className="flex-1 accent-primary h-1.5" />
            <span className="text-gray-500 w-10 text-right">
              {Math.round((actor.params?.durationFrac ?? 1) * 100)}%
            </span>
          </div>
        </>
      )}

      {/* Roof Gust controls */}
      {actor.kind === 'wind-roof' && (
        <>
          <div className="flex items-center gap-1">
            <span className="text-gray-400 w-14 shrink-0">Direction</span>
            <div className="flex gap-1">
              {([1, -1] as const).map(d => (
                <button key={d} onClick={() => setParam('direction', d)}
                  className={`px-2 py-0.5 rounded text-xs font-semibold transition ${
                    (actor.params?.direction ?? 1) === d ? 'bg-primary text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}>
                  {d === 1 ? '→ Right' : '← Left'}
                </button>
              ))}
            </div>
          </div>
          <div className="flex items-center gap-1">
            <span className="text-gray-400 w-14 shrink-0">Mode</span>
            <div className="flex gap-1">
              {[0, 1].map(g => (
                <button key={g} onClick={() => setParam('pulsed', g)}
                  className={`px-2 py-0.5 rounded text-xs font-semibold transition ${
                    (actor.params?.pulsed ?? 0) === g ? 'bg-primary text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}>
                  {g === 0 ? 'Steady' : 'Pulsed'}
                </button>
              ))}
            </div>
          </div>
          {/* Gust frequency — only shown in Pulsed mode; directly drives solver magnitude oscillation */}
          {(actor.params?.pulsed ?? 0) === 1 && (
            <div className="flex items-center gap-1">
              <span className="text-gray-400 w-14 shrink-0">Pulse Hz</span>
              <input type="range" min={0.25} max={3} step={0.25}
                aria-label="Roof gust pulse frequency in Hz"
                value={actor.params?.gustFreq ?? 1.5}
                onChange={e => setParam('gustFreq', Number(e.target.value))}
                className="flex-1 accent-primary h-1.5" />
              <span className="text-gray-500 w-10 text-right">
                {(actor.params?.gustFreq ?? 1.5).toFixed(2)}Hz
              </span>
            </div>
          )}
          {/* Duration: fraction of simulation during which roof gust is active */}
          <div className="flex items-center gap-1">
            <span className="text-gray-400 w-14 shrink-0">Duration</span>
            <input type="range" min={0.1} max={1} step={0.1}
              aria-label="Roof gust duration as fraction of simulation"
              value={actor.params?.durationFrac ?? 1}
              onChange={e => setParam('durationFrac', Number(e.target.value))}
              className="flex-1 accent-primary h-1.5" />
            <span className="text-gray-500 w-10 text-right">
              {Math.round((actor.params?.durationFrac ?? 1) * 100)}%
            </span>
          </div>
        </>
      )}

      {/* Lightning controls */}
      {actor.kind === 'lightning' && (
        <>
          {/* Visual-only toggle: bypasses capacity reduction (educational display mode) */}
          <div className="flex items-center gap-1">
            <span className="text-gray-400 w-14 shrink-0">Mode</span>
            <div className="flex gap-1">
              {[0, 1].map(vo => (
                <button key={vo} onClick={() => setParam('visualOnly', vo)}
                  className={`px-2 py-0.5 rounded text-xs font-semibold transition ${
                    (actor.params?.visualOnly ?? 0) === vo ? 'bg-primary text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}>
                  {vo === 0 ? 'Damage' : 'Visual only'}
                </button>
              ))}
            </div>
          </div>
          {/* Random target: cycles the struck member at ~0.5 Hz via simTime in buildScaledActors */}
          <div className="flex items-center gap-1">
            <span className="text-gray-400 w-14 shrink-0">Target</span>
            <div className="flex gap-1">
              {[0, 1].map(rt => (
                <button key={rt} onClick={() => setParam('randomTarget', rt)}
                  className={`px-2 py-0.5 rounded text-xs font-semibold transition ${
                    (actor.params?.randomTarget ?? 0) === rt ? 'bg-primary text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}>
                  {rt === 0 ? 'Fixed' : 'Random'}
                </button>
              ))}
            </div>
          </div>
          {/* Manual member index: shown only in Fixed mode */}
          {(actor.params?.randomTarget ?? 0) === 0 && (
            <div className="flex items-center gap-1">
              <span className="text-gray-400 w-14 shrink-0">Member</span>
              <input type="range" min={0} max={Math.max(0, memberCount - 1)} step={1}
                aria-label="Lightning target member index"
                value={actor.params?.targetMemberIndex ?? 0}
                onChange={e => setParam('targetMemberIndex', Number(e.target.value))}
                className="flex-1 accent-primary h-1.5" />
              <span className="text-gray-500 w-10 text-right">
                #{Math.round(actor.params?.targetMemberIndex ?? 0) + 1}
              </span>
            </div>
          )}
          {(actor.params?.randomTarget ?? 0) === 1 && (
            <div className="text-[9px] text-blue-600 italic">Cycles through all members automatically</div>
          )}
          <div className="flex items-center gap-1">
            <span className="text-gray-400 w-14 shrink-0">Damage</span>
            <input type="range" min={0.05} max={0.95} step={0.05}
              aria-label="Lightning damage fraction per strike"
              value={actor.params?.damageFraction ?? 0.5}
              onChange={e => setParam('damageFraction', Number(e.target.value))}
              className="flex-1 accent-primary h-1.5"
              disabled={(actor.params?.visualOnly ?? 0) === 1} />
            <span className="text-gray-500 w-10 text-right">
              {(actor.params?.visualOnly ?? 0) === 1 ? '—' :
               `${Math.round((actor.params?.damageFraction ?? 0.5) * 100)}%`}
            </span>
          </div>
          {/* Storm intensity: 1–5, amplifies effective damageFraction in buildScaledActors */}
          <div className="flex items-center gap-1">
            <span className="text-gray-400 w-14 shrink-0">Intensity</span>
            <input type="range" min={1} max={5} step={1}
              aria-label="Lightning storm intensity level 1 to 5"
              value={actor.params?.intensity ?? 1}
              onChange={e => setParam('intensity', Number(e.target.value))}
              className="flex-1 accent-primary h-1.5"
              disabled={(actor.params?.visualOnly ?? 0) === 1} />
            <span className="text-gray-500 w-10 text-right">
              {(actor.params?.visualOnly ?? 0) === 1 ? '—' : `⚡${actor.params?.intensity ?? 1}`}
            </span>
          </div>
          <div className="text-[9px] text-amber-600 italic">
            {(actor.params?.visualOnly ?? 0) === 1
              ? 'Visual-only: lightning shown, no damage applied'
              : 'Simplified educational model — reduces member capacity'}
          </div>
        </>
      )}
    </div>
  );
}

// ─── Member detail panel ──────────────────────────────────────────────────────
function MemberDetailPanel({ memberId, state, result, onClose }: {
  memberId: string; state: TowerState; result: SolverResult | null; onClose: () => void;
}) {
  const member = state.members.find(m => m.id === memberId);
  const mr = result?.members[memberId];
  const material = state.materials.find(m => m.id === member?.materialId);

  if (!member || !mr) return (
    <div className="text-xs text-gray-400 italic">Select a member to inspect it.</div>
  );

  const forceKN  = (mr.axialForce / 1000).toFixed(2);
  const stressMPa = (Math.abs(mr.stress) / 1e6).toFixed(2);
  const capKN    = (mr.isTension ? member.tensileCapacity : Math.min(member.compressiveCapacity, mr.bucklingCapacity)) / 1000;
  const buckleKN = (mr.bucklingCapacity / 1000).toFixed(1);
  const utilPct  = (mr.utilization * 100).toFixed(0);

  return (
    <div className="bg-white rounded-lg border border-gray-200 shadow-sm p-2 text-xs space-y-1">
      <div className="flex justify-between items-center">
        <span className="font-bold text-gray-700">
          {material?.name ?? 'Member'} #{state.members.indexOf(member) + 1}
        </span>
        <button onClick={onClose} className="text-gray-400 hover:text-gray-600 text-base leading-none">x</button>
      </div>
      <div className="flex gap-2 flex-wrap">
        <div className="flex flex-col items-center bg-gray-50 rounded px-2 py-1">
          <span className="text-[9px] text-gray-400 uppercase">Axial</span>
          <span className="font-mono font-bold" style={{ color: mr.isTension ? '#2563eb' : '#ea580c' }}>
            {forceKN} kN
          </span>
          <span className="text-[9px]" style={{ color: mr.isTension ? '#2563eb' : '#ea580c' }}>
            {mr.isTension ? 'Tension' : 'Compression'}
          </span>
        </div>
        <div className="flex flex-col items-center bg-gray-50 rounded px-2 py-1">
          <span className="text-[9px] text-gray-400 uppercase">Stress</span>
          <span className="font-mono font-bold text-gray-700">{stressMPa} MPa</span>
        </div>
        <div className="flex flex-col items-center bg-gray-50 rounded px-2 py-1">
          <span className="text-[9px] text-gray-400 uppercase">Capacity</span>
          <span className="font-mono font-bold text-gray-700">{capKN.toFixed(1)} kN</span>
        </div>
        <div className="flex flex-col items-center bg-gray-50 rounded px-2 py-1">
          <span className="text-[9px] text-gray-400 uppercase">Pcr (buckle)</span>
          <span className="font-mono font-bold text-gray-700">{buckleKN} kN</span>
        </div>
        <div className="flex flex-col items-center bg-gray-50 rounded px-2 py-1">
          <span className="text-[9px] text-gray-400 uppercase">Util</span>
          <span className="font-mono font-bold" style={{ color: utilColor(mr.utilization) }}>
            {utilPct}%
          </span>
        </div>
        <div className="flex flex-col items-center bg-gray-50 rounded px-2 py-1">
          <span className="text-[9px] text-gray-400 uppercase">SF</span>
          <span className="font-mono font-bold" style={{ color: mr.safetyFactor >= 1.5 ? '#16a34a' : mr.safetyFactor >= 1 ? '#d97706' : '#dc2626' }}>
            {mr.safetyFactor >= 999 ? '--' : mr.safetyFactor.toFixed(2)}
          </span>
        </div>
      </div>
      {mr.hasBuckled && (
        <div className="text-[9px] text-red-600 font-bold">Euler buckling detected!</div>
      )}
    </div>
  );
}

// ─── Stress Vision legend ─────────────────────────────────────────────────────
function StressVisionLegend() {
  const bands = [
    { color: '#22c55e', label: 'Safe < 50%' },
    { color: '#eab308', label: '50–80%' },
    { color: '#f97316', label: '80–95%' },
    { color: '#dc2626', label: '95–100%' },
    { color: '#7f1d1d', label: 'FAILED' },
  ];
  return (
    <div className="flex gap-2 text-[10px] flex-wrap mt-1">
      {bands.map(b => (
        <div key={b.label} className="flex items-center gap-1">
          <div className="w-3 h-3 rounded-sm flex-shrink-0" style={{ background: b.color }} />
          <span className="text-gray-500">{b.label}</span>
        </div>
      ))}
    </div>
  );
}

// ─── Failure report card ──────────────────────────────────────────────────────
function FailureReportCard({ result, state, failureResult }: {
  result: SolverResult | null; state: TowerState; failureResult: FailureResult | null;
}) {
  if (!result && !failureResult) return null;

  const failedMember = failureResult?.memberId
    ? state.members.find(m => m.id === failureResult.memberId) : null;
  const material = failedMember
    ? state.materials.find(mat => mat.id === failedMember.materialId) : null;

  return (
    <div className="bg-red-50 border border-red-200 rounded-lg px-3 py-2 text-sm space-y-1">
      <div className="font-bold text-red-800 flex items-center gap-2">
        <span>💥</span>
        {failureResult?.mode === 'mechanism' ? 'Structure is a mechanism' : 'Failure analysis complete'}
      </div>
      {failedMember && (
        <div className="text-xs text-red-700">
          <span className="font-semibold">First failure:</span> {material?.name ?? ''} member
          {' '}(#{state.members.indexOf(failedMember) + 1})
        </div>
      )}
      {failureResult && failureResult.mode !== 'mechanism' && (
        <div className="text-xs text-red-700">
          <span className="font-semibold">Load at failure:</span>{' '}
          {(failureResult.failureLoad / 1000).toFixed(2)} kN
          {' '}&mdash; <span className="font-semibold">Mode:</span> {failureResult.mode}
        </div>
      )}
      {result && !result.isMechanism && (
        <div className="text-xs text-red-700">
          <span className="font-semibold">SF at current load:</span>{' '}
          <span style={{ color: utilColor(result.safetyFactor < 1 ? 1.1 : 0) }}>
            {result.safetyFactor.toFixed(2)}
          </span>
        </div>
      )}
      <div className="text-xs text-gray-500 italic mt-1">
        {failureResult?.suggestion ?? result?.repairSuggestion ?? ''}
      </div>
    </div>
  );
}

// ─── Main component ───────────────────────────────────────────────────────────
interface TestTabProps { towerState: TowerState; }

export default function TestTab({ towerState }: TestTabProps) {
  // Core animation state
  const [actors, setActors]           = useState<LoadActorState[]>(defaultActors);
  const [ramp, setRamp]               = useState(0);
  const [simTime, setSimTime]         = useState(0);
  const [isPlaying, setIsPlaying]     = useState(false);
  const [speed, setSpeed]             = useState<SpeedOpt>(1);
  const [phase, setPhase]             = useState<SimPhase>('idle');
  const [liveResult, setLiveResult]   = useState<SolverResult | null>(null);

  // View modes
  const [stressVision, setStressVision]     = useState(false);
  const [loadPath, setLoadPath]             = useState(false);
  const [xRayMode, setXRayMode]             = useState(false);
  const [selectedMemberId, setSelectedMemberId] = useState<string | null>(null);
  const [dispMag, setDispMag]               = useState(DISP_MAG_DEFAULT);

  // Failure analysis
  const [failureResult, setFailureResult]       = useState<FailureResult | null>(null);
  const [failureSearching, setFailureSearching] = useState(false);
  const [failSeq, setFailSeq]                   = useState<FailSeqState | null>(null);
  const [showFailureCard, setShowFailureCard]   = useState(false);

  const intervalRef  = useRef<number | null>(null);
  const failTimerRef = useRef<number | null>(null);

  // ── Replay recording — held in a ref so frame pushes never trigger re-renders ─
  const recordingRef         = useRef<ReplayRecording | null>(null);
  const [hasRecording,   setHasRecording]   = useState(false);

  // ── Replay playback state ────────────────────────────────────────────────────
  const [replayMode,     setReplayMode]     = useState(false);
  const [replayFrameIdx, setReplayFrameIdx] = useState(0);
  const [replayPlaying,  setReplayPlaying]  = useState(false);
  const [replaySpeed,    setReplaySpeed]    = useState<ReplaySpeedOpt>(1);
  const replayIntervalRef = useRef<number | null>(null);

  // Companion doll — CSS right% target for smooth walk animation
  const [dollRightPct, setDollRightPct] = useState(3);

  // Update walk position when phase changes (CSS transition handles smoothing)
  useEffect(() => {
    if (!isPlaying && phase === 'idle') setDollRightPct(3);
    else if (phase === 'safe')          setDollRightPct(15);
    else if (phase === 'failed')        setDollRightPct(18);
    else                                setDollRightPct(10); // playing / warning
  }, [isPlaying, phase]);

  // Derived
  const activeMembers = towerState.members.filter(m => m.active && !m.isGhost);
  const hasStructure  = activeMembers.length >= 2;
  const storyLevels   = useMemo(() => getStoryLevels(towerState), [towerState]);
  // earthquakeActor from RAW actors drives EarthquakeShake component (needs raw params).
  // earthquakeScaledActive uses displayActors to gate visuals that should stop after durationFrac.
  const earthquakeActor = actors.find(a => a.kind === 'earthquake' && a.active);

  const reducedMotion = getState().preferences.reducedMotion ||
    (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  // soundEnabled: false = muted; TestTab respects this flag (no sound implemented yet,
  // but the value is wired here so future sound effects can check it).
  const soundEnabled: boolean = getState().preferences.soundEnabled ?? true;

  // ── Pre-scaled actor list: single source of truth for all force displays ────
  // Passed down to WindFloorArrows, WindResultantArrow, and active load summary.
  // Using useMemo so the same array reference drives all displays in one render.
  const displayActors = useMemo(
    () => buildScaledActors(actors, ramp, simTime, activeMembers.length),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [actors, ramp, simTime, activeMembers.length],
  );

  // ── Solve on ramp/actor/simTime change ─────────────────────────────────────
  // pulseKey includes simTime only when a time-varying actor (pulsed/gusting) is active,
  // so pulsed physics updates every animation tick without re-solving on every idle tick.
  const hasDynamicActor = actors.some(a =>
    (a.active && a.kind === 'wind-roof' && a.params?.pulsed === 1) ||
    (a.active && a.kind === 'wolf'     && a.params?.gusting === 1) ||
    (a.active && a.kind === 'lightning' && a.params?.randomTarget === 1),
  );
  const pulseKey = hasDynamicActor ? simTime : 0;

  useEffect(() => {
    if (!hasStructure) { setLiveResult(null); return; }
    const scaledActors = buildScaledActors(actors, ramp, simTime, activeMembers.length);
    const baseTower = failSeq ? failSeq.cascadeTower : towerState;
    const loaded = applyLoadActors(baseTower, scaledActors);
    const result = solve(loaded);
    setLiveResult(result);

    // ── Record frame when playing OR on the terminal ramp=1 frame ──────────────
    // Mechanism frames ARE recorded so the collapse moment is replayable.
    //
    // WHY the ramp=1 guard is needed:
    //   On the last animation tick, the loop sets ramp=1 AND setIsPlaying(false)
    //   in one React batch.  When this useEffect fires, isPlaying is already false,
    //   so without the ramp guard the final 100%-load solver result is never recorded.
    //   The guard `ramp >= 1 && recordingRef.current` captures exactly that terminal
    //   frame (an existing recording must be active — we never start a fresh recording
    //   for a stopped simulation).
    const isTerminalFrame =
      !isPlaying && ramp >= 1 && !!recordingRef.current && !replayMode;
    if (isPlaying || isTerminalFrame) {
      if (!recordingRef.current) {
        recordingRef.current = createRecording();
      }
      // Pass the local scaledActors (already computed for the solve) so the snapshot
      // stores the exact actor state at this frame — immutable from any post-run edits.
      recordFrame(recordingRef.current, ramp, simTime, result, scaledActors);
      // Activate Replay button as soon as the first frame is stored
      if (recordingRef.current.frames.length === 1) {
        setHasRecording(true);
      }
    }

    if (ramp === 0 || !isPlaying) {
      setPhase(p => (p === 'failed' || p === 'safe' ? p : 'idle'));
    } else if (result.isMechanism || result.safetyFactor < 1.0) {
      setPhase('failed');
    } else {
      const maxUtil = Object.values(result.members).reduce((mx, r) => Math.max(mx, r.utilization), 0);
      setPhase(maxUtil >= 0.8 ? 'warning' : 'playing');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ramp, actors, towerState, hasStructure, isPlaying, failSeq, pulseKey]);

  // ── Animation loop ─────────────────────────────────────────────────────────
  useEffect(() => {
    if (!isPlaying) {
      if (intervalRef.current) clearInterval(intervalRef.current);
      intervalRef.current = null;
      return;
    }
    if (phase === 'failed') { setIsPlaying(false); return; }

    const effectiveSpeed = reducedMotion ? 0.5 : speed;
    const tickRate = Math.round(TICK_MS / effectiveSpeed);
    const rampStep = tickRate / (RAMP_DURATION_S * 1000);

    intervalRef.current = window.setInterval(() => {
      setSimTime(t => t + tickRate / 1000);
      setRamp(r => {
        const next = Math.min(1, r + rampStep);
        if (next >= 1) {
          setIsPlaying(false);
          setPhase(p => (p === 'failed' ? p : 'safe'));
          return 1;
        }
        return next;
      });
    }, tickRate);

    return () => { if (intervalRef.current) clearInterval(intervalRef.current); };
  }, [isPlaying, speed, phase, reducedMotion]);

  // ── Progressive failure sequence ────────────────────────────────────────────
  useEffect(() => {
    if (phase !== 'failed' || failSeq !== null) return;
    if (failTimerRef.current) clearTimeout(failTimerRef.current);

    // Find the first member that has failed
    const baseTower = towerState;
    const scaledActors = buildScaledActors(actors, ramp, simTime, activeMembers.length);
    const loaded = applyLoadActors(baseTower, scaledActors);
    const result = solve(loaded);

    let firstFailId = result.firstFailedMemberId;
    if (!firstFailId) {
      // Find highest utilization member
      const worst = Object.entries(result.members)
        .filter(([, r]) => r.utilization >= 1.0 || r.hasBuckled)
        .sort(([, a], [, b]) => b.utilization - a.utilization)[0];
      firstFailId = worst?.[0] ?? null;
    }
    if (!firstFailId) {
      setShowFailureCard(true);
      return;
    }

    // Initialize failure sequence
    const initSeq: FailSeqState = {
      stage: 0,
      activeId: firstFailId,
      allFailedIds: [firstFailId],
      cascadeTower: baseTower,
      cascadeResult: result,
      outcome: 'in_progress',
    };
    setFailSeq(initSeq);
    setShowFailureCard(false);
  }, [phase, failSeq, towerState, actors, ramp]);

  // ── Advance failure stages ──────────────────────────────────────────────────
  useEffect(() => {
    if (!failSeq || failSeq.outcome !== 'in_progress') return;
    if (failTimerRef.current) clearTimeout(failTimerRef.current);

    const stageDur = reducedMotion
      ? (failSeq.stage < 6 ? 0 : FAILURE_STAGE_MS[failSeq.stage])
      : FAILURE_STAGE_MS[failSeq.stage] ?? 300;

    failTimerRef.current = window.setTimeout(() => {
      setFailSeq(prev => {
        if (!prev) return null;
        const nextStage = prev.stage + 1;

        // Stage 6: detach — mark member inactive in cascade tower
        if (prev.stage === 6) {
          const cascade: TowerState = {
            ...prev.cascadeTower,
            members: prev.cascadeTower.members.map(m =>
              m.id === prev.activeId ? { ...m, active: false } : m,
            ),
          };
          const scaledActors = buildScaledActors(actors, ramp, simTime, activeMembers.length);
          const loaded = applyLoadActors(cascade, scaledActors);
          const result = solve(loaded);
          return { ...prev, stage: nextStage, cascadeTower: cascade, cascadeResult: result };
        }

        // Stage 8: check cascade
        if (prev.stage === 8) {
          const { cascadeTower, cascadeResult, allFailedIds } = prev;
          if (!cascadeResult) return { ...prev, stage: nextStage, outcome: 'damaged_stable' };

          if (cascadeResult.isMechanism) {
            return { ...prev, stage: nextStage, outcome: 'collapsed' };
          }
          // Find next failure in cascade
          const nextFail = Object.entries(cascadeResult.members)
            .filter(([id, r]) => !allFailedIds.includes(id) && (r.utilization >= 1.0 || r.hasBuckled))
            .sort(([, a], [, b]) => b.utilization - a.utilization)[0];

          if (nextFail) {
            // Cascade: start a new sequence cycle
            return {
              stage: 0, // restart visual stages for next member
              activeId: nextFail[0],
              allFailedIds: [...allFailedIds, nextFail[0]],
              cascadeTower,
              cascadeResult,
              outcome: 'in_progress',
            };
          }
          return { ...prev, stage: nextStage, outcome: 'damaged_stable' };
        }

        // Stage 9: done
        if (nextStage >= FAILURE_STAGE_MS.length) {
          return { ...prev, stage: nextStage, outcome: prev.outcome === 'in_progress' ? 'damaged_stable' : prev.outcome };
        }

        return { ...prev, stage: nextStage };
      });
    }, stageDur);

    return () => { if (failTimerRef.current) clearTimeout(failTimerRef.current); };
  }, [failSeq, actors, ramp, reducedMotion]);

  // Show failure card when sequence finishes
  useEffect(() => {
    if (failSeq && failSeq.outcome !== 'in_progress') {
      setShowFailureCard(true);
    }
  }, [failSeq]);

  // ── Enable Replay button whenever we have at least a few frames ─────────────
  // (Also fires when pausing mid-run so the button appears immediately.)
  useEffect(() => {
    if (!hasRecording && recordingRef.current && recordingRef.current.frames.length > 0) {
      setHasRecording(true);
    }
  }, [hasRecording]);

  // ── Replay playback loop ─────────────────────────────────────────────────────
  useEffect(() => {
    if (!replayPlaying || !replayMode) {
      if (replayIntervalRef.current) clearInterval(replayIntervalRef.current);
      replayIntervalRef.current = null;
      return;
    }
    const totalFrames = recordingRef.current?.frames.length ?? 0;
    if (totalFrames === 0) { setReplayPlaying(false); return; }

    const tickMs = REPLAY_TICK_MS / replaySpeed;
    replayIntervalRef.current = window.setInterval(() => {
      setReplayFrameIdx(i => {
        const next = i + 1;
        if (next >= totalFrames) {
          setReplayPlaying(false);
          return totalFrames - 1;
        }
        return next;
      });
    }, tickMs);

    return () => { if (replayIntervalRef.current) clearInterval(replayIntervalRef.current); };
  }, [replayPlaying, replayMode, replaySpeed]);

  // ── Handlers ────────────────────────────────────────────────────────────────
  const handlePlay = useCallback(() => {
    if (phase !== 'failed' && phase !== 'safe') setIsPlaying(true);
  }, [phase]);

  const handlePause = useCallback(() => setIsPlaying(false), []);

  const handleStepFwd = useCallback(() => {
    setIsPlaying(false);
    setRamp(r => Math.min(1, r + 0.05));
    setSimTime(t => t + 0.1);
  }, []);

  const handleStepBack = useCallback(() => {
    setIsPlaying(false);
    if (phase === 'failed' || phase === 'safe') setPhase('idle');
    if (failSeq) { setFailSeq(null); setShowFailureCard(false); }
    setRamp(r => Math.max(0, r - 0.05));
    setSimTime(t => Math.max(0, t - 0.1));
  }, [phase, failSeq]);

  const handleScrub = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const val = Number(e.target.value) / 100;
    setIsPlaying(false);
    setRamp(val);
    if (val < 1) { if (phase === 'safe') setPhase('idle'); }
    if (val === 0) {
      setPhase('idle'); setFailSeq(null); setShowFailureCard(false);
    }
  }, [phase]);

  const handleReset = useCallback(() => {
    if (intervalRef.current)      clearInterval(intervalRef.current);
    if (failTimerRef.current)     clearTimeout(failTimerRef.current);
    if (replayIntervalRef.current) clearInterval(replayIntervalRef.current);
    setIsPlaying(false); setRamp(0); setSimTime(0);
    setPhase('idle'); setLiveResult(null); setFailureResult(null);
    setFailSeq(null); setShowFailureCard(false); setSelectedMemberId(null);
    // Clear recording so the next run starts fresh
    recordingRef.current = null;
    setHasRecording(false);
    setReplayMode(false);
    setReplayFrameIdx(0);
    setReplayPlaying(false);
    // Reset also deactivates all actors so the simulation starts from a clean state
    setActors(prev => prev.map(a => ({ ...a, active: false })));
  }, []);

  const handleClearLoads = useCallback(() => {
    // Deactivate all actors without touching ramp/phase (use mid-sim to remove loads)
    setActors(prev => prev.map(a => ({ ...a, active: false })));
  }, []);

  const handleFindFailure = useCallback(() => {
    if (!hasStructure) return;
    setFailureSearching(true); setFailureResult(null);
    const activeActor = actors.find(a => a.active);
    const rampKind = activeActor?.kind ?? 'wind-right';
    setTimeout(() => {
      const result = findFailurePoint(towerState, actors, rampKind, 200_000);
      setFailureResult(result); setFailureSearching(false);
    }, 0);
  }, [actors, towerState, hasStructure]);

  const updateActor  = useCallback((kind: string, patch: Partial<LoadActorState>) => {
    setActors(prev => prev.map(a => a.kind === kind ? { ...a, ...patch } : a));
  }, []);
  const toggleActor  = useCallback((kind: string) => {
    setActors(prev => prev.map(a => a.kind === kind ? { ...a, active: !a.active } : a));
  }, []);

  // ── Derived display values ──────────────────────────────────────────────────
  // In replay mode: use the recorded snapshot result at the current replay frame.
  const replaySnapshot: FrameSnapshot | null =
    (replayMode && recordingRef.current && recordingRef.current.frames.length > 0)
      ? getSnapshot(recordingRef.current, replayFrameIdx)
      : null;

  // All replay-driven values — override live state while replay is active so that
  // actor positions, force overlays, doll state, and the phase banner all reflect
  // the recorded frame rather than the live (post-run) state.
  const effectiveRamp    = replaySnapshot?.ramp    ?? ramp;
  const effectiveSimTime = replaySnapshot?.simTime ?? simTime;
  const displayResult    = replaySnapshot?.result ?? (failSeq?.cascadeResult ?? liveResult);

  // In replay mode use the STORED snapshot actors rather than recomputing from the
  // current (mutable) actors state.  This guarantees that wind arrows, force overlays,
  // sprites, and the load summary all reflect the recorded frame even if the user
  // edits or clears loads after the run.
  const replayDisplayActors = (replayMode && replaySnapshot)
    ? replaySnapshot.scaledActors
    : displayActors;

  // Derive the sim phase from the snapshot result so the phase banner and doll
  // pose reflect the replay frame — not the live finished phase.
  const effectivePhase: SimPhase = replayMode && replaySnapshot
    ? (() => {
        const r = replaySnapshot.result;
        if (r.isMechanism || r.safetyFactor < 1) return 'failed';
        const maxU = Object.values(r.members).reduce(
          (mx, mr) => Math.max(mx, mr.utilization), 0);
        if (maxU >= 0.8) return 'warning';
        if (effectiveRamp > 0) return 'playing';
        return 'idle';
      })()
    : phase;
  const maxUtil = displayResult && !displayResult.isMechanism
    ? Object.values(displayResult.members).reduce((mx, r) => Math.max(mx, r.utilization), 0) : 0;
  const maxAxial = displayResult && !displayResult.isMechanism
    ? Math.max(...Object.values(displayResult.members).map(r => Math.abs(r.axialForce)), 0.001) : 0.001;
  const trueMmDisp = (displayResult?.maxDisplacement ?? 0) * 1000;

  // Doll pose — full canonical set across all 11 poses.
  // Uses effectiveRamp and effectivePhase so replay frames show the correct pose.
  // hasLightning/hasEarthquake read from replayDisplayActors in replay mode so the
  // doll's shelter/balance animation reflects the recorded frame, not the live actor config.
  const hasLightning  = replayDisplayActors.some(a => a.kind === 'lightning'  && a.active);
  const hasEarthquake = replayDisplayActors.some(a => a.kind === 'earthquake' && a.active);
  const hasMonkey     = replayDisplayActors.some(a => a.kind === 'monkey'     && a.active);
  const hasWolf       = replayDisplayActors.some(a => a.kind === 'wolf'       && a.active);
  const hasElephant   = replayDisplayActors.some(a => a.kind === 'elephant'   && a.active);

  let dollPose: DollPose = 'standing';
  if      (hasLightning)                                          dollPose = 'sheltering-lightning';
  else if (hasEarthquake && effectiveRamp > 0.05)                 dollPose = 'balancing-earthquake';
  else if (failSeq?.outcome === 'collapsed' && !replayMode)       dollPose = 'laughing-collapse';
  else if (failSeq?.outcome === 'damaged_stable' && !replayMode)  dollPose = 'surprised';
  else if (effectivePhase === 'failed')                           dollPose = 'surprised';
  else if (effectivePhase === 'safe' && effectiveRamp >= 1)       dollPose = 'celebrating';
  // Per-actor reactions — evaluated BEFORE the generic warning so they take priority
  else if (hasMonkey && effectiveRamp >= 0.4 && maxUtil >= 0.8)   dollPose = 'warning';     // monkey pushing hard, tower straining
  else if (hasMonkey && effectiveRamp >= 0.4)                     dollPose = 'celebrating'; // cheering while monkey pushes
  else if (hasMonkey && effectiveRamp >= 0.15)                    dollPose = 'inspecting';  // watching monkey approach
  else if (hasWolf && effectiveRamp >= 0.15)                      dollPose = 'surprised';   // recoils from wolf gust
  else if (hasElephant && effectiveRamp >= 0.2)                   dollPose = 'surprised';   // recoils from elephant weight
  else if (effectivePhase === 'warning' || maxUtil >= 0.8)        dollPose = 'warning';
  else if ((isPlaying || replayMode) && effectiveRamp < 0.4)      dollPose = 'inspecting';
  else if (isPlaying || replayMode)                               dollPose = 'calculating';

  // Doll speech bubble text — uses effectivePhase/effectiveRamp in replay mode
  const dollSpeech: string | null = (() => {
    if (!replayMode && failSeq?.outcome === 'collapsed')      return '😂 Ha ha!';
    if (!replayMode && failSeq?.outcome === 'damaged_stable') return '😮 Close one!';
    if (effectivePhase === 'failed')                          return '😮 Oh no!';
    if (effectivePhase === 'safe')                            return '🏆 Amazing!';
    if (effectivePhase === 'warning')                         return '⚠️ Careful!';
    if (hasLightning)                                         return '⚡ Duck!';
    if (hasEarthquake && effectiveRamp > 0.05)                return '🌊 Hold on!';
    // Per-actor reactions
    if (hasMonkey && effectiveRamp >= 0.4 && maxUtil >= 0.8)  return '🐒 Too strong!';
    if (hasMonkey && effectiveRamp >= 0.4)                    return '🐒 Go tower!';
    if (hasMonkey && effectiveRamp >= 0.15)                   return '🐒 Here it comes!';
    if (hasWolf && effectiveRamp >= 0.5)                      return '🐺 Whoooosh!';
    if (hasWolf && effectiveRamp >= 0.15)                     return '🐺 The wind!';
    if (hasElephant && effectiveRamp >= 0.3)                  return '🐘 So heavy!';
    if (hasElephant && effectiveRamp >= 0.1)                  return '🐘 They\'re climbing!';
    if ((isPlaying || replayMode) && effectiveRamp < 0.45)   return '🔍 Testing...';
    if (isPlaying || replayMode)                              return '🧮 The maths!';
    if (!replayDisplayActors.some(a => a.active))             return '🔧 Add a test!';
    return null;
  })();

  // Actor-aware Candy Queen narrative — maps (primaryActor, effectivePhase) → story text.
  // Suppressed in replay mode (the recorded narrative already played) and when no actor is active.
  const queenNarrative: string | null = (() => {
    if (replayMode) return null;
    const primary = actors.find(a => a.active);
    if (!primary) return null;
    const k = primary.kind;
    if (effectivePhase === 'failed' || failSeq?.outcome === 'collapsed') {
      if (k === 'monkey')    return '👑 Queen: The monkey knocked it over! Reinforce those braces!';
      if (k === 'wolf')      return '👑 Queen: The wolf blew it down! Add more diagonal members!';
      if (k === 'elephant')  return '👑 Queen: Too heavy! Build a wider, stronger base!';
      if (k === 'earthquake') return '👑 Queen: The quake toppled it — triangles are your friend!';
      if (k === 'lightning') return '👑 Queen: Lightning got it! Reinforce the highest members!';
      return '👑 Queen: It collapsed! Find the weakest member and fix it!';
    }
    if (effectivePhase === 'safe' && effectiveRamp >= 1) {
      if (k === 'monkey')    return '👑 Queen: The monkey failed — your tower wins! 🎉';
      if (k === 'wolf')      return "👑 Queen: Even the Big Bad Wolf couldn't huff it down! 🐺";
      if (k === 'elephant')  return '👑 Queen: Elephants on a candy tower — and it held! 🐘';
      if (k === 'earthquake') return '👑 Queen: Survived the earthquake! That\'s real engineering!';
      if (k === 'lightning') return '👑 Queen: Not even lightning could beat this tower! ⚡';
      return '👑 Queen: Survived everything! You\'re a true Candy Engineer! 🏆';
    }
    if (effectivePhase === 'warning' || maxUtil >= 0.8) {
      if (k === 'monkey')    return '👑 Queen: The monkey is pushing HARD — something might snap!';
      if (k === 'wolf')      return '👑 Queen: The wolf is huffing and puffing — brace yourselves!';
      if (k === 'elephant')  return '👑 Queen: The elephants are too heavy — a member may give way!';
      return '👑 Queen: High stress! The tower is close to its limit!';
    }
    if (isPlaying && effectiveRamp > 0) {
      if (k === 'monkey')    return '👑 Queen: The monkey is approaching! Will the tower hold?';
      if (k === 'wolf')      return '👑 Queen: The wolf starts to huff! Watch the force arrows!';
      if (k === 'elephant')  return '👑 Queen: Elephants are climbing on! Check the column stress!';
      if (k === 'earthquake') return '👑 Queen: Tremors detected — watch how the tower sways!';
      if (k === 'lightning') return '👑 Queen: Storm clouds gathering — the bolt is coming!';
      return '👑 Queen: Load is ramping up — watch those stress colors!';
    }
    // Idle — actor selected but not playing
    if (k === 'monkey')    return '👑 Queen: A giant monkey will push the tower — build strong diagonals!';
    if (k === 'wolf')      return '👑 Queen: The Big Bad Wolf will huff! Lateral bracing is key!';
    if (k === 'elephant')  return '👑 Queen: Elephants will climb on — widen the base foundations!';
    if (k === 'earthquake') return '👑 Queen: An earthquake is coming — triangulate everything!';
    if (k === 'lightning') return '👑 Queen: Lightning warning! Strengthen the tallest members!';
    return '👑 Queen: Press Play to start the test!';
  })();

  // Phase banner — uses effectivePhase/effectiveRamp so replay frames show the
  // correct banner (e.g. "Loading… 32%" when scrubbed to an early frame)
  const phaseBanner = (() => {
    if (!hasStructure) return null;
    if (replayMode)
      return { bg: 'bg-violet-50 border-violet-300', icon: '🎬', text: `Replay — Load ${(effectiveRamp * 100).toFixed(0)}%` };
    if (failSeq?.outcome === 'collapsed')
      return { bg: 'bg-red-200 border-red-400', icon: '🏚️', text: 'Collapse! All members failed.' };
    if (failSeq?.outcome === 'damaged_stable')
      return { bg: 'bg-amber-100 border-amber-300', icon: '🩹', text: 'Damaged but standing — some members failed.' };
    if (effectivePhase === 'failed')
      return { bg: 'bg-red-100 border-red-300', icon: '💥', text: `Failure! ${displayResult?.failureReason ?? 'Member exceeded capacity.'}` };
    if (effectivePhase === 'safe')
      return { bg: 'bg-green-100 border-green-300', icon: '🏆', text: `Standing strong! SF = ${displayResult?.safetyFactor.toFixed(2) ?? '--'}` };
    if (effectivePhase === 'warning')
      return { bg: 'bg-orange-100 border-orange-300', icon: '⚠️', text: 'High stress! Close to failure.' };
    if (effectivePhase === 'playing')
      return { bg: 'bg-blue-50 border-blue-200', icon: '🔬', text: `Loading... ${(effectiveRamp * 100).toFixed(0)}%` };
    return null;
  })();

  // ── No structure placeholder ────────────────────────────────────────────────
  if (!hasStructure) {
    return (
      <div className="flex flex-col items-center justify-center h-full py-16 space-y-3 text-center">
        <div className="text-5xl">🏗️</div>
        <div className="text-lg font-bold text-gray-700">No tower built yet!</div>
        <p className="text-sm text-muted-foreground max-w-xs">
          Go to the <strong>Build</strong> tab and place columns, beams, and diagonal braces,
          then come back to test it.
        </p>
      </div>
    );
  }

  // ── Render ──────────────────────────────────────────────────────────────────
  return (
    <div className="flex flex-col gap-2 p-2">

      {/* ── Toolbar ── */}
      <div className="flex items-center gap-1.5 flex-wrap">
        <button onClick={handlePlay}
          data-testid="play-button"
          data-phase={phase}
          data-is-playing={isPlaying ? 'true' : 'false'}
          disabled={isPlaying || phase === 'failed' || phase === 'safe'}
          className="px-2.5 py-1.5 rounded-lg bg-green-500 text-white font-bold text-sm disabled:opacity-40 hover:bg-green-600 transition">
          Play
        </button>
        <button onClick={handlePause} disabled={!isPlaying}
          className="px-2.5 py-1.5 rounded-lg bg-yellow-500 text-white font-bold text-sm disabled:opacity-40 hover:bg-yellow-600 transition">
          Pause
        </button>
        <button onClick={handleStepBack}
          disabled={isPlaying || ramp <= 0}
          className="px-2.5 py-1.5 rounded-lg bg-blue-400 text-white font-bold text-sm disabled:opacity-40 hover:bg-blue-500 transition">
          Step
        </button>
        <button onClick={handleStepFwd}
          disabled={isPlaying || phase === 'failed' || phase === 'safe'}
          className="px-2.5 py-1.5 rounded-lg bg-blue-500 text-white font-bold text-sm disabled:opacity-40 hover:bg-blue-600 transition">
          Step
        </button>
        <button onClick={handleReset}
          className="px-2.5 py-1.5 rounded-lg bg-gray-400 text-white font-bold text-sm hover:bg-gray-500 transition">
          Reset
        </button>
        <button onClick={handleClearLoads}
          disabled={!actors.some(a => a.active)}
          className="px-2.5 py-1.5 rounded-lg bg-orange-400 text-white font-bold text-sm disabled:opacity-40 hover:bg-orange-500 transition">
          Clear Loads
        </button>

        {/* Speed control (live simulation) */}
        <div className="flex items-center gap-0.5 ml-1">
          {([0.5, 1, 2] as SpeedOpt[]).map(s => (
            <button key={s} onClick={() => setSpeed(s)}
              className={`px-2 py-1 rounded text-xs font-bold transition ${
                speed === s ? 'bg-purple-500 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}>
              {s === 0.5 ? 'x0.5' : s === 1 ? 'x1' : 'x2'}
            </button>
          ))}
        </div>

        <div className="flex-1" />

        {/* View mode toggles */}
        <button
          onClick={() => {
            setXRayMode(v => !v);
            if (stressVision) setStressVision(false);
            if (loadPath) setLoadPath(false);
          }}
          className={`px-2.5 py-1.5 rounded-lg font-bold text-xs transition ${
            xRayMode ? 'bg-cyan-600 text-white' : 'bg-gray-100 text-gray-700 hover:bg-cyan-50'}`}
          aria-label={xRayMode ? 'Switch to Normal view' : 'Switch to X-Ray view'}
          title="X-Ray: utilization colors, T/C labels, reaction arrows, per-member equations">
          {xRayMode ? '🔬 X-Ray' : '👁 Normal'}
        </button>
        <button onClick={() => { setStressVision(v => !v); if (loadPath) setLoadPath(false); if (xRayMode) setXRayMode(false); }}
          className={`px-2.5 py-1.5 rounded-lg font-bold text-xs transition ${
            stressVision ? 'bg-rose-500 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'}`}>
          Stress Vision
        </button>
        <button onClick={() => { setLoadPath(v => !v); if (stressVision) setStressVision(false); if (xRayMode) setXRayMode(false); }}
          className={`px-2.5 py-1.5 rounded-lg font-bold text-xs transition ${
            loadPath ? 'bg-cyan-500 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'}`}>
          Load Path
        </button>
        <button onClick={handleFindFailure}
          disabled={failureSearching || !hasStructure}
          className="px-2.5 py-1.5 rounded-lg bg-red-500 text-white font-bold text-sm disabled:opacity-40 hover:bg-red-600 transition">
          {failureSearching ? 'Searching...' : 'Find Failure'}
        </button>

        {/* ── Replay controls ── enter/exit replay mode ── */}
        {hasRecording && !replayMode && (
          <button
            onClick={() => {
              // Stop the live simulation first so recording and playback never race.
              // setIsPlaying(false) triggers the animation-loop cleanup via its useEffect.
              setIsPlaying(false);
              setReplayMode(true);
              setReplayFrameIdx(0);
              setReplayPlaying(false);
              setSelectedMemberId(null);
            }}
            className="px-2.5 py-1.5 rounded-lg bg-violet-500 text-white font-bold text-sm hover:bg-violet-600 transition"
            data-testid="replay-button"
            title="Watch the recorded test run frame by frame">
            🎬 Replay
          </button>
        )}
        {replayMode && (
          <button
            onClick={() => { setReplayMode(false); setReplayPlaying(false); setSelectedMemberId(null); }}
            className="px-2.5 py-1.5 rounded-lg bg-violet-200 text-violet-800 font-bold text-sm hover:bg-violet-300 transition"
            title="Return to live simulation view">
            ← Live
          </button>
        )}
      </div>

      {/* ── Load scrubber (live mode only) ── */}
      {!replayMode && (
        <div className="flex items-center gap-2">
          <span className="text-xs text-gray-400 w-14 shrink-0">Load {(ramp * 100).toFixed(0)}%</span>
          <input type="range" min={0} max={100} step={1}
            value={Math.round(ramp * 100)}
            onChange={handleScrub}
            className="flex-1 accent-primary h-2" />
          <span className="text-xs text-gray-400 w-16 text-right">
            {trueMmDisp > 0 ? `${trueMmDisp.toFixed(1)}mm (${dispMag}x)` : '--'}
          </span>
        </div>
      )}

      {/* ── Replay controls panel — shown when replayMode is active ── */}
      {replayMode && recordingRef.current && recordingRef.current.frames.length > 0 && (() => {
        const rec   = recordingRef.current!;
        const total = rec.frames.length;
        const snap  = rec.frames[Math.min(replayFrameIdx, total - 1)];
        const failPct = rec.firstFailureFrameIdx !== null
          ? (rec.firstFailureFrameIdx / Math.max(1, total - 1)) * 100
          : null;
        return (
          <div className="bg-violet-50 rounded-xl border border-violet-200 p-2 space-y-1.5"
            data-testid="replay-controls">

            {/* Replay toolbar row */}
            <div className="flex items-center gap-1 flex-wrap">
              <span className="text-xs font-bold text-violet-700 mr-0.5">🎬 Replay</span>

              {/* Restart */}
              <button
                onClick={() => { setReplayFrameIdx(0); setReplayPlaying(false); }}
                disabled={replayFrameIdx === 0}
                aria-label="Restart replay from beginning"
                className="px-2 py-1 rounded bg-violet-100 text-violet-700 text-xs font-bold disabled:opacity-40 hover:bg-violet-200">
                ⏮ Restart
              </button>

              {/* Step back */}
              <button
                onClick={() => { setReplayPlaying(false); setReplayFrameIdx(i => Math.max(0, i - 1)); }}
                disabled={replayFrameIdx === 0}
                aria-label="Step replay backward one frame"
                className="px-2 py-1 rounded bg-violet-100 text-violet-700 text-xs font-bold disabled:opacity-40 hover:bg-violet-200">
                ◀ Step
              </button>

              {/* Play / Pause */}
              <button
                onClick={() => setReplayPlaying(p => !p)}
                aria-label={replayPlaying ? 'Pause replay' : 'Play replay'}
                className="px-2 py-1 rounded bg-violet-500 text-white text-xs font-bold hover:bg-violet-600">
                {replayPlaying ? '⏸ Pause' : '▶ Play'}
              </button>

              {/* Step forward */}
              <button
                onClick={() => { setReplayPlaying(false); setReplayFrameIdx(i => Math.min(total - 1, i + 1)); }}
                disabled={replayFrameIdx >= total - 1}
                aria-label="Step replay forward one frame"
                className="px-2 py-1 rounded bg-violet-100 text-violet-700 text-xs font-bold disabled:opacity-40 hover:bg-violet-200">
                Step ▶
              </button>

              {/* Speed selector (0.5×, 1×, 2×, 4×) */}
              <div className="flex items-center gap-0.5 ml-1">
                {([0.5, 1, 2, 4] as ReplaySpeedOpt[]).map(s => (
                  <button key={s} onClick={() => setReplaySpeed(s)}
                    aria-label={`Set replay speed to ${s}×`}
                    className={`px-1.5 py-1 rounded text-[10px] font-bold transition ${
                      replaySpeed === s
                        ? 'bg-violet-500 text-white'
                        : 'bg-violet-100 text-violet-700 hover:bg-violet-200'}`}>
                    {s === 0.5 ? '½×' : `${s}×`}
                  </button>
                ))}
              </div>

              {/* Frame counter */}
              <span className="text-[10px] text-violet-500 ml-auto whitespace-nowrap">
                Frame {replayFrameIdx + 1}/{total}
                {snap ? ` · Load ${(snap.ramp * 100).toFixed(0)}%` : ''}
              </span>
            </div>

            {/* Replay timeline scrubber with first-failure marker */}
            <div className="flex items-center gap-2">
              <span className="text-[10px] text-violet-500 w-6 shrink-0 text-right">0%</span>
              <div className="relative flex-1">
                <input
                  type="range" min={0} max={Math.max(0, total - 1)} step={1}
                  value={replayFrameIdx}
                  onChange={e => { setReplayPlaying(false); setReplayFrameIdx(Number(e.target.value)); }}
                  className="w-full accent-violet-500 h-2"
                  aria-label="Replay timeline scrubber"
                  data-testid="replay-scrubber"
                />
                {/* Red vertical tick at first-failure frame */}
                {failPct !== null && (
                  <div
                    data-testid="replay-failure-marker"
                    title={`First failure at ${failPct.toFixed(0)}% load`}
                    style={{ left: `calc(${failPct}% * 0.92 + 4%)`, transform: 'translateX(-50%)' }}
                    className="absolute top-0 pointer-events-none flex flex-col items-center -mt-1">
                    <div className="w-0.5 h-4 bg-red-500" />
                    <div className="text-[7px] text-red-600 font-bold">💥</div>
                  </div>
                )}
              </div>
              <span className="text-[10px] text-violet-500 w-8 shrink-0">100%</span>
            </div>

            {/* Hint */}
            {!selectedMemberId && (
              <div className="text-[9px] text-violet-400 italic">
                Click any member to inspect its force, stress, and equations at this frame.
              </div>
            )}
          </div>
        );
      })()}

      {/* ── Disp mag control ── */}
      <div className="flex items-center gap-2">
        <span className="text-[10px] text-gray-400 w-14 shrink-0">Disp scale</span>
        <input type="range" min={10} max={500} step={10}
          value={dispMag}
          onChange={e => setDispMag(Number(e.target.value))}
          className="flex-1 accent-primary h-1.5" />
        <span className="text-[10px] text-gray-400 w-10 text-right">{dispMag}x</span>
      </div>

      {/* ── Phase banner ── */}
      {phaseBanner && (
        <div className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-sm font-semibold ${phaseBanner.bg}`}>
          <span className="text-xl">{phaseBanner.icon}</span>
          <span>{phaseBanner.text}</span>
        </div>
      )}

      {/* ── Candy Queen narrative — actor + phase aware story text ── */}
      {queenNarrative && (
        <div className="flex items-start gap-2 px-3 py-1.5 rounded-lg border border-yellow-200 bg-yellow-50 text-xs text-yellow-900"
          data-testid="queen-narrative">
          <span className="text-base leading-none shrink-0">👑</span>
          <span className="italic leading-snug">{queenNarrative.replace(/^👑 Queen: /, '')}</span>
        </div>
      )}

      {/* ── Failure report card ── */}
      {(showFailureCard || failureResult) && (
        <FailureReportCard result={displayResult} state={towerState}
          failureResult={failureResult ?? (failSeq ? {
            failureLoad: ramp * (actors.find(a => a.active)?.magnitude ?? 1000),
            memberId: failSeq.activeId,
            mode: displayResult?.members[failSeq.activeId]?.hasBuckled ? 'buckling'
              : displayResult?.members[failSeq.activeId]?.isTension ? 'tension' : 'compression',
            description: `Member failed at ${(ramp * 100).toFixed(0)}% load`,
            suggestion: displayResult?.repairSuggestion ?? 'Reinforce the failing member.',
          } : null)} />
      )}

      {/* ── Member detail panel (Stress Vision, X-Ray, or Replay) ── */}
      {(stressVision || xRayMode || replayMode) && selectedMemberId && (
        <MemberDetailPanel
          memberId={selectedMemberId}
          state={failSeq?.cascadeTower ?? towerState}
          result={displayResult}
          onClose={() => setSelectedMemberId(null)}
        />
      )}
      {xRayMode && !selectedMemberId && displayResult && !displayResult.isMechanism && !replayMode && (
        <div className="text-[10px] text-cyan-600 italic px-1">
          🔬 X-Ray active — click any member to inspect stress equations
        </div>
      )}

      {/* ── Main layout ── */}
      <div className="flex gap-2 items-start">

        {/* Actor panel */}
        <div className="flex flex-col gap-1 min-w-[160px] max-w-[190px] overflow-y-auto max-h-[520px]">
          <div className="text-xs font-bold text-gray-500 uppercase tracking-wide mb-1">Load Actors</div>
          {actors.map(a => {
            const meta = ACTOR_META[a.kind];
            if (!meta) return null;
            return (
              <div key={a.kind} className="flex flex-col">
                <button onClick={() => toggleActor(a.kind)}
                  className={`flex items-center gap-1.5 px-2 py-1 rounded-lg text-xs font-semibold transition text-left ${
                    a.active ? 'bg-primary text-white shadow' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}>
                  <span className="text-base leading-none">{meta.emoji}</span>
                  <span>{meta.label}</span>
                </button>
                {a.active && (
                  <ActorControlPanel actor={a} storyLevels={storyLevels}
                    memberCount={activeMembers.length} onUpdate={updateActor} />
                )}
              </div>
            );
          })}
        </div>

        {/* SVG canvas */}
        <div className="flex-1 min-w-0 relative">
          <svg viewBox={`0 0 ${CANVAS_W} ${CANVAS_H}`} width="100%"
            style={{ background: '#fdf6e3', borderRadius: 12, display: 'block', border: '2px solid #e5d9b6' }}>

            {/* Ground */}
            <rect x={0} y={GROUND_SVG_Y} width={CANVAS_W} height={CANVAS_H - GROUND_SVG_Y} fill="#d4c49a" />
            <line x1={0} y1={GROUND_SVG_Y} x2={CANVAS_W} y2={GROUND_SVG_Y} stroke="#b8a87a" strokeWidth={2} />

            {/* Arrow defs */}
            <defs>
              <marker id="arrowhead" markerWidth="8" markerHeight="6" refX="8" refY="3" orient="auto">
                <polygon points="0 0, 8 3, 0 6" fill="#2563eb" />
              </marker>
              {/* Monkey force arrow — orange */}
              <marker id="arrow-force" markerWidth="8" markerHeight="6" refX="8" refY="3" orient="auto">
                <polygon points="0 0, 8 3, 0 6" fill="#f97316" />
              </marker>
              {/* Load-path glow filter */}
              <filter id="glow" x="-30%" y="-30%" width="160%" height="160%">
                <feGaussianBlur stdDeviation="3" result="blur" />
                <feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge>
              </filter>
            </defs>

            {/* Lightning bolt — uses replayDisplayActors in replay so position/damage
                matches the recorded frame, not the post-run live state */}
            {replayDisplayActors.some(a => a.kind === 'lightning' && a.active) && (
              <LightningBolt
                actor={replayDisplayActors.find(a => a.kind === 'lightning')!}
                state={towerState} ramp={effectiveRamp} simTime={effectiveSimTime} />
            )}

            {/* Earthquake shake wrapper — uses replayDisplayActors so shaking stops at the
                recorded durationFrac boundary rather than the live actor setting */}
            <EarthquakeShake
              actor={replayDisplayActors.find(a => a.kind === 'earthquake' && a.active)}
              simTime={effectiveSimTime} rawRamp={effectiveRamp}>

              {/* Support triangles */}
              {towerState.supports.map(sp => {
                const node = towerState.nodes.find(n => n.id === sp.nodeId);
                if (!node) return null;
                const { x, y } = modelToSVG(node.pos);
                return (
                  <g key={sp.id}>
                    <polygon points={`${x},${y} ${x - 10},${y + 16} ${x + 10},${y + 16}`}
                      fill={sp.type === 'pin' ? '#8b7355' : '#a08060'}
                      stroke="#5a4a2a" strokeWidth={1.5} />
                    {sp.type === 'roller-y' && (
                      <circle cx={x} cy={y + 18} r={4} fill="#c4a882" stroke="#5a4a2a" strokeWidth={1} />
                    )}
                  </g>
                );
              })}

              {/* Members */}
              {activeMembers.map(m => {
                const displayTower = failSeq?.cascadeTower ?? towerState;
                const cascadeMember = displayTower.members.find(cm => cm.id === m.id);
                // Member may be detached in cascade state — but never hide members during replay
                // (the snapshot result already encodes who was alive at that frame).
                const isDetached = !replayMode && (cascadeMember ? !cascadeMember.active : false);
                const svgA = deformedSVG(m.nodeAId, towerState, displayResult, dispMag);
                const svgB = deformedSVG(m.nodeBId, towerState, displayResult, dispMag);
                const mr = displayResult?.members[m.id];
                const util = mr?.utilization ?? 0;
                // Suppress cascade-failure animations during replay — the snapshot result drives
                // member colour and deformation instead of the live failure-sequence state.
                const isInSeq     = !replayMode && (failSeq?.activeId === m.id);
                const isAllFailed = !replayMode && (failSeq?.allFailedIds.includes(m.id) ?? false);

                // Determine member color
                let stroke: string;
                if (loadPath) {
                  const opacity = loadPathOpacity(mr?.axialForce ?? 0, maxAxial);
                  const hue = (mr?.isTension ?? true) ? '#2563eb' : '#ea580c';
                  stroke = hue;
                  // Load path uses a separate rendering with opacity
                  const baseColor = materialColor(m.materialId, towerState.materials);
                  const strokeW = m.kind === 'column' ? 8 : m.kind === 'beam' ? 6 : 4;
                  return (
                    <g key={m.id}>
                      {/* Base member */}
                      <line x1={svgA.x} y1={svgA.y} x2={svgB.x} y2={svgB.y}
                        stroke={baseColor} strokeWidth={strokeW} strokeLinecap="round" opacity={0.4} />
                      {/* Load path glow — animated dash travels from load to ground */}
                      {Math.abs(mr?.axialForce ?? 0) > 10 && (
                        <line x1={svgA.x} y1={svgA.y} x2={svgB.x} y2={svgB.y}
                          stroke={hue} strokeWidth={strokeW * 1.5 * opacity + 1} strokeLinecap="round"
                          opacity={opacity} filter="url(#glow)"
                          strokeDasharray="8 4" className="load-path-travel" />
                      )}
                    </g>
                  );
                } else if (stressVision || xRayMode) {
                  stroke = utilColor(util);
                } else {
                  stroke = materialColor(m.materialId, towerState.materials);
                }

                // Failure-sequence colour override
                if (isInSeq && failSeq) {
                  const { stage } = failSeq;
                  if (stage <= 1)       stroke = '#eab308';  // yellow
                  else if (stage <= 2)  stroke = '#f97316';  // orange
                  else if (stage <= 5)  stroke = '#dc2626';  // red
                }

                const strokeW = m.kind === 'column' ? 8 : m.kind === 'beam' ? 6 : 4;
                const opacity = isDetached ? 0 : (isAllFailed && !isInSeq) ? 0.15 : 1;

                // Click handler active in Stress Vision, X-Ray, or Replay mode
                const clickable = stressVision || xRayMode || replayMode;

                // Material-specific CSS failure animation class (all six material IDs covered)
                const failAnimClass = isInSeq && failSeq && failSeq.stage >= 2
                  ? (() => {
                      switch (m.materialId) {
                        case 'marshmallow': return 'marshmallow-squish';
                        case 'licorice':    return 'licorice-stretch';
                        case 'wafer-stick': return 'wafer-crumble';
                        case 'candy-cane':  return 'candy-cane-spiral';
                        case 'gummy-bear':  return 'gummy-wobble';
                        default:            return 'choc-chip-fracture';
                      }
                    })()
                  : undefined;

                return (
                  <g key={m.id} style={{ cursor: clickable ? 'pointer' : 'default' }}
                    onClick={clickable ? () => setSelectedMemberId(m.id) : undefined}
                    className={failAnimClass}>
                    <line x1={svgA.x} y1={svgA.y} x2={svgB.x} y2={svgB.y}
                      stroke={stroke} strokeWidth={strokeW} strokeLinecap="round" opacity={opacity}
                      style={{ transition: 'stroke 0.45s ease, opacity 0.4s ease' }} />

                    {/* Highlight selected member — active in Stress Vision, X-Ray, and Replay mode */}
                    {selectedMemberId === m.id && (stressVision || xRayMode || replayMode) && (
                      <line x1={svgA.x} y1={svgA.y} x2={svgB.x} y2={svgB.y}
                        stroke="#fff" strokeWidth={2} strokeLinecap="round"
                        strokeDasharray="4,3" opacity={0.9} />
                    )}

                    {/* Crack / candy effect on failure */}
                    {isInSeq && failSeq && failSeq.stage >= 3 && (
                      <CrackOverlay x1={svgA.x} y1={svgA.y} x2={svgB.x} y2={svgB.y}
                        grow={1 + (failSeq.stage - 3) * 0.6} />
                    )}
                    {isInSeq && failSeq && failSeq.stage >= 4 && (
                      <CandyFailureEffect x1={svgA.x} y1={svgA.y} x2={svgB.x} y2={svgB.y}
                        materialId={m.materialId} stage={failSeq.stage} />
                    )}

                    {/* Stress Vision: utilization % label on hover-selected */}
                    {stressVision && selectedMemberId === m.id && mr && (
                      <text x={(svgA.x + svgB.x) / 2} y={(svgA.y + svgB.y) / 2 - 10}
                        fontSize="9" textAnchor="middle" fill="#1f2937" fontWeight="bold"
                        style={{ pointerEvents: 'none' }}>
                        {(mr.utilization * 100).toFixed(0)}%
                      </text>
                    )}
                  </g>
                );
              })}

              {/* X-Ray mode: T/C axial-force labels on every active member */}
              {xRayMode && displayResult && !displayResult.isMechanism && activeMembers.map(m => {
                const svgA = deformedSVG(m.nodeAId, towerState, displayResult, dispMag);
                const svgB = deformedSVG(m.nodeBId, towerState, displayResult, dispMag);
                const mr = displayResult.members[m.id];
                if (!mr) return null;
                const cx = (svgA.x + svgB.x) / 2;
                const cy = (svgA.y + svgB.y) / 2;
                const tag = mr.isTension ? 'T' : 'C';
                const color = mr.isTension ? '#2563eb' : '#ea580c';
                const kN = (Math.abs(mr.axialForce) / 1000).toFixed(1);
                return (
                  <g key={`xray-tc-${m.id}`} style={{ pointerEvents: 'none' }}>
                    <rect x={cx - 26} y={cy - 17} width={52} height={15} rx={3}
                      fill="white" opacity={0.9} stroke={color} strokeWidth={0.6} />
                    <text x={cx} y={cy - 6} textAnchor="middle" fontSize={8}
                      fontWeight="bold" fill={color} fontFamily="monospace">
                      {tag} {kN}kN
                    </text>
                  </g>
                );
              })}
            </EarthquakeShake>

            {/* Load Path or X-Ray: support reaction arrows */}
            {(loadPath || xRayMode) && (
              <SupportReactionArrows
                state={towerState} result={displayResult} />
            )}

            {/* Per-floor wind and roof-gust arrows — visible in X-Ray or Load Path mode only.
                Both actors and scaledActors come from the snapshot in replay mode so the gust
                label and arrow magnitudes reflect the recorded frame, not the live actor config. */}
            {(xRayMode || loadPath) && (
              <WindFloorArrows
                actors={replayDisplayActors}
                scaledActors={replayDisplayActors}
                state={towerState}
                ramp={effectiveRamp} />
            )}

            {/* Vertical force arrows — visible in X-Ray or Load Path mode only.
                Uses replayDisplayActors so arrow magnitudes match the snapshot. */}
            {(xRayMode || loadPath) && hasStructure && displayResult && !displayResult.isMechanism && (() => {
              const arrows: ReactNode[] = [];
              const allLV = replayDisplayActors.flatMap(a => computeActorLoads(towerState, a));
              towerState.nodes.forEach(node => {
                const p = modelToSVG(node.pos);
                const fy = allLV.filter(lv => lv.nodeId === node.id).reduce((s, lv) => s + lv.fy, 0);
                if (Math.abs(fy) > 100) {
                  arrows.push(
                    <ForceArrow key={`fy-${node.id}`} x={p.x} y={p.y}
                      magnitude={Math.min(35, Math.abs(fy) / 2000)}
                      angle={fy < 0 ? 90 : 270}
                      label={`${(Math.abs(fy) / 1000).toFixed(1)}kN`}
                      color="#7c3aed" scale={1} pulse />,
                  );
                }
              });
              return arrows;
            })()}

            {/* Banana stacks — uses replayDisplayActors so position/count match the recorded frame */}
            {replayDisplayActors.filter(a => a.kind === 'banana' && a.active).map(a => (
              <BananaStack key="banana" actor={a} state={towerState}
                isCollapsed={effectivePhase === 'failed'} reducedMotion={reducedMotion} />
            ))}

            {/* Elephant entry — uses replayDisplayActors; ramp/simTime/simPhase from snapshot */}
            {replayDisplayActors.filter(a => a.kind === 'elephant' && a.active).map(a => (
              <ElephantEntry key="elephant" actor={a} state={towerState} ramp={effectiveRamp}
                simTime={effectiveSimTime} simPhase={effectivePhase} reducedMotion={reducedMotion} />
            ))}

            {/* Wolf sprite — uses replayDisplayActors in replay mode (snapshot actors) so the
                wolf's magnitude/gusting state matches the recorded frame and is immutable from
                post-run actor edits; falls back to raw actors in live mode (existing behaviour) */}
            {(replayMode ? replayDisplayActors : actors).filter(a => a.kind === 'wolf' && a.active).map(a => (
              <WolfSprite key="wolf" actor={a} simTime={effectiveSimTime} ramp={effectiveRamp}
                simPhase={effectivePhase} reducedMotion={reducedMotion} soundEnabled={soundEnabled} />
            ))}

            {/* Monkey sprite — uses replayDisplayActors and snapshot time/ramp/phase */}
            {replayDisplayActors.filter(a => a.kind === 'monkey' && a.active).map(a => (
              <MonkeySprite key="monkey" actor={a} state={towerState} simTime={effectiveSimTime}
                ramp={effectiveRamp} simPhase={effectivePhase} isCollapsed={effectivePhase === 'failed'}
                reducedMotion={reducedMotion} />
            ))}

            {/* Earthquake ground waves — driven from replayDisplayActors; suppressed during replay
                since isPlaying is false and we don't want to re-animate a static frame */}
            {replayDisplayActors.some(a => a.kind === 'earthquake' && a.active && a.magnitude > 0) && isPlaying && !reducedMotion && (
              <text x={CANVAS_W / 2 + Math.sin(effectiveSimTime * 12) * 3} y={GROUND_SVG_Y + 14}
                textAnchor="middle" fontSize="11" fill="#7a6040" fontFamily="Space Mono,monospace">
                ~~~~~~~~~~~~~~~~~~~~~
              </text>
            )}

          </svg>

          {/* ── Companion doll CSS overlay — walks across the canvas ─── */}
          {hasStructure && (() => {
            const activeDoll = getState().dolls[getState().activeDollIndex];
            const bobClass = isPlaying && !reducedMotion ? 'doll-walk-bob' : undefined;
            return (
              <div
                style={{
                  position: 'absolute', bottom: '5%',
                  right: `${dollRightPct}%`,
                  display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4,
                  pointerEvents: 'none', zIndex: 10,
                  transition: reducedMotion ? 'none' : 'right 1.4s cubic-bezier(0.4,0,0.2,1)',
                }}
              >
                {dollSpeech && (
                  <div style={{
                    background: 'white', border: '1.5px solid #e5d9b6',
                    borderRadius: 8, padding: '3px 10px',
                    fontSize: 10, color: '#444', whiteSpace: 'nowrap',
                    boxShadow: '0 1px 4px rgba(0,0,0,0.12)', fontFamily: 'sans-serif',
                  }}>
                    {dollSpeech}
                  </div>
                )}
                <div className={bobClass}>
                  <DollAvatar doll={activeDoll} size={70} showPose={dollPose} />
                </div>
              </div>
            );
          })()}

          {/* Stress Vision / X-Ray legend */}
          {(stressVision || xRayMode) && <StressVisionLegend />}
          {stressVision && !selectedMemberId && (
            <div className="text-[10px] text-gray-400 italic mt-1">Click a member to inspect it.</div>
          )}
          {loadPath && (
            <div className="flex gap-3 text-[10px] mt-1 flex-wrap">
              <span className="flex items-center gap-1">
                <span className="inline-block w-6 h-1 bg-blue-600 rounded" /> Tension
              </span>
              <span className="flex items-center gap-1">
                <span className="inline-block w-6 h-1 bg-orange-500 rounded" /> Compression
              </span>
              <span className="text-gray-400">Glow = relative axial force magnitude</span>
            </div>
          )}
        </div>

        {/* Doll + info panel */}
        <div className="flex flex-col items-center gap-2 min-w-[88px]">
          <DollAvatar doll={getState().dolls[getState().activeDollIndex]} showPose={dollPose} size={48} />
          <div className={`text-xs font-bold text-center px-1 py-0.5 rounded ${
            effectivePhase === 'failed' ? 'text-red-600' : effectivePhase === 'safe' ? 'text-green-600' :
            effectivePhase === 'warning' ? 'text-orange-600' : 'text-gray-500'}`}>
            {replayMode ? '🎬 Replay' :
             effectivePhase === 'idle' ? 'Ready' : effectivePhase === 'playing' ? 'Testing...' :
             effectivePhase === 'warning' ? 'Watch out!' : effectivePhase === 'failed' ? 'Failed!' : 'Safe!'}
          </div>

          {displayResult && !displayResult.isMechanism && (
            <>
              <div className="text-center">
                <div className="text-[9px] text-gray-400 uppercase tracking-wide">SF</div>
                <div className={`text-base font-bold font-mono ${
                  displayResult.safetyFactor >= 1.5 ? 'text-green-600' :
                  displayResult.safetyFactor >= 1.0 ? 'text-orange-500' : 'text-red-600'}`}>
                  {displayResult.safetyFactor.toFixed(2)}
                </div>
              </div>
              {maxUtil > 0.05 && (
                <div className="text-center">
                  <div className="text-[9px] text-gray-400 uppercase tracking-wide">Max util</div>
                  <div className="text-sm font-bold font-mono" style={{ color: utilColor(maxUtil) }}>
                    {(maxUtil * 100).toFixed(0)}%
                  </div>
                </div>
              )}
              {trueMmDisp > 0.001 && (
                <div className="text-center">
                  <div className="text-[9px] text-gray-400 uppercase tracking-wide">Disp</div>
                  <div className="text-xs font-mono text-blue-600">
                    {trueMmDisp.toFixed(2)}mm
                  </div>
                  <div className="text-[8px] text-gray-400">{dispMag}x visual</div>
                </div>
              )}
            </>
          )}
          {displayResult?.isMechanism && (
            <div className="text-xs text-red-600 font-bold text-center">Mechanism!</div>
          )}

          {/* Active load summary — visibility and magnitudes both use replayDisplayActors
              so clearing/editing actors after a run does not corrupt the replay panel */}
          {replayDisplayActors.some(a => a.active) && effectiveRamp > 0 && (
            <div className="text-[9px] text-gray-400 text-center mt-1 space-y-0.5">
              {replayDisplayActors.filter(a => a.active && a.magnitude > 0).map(a => {
                const meta = ACTOR_META[a.kind];
                const loads = computeActorLoads(towerState, a); // magnitude already scaled
                const totalF = loads.reduce((s, lv) => s + Math.sqrt(lv.fx ** 2 + lv.fy ** 2), 0);
                return totalF > 0.1 ? (
                  <div key={a.kind}>{meta?.emoji} {(totalF / 1000).toFixed(2)} kN</div>
                ) : null;
              })}
            </div>
          )}
        </div>
      </div>

      {/* ── Normal utilization legend (when Stress Vision off) ── */}
      {!stressVision && !loadPath && (
        <div className="flex gap-2 text-xs flex-wrap">
          {[
            { color: '#22c55e', label: 'Safe (<50%)' },
            { color: '#eab308', label: '50-80%' },
            { color: '#f97316', label: '80-95%' },
            { color: '#dc2626', label: '95-100%' },
            { color: '#7f1d1d', label: 'Failed' },
          ].map(({ color, label }) => (
            <div key={label} className="flex items-center gap-1">
              <div className="w-3 h-3 rounded-sm flex-shrink-0" style={{ background: color }} />
              <span className="text-gray-500">{label}</span>
            </div>
          ))}
          <span className="text-gray-400 italic text-[10px]">
            Members shown in material color; bands show utilization
          </span>
        </div>
      )}

    </div>
  );
}
