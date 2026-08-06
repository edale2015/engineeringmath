/**
 * TestTab.tsx — Animated test panel for the Candy Tower project.
 *
 * Phase 4 — Task #24: every load actor exposes all spec-required parameters
 * (story/floor selector, push direction, gust variation, elephant count + mass preset,
 * banana count + floor, lightning target + damage fraction, earthquake Mw + distance +
 * soil type + direction).  Each actor follows a discrete animation-phase state machine.
 */

import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import type { ReactNode } from 'react';
import DollAvatar from './DollAvatar';
import ForceArrow from './ForceArrow';
import { getState } from '@/lib/stateStore';
import { modelToSVG, CANVAS_W, CANVAS_H, GROUND_SVG_Y } from '@/lib/engines/trussHelpers';
import {
  applyLoadActors, computeActorLoads, findFailurePoint,
} from '@/lib/engines/loadActors';
import { solve } from '@/lib/engines/trussEngine';
import type { TowerState, SolverResult, LoadActorState, FailureResult } from '@/lib/engines/towerModel';

// ─── Constants ─────────────────────────────────────────────────────────────────
const RAMP_DURATION_S = 8;
const TICK_MS = 100;
const DISP_MAGNIFICATION = 120;

// ─── Animation phase helpers ───────────────────────────────────────────────────
type AnimPhase = 'idle' | 'approaching' | 'preparing' | 'acting' | 'reacting';

function actorPhase(ramp: number, isPlaying: boolean): AnimPhase {
  if (!isPlaying && ramp === 0) return 'idle';
  if (ramp < 0.15) return 'approaching';
  if (ramp < 0.4)  return 'preparing';
  if (ramp < 0.95) return 'acting';
  return 'reacting';
}

// ─── Derived story list from tower ────────────────────────────────────────────
function getStoryLevels(state: TowerState): number[] {
  const sup = new Set(state.supports.map(s => s.nodeId));
  const freeYs = state.nodes
    .filter(n => !sup.has(n.id))
    .map(n => Math.round(n.pos.y * 10) / 10);
  return [...new Set(freeYs)].sort((a, b) => a - b);
}

// ─── Default actors with full params ──────────────────────────────────────────
function defaultActors(): LoadActorState[] {
  return [
    { kind: 'monkey',     active: false, magnitude: 3_000, targetStory: 2,
      params: { direction: 1 } },
    { kind: 'wolf',       active: false, magnitude: 20,    targetStory: 0,
      params: { direction: 1, gusting: 0 } },
    { kind: 'elephant',   active: false, magnitude: 1,     targetStory: 0,
      params: { massPreset: 1, floor: -1 } },          // -1 = roof
    { kind: 'banana',     active: false, magnitude: 5,     targetStory: 0,
      params: { floor: -1 } },                          // -1 = roof
    { kind: 'wind-left',  active: false, magnitude: 2_000, targetStory: 0, params: {} },
    { kind: 'wind-right', active: false, magnitude: 2_000, targetStory: 0, params: {} },
    { kind: 'wind-roof',  active: false, magnitude: 1_500, targetStory: 0, params: {} },
    { kind: 'earthquake', active: false, magnitude: 6,     targetStory: 0,
      params: { distanceKm: 20, soilType: 1, direction: 1 } },
    { kind: 'lightning',  active: false, magnitude: 1,     targetStory: 0,
      params: { targetMemberIndex: 0, damageFraction: 0.5 } },
  ];
}

// ─── Actor metadata ────────────────────────────────────────────────────────────
const ACTOR_META: Record<string, {
  emoji: string; label: string; unit: string; min: number; max: number; step: number;
}> = {
  'monkey':     { emoji: '🐒', label: 'Monkey Push',   unit: 'N',   min: 100,  max: 15_000, step: 100 },
  'wolf':       { emoji: '🐺', label: 'Wolf Wind',     unit: 'm/s', min: 1,    max: 40,     step: 1   },
  'elephant':   { emoji: '🐘', label: 'Elephants',     unit: '×',   min: 1,    max: 6,      step: 1   },
  'banana':     { emoji: '🍌', label: 'Banana Cargo',  unit: '×',   min: 1,    max: 12,     step: 1   },
  'wind-left':  { emoji: '🌬️', label: 'Wind ←',       unit: 'N',   min: 100,  max: 20_000, step: 100 },
  'wind-right': { emoji: '💨', label: 'Wind →',       unit: 'N',   min: 100,  max: 20_000, step: 100 },
  'wind-roof':  { emoji: '🌀', label: 'Roof Gust ↓',  unit: 'N',   min: 100,  max: 10_000, step: 100 },
  'earthquake': { emoji: '🌍', label: 'Earthquake',   unit: 'Mw',  min: 4,    max: 9,      step: 0.1 },
  'lightning':  { emoji: '⚡', label: 'Lightning',    unit: '%',   min: 10,   max: 90,     step: 5   },
};

const SOIL_LABELS = ['Rock (hard)', 'Firm soil', 'Soft soil', 'Very soft'];
const MASS_LABELS = ['Small (25 kN)', 'Medium (50 kN)', 'Large (100 kN)'];

// ─── Deformed SVG helper ───────────────────────────────────────────────────────
function deformedSVG(
  nodeId: string, base: TowerState, result: SolverResult | null, mag: number,
): { x: number; y: number } {
  const node = base.nodes.find(n => n.id === nodeId);
  if (!node) return { x: 0, y: 0 };
  const disp = result?.displacements?.[nodeId];
  if (!disp || result?.isMechanism) return modelToSVG(node.pos);
  return modelToSVG({ x: node.pos.x + disp.x * mag, y: node.pos.y + disp.y * mag });
}

// ─── Utilization → color ───────────────────────────────────────────────────────
function utilColor(util: number): string {
  if (util >= 1.0) return '#dc2626';
  if (util >= 0.8) return '#f97316';
  if (util >= 0.5) return '#eab308';
  return '#22c55e';
}

// ─── Crack overlay ─────────────────────────────────────────────────────────────
function CrackOverlay({ x1, y1, x2, y2 }: { x1: number; y1: number; x2: number; y2: number }) {
  const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
  const dx = (x2 - x1) * 0.12, dy = (y2 - y1) * 0.12;
  return (
    <g>
      <line x1={x1} y1={y1} x2={mx - dy} y2={my + dx} stroke="#fff" strokeWidth="3" strokeLinecap="round" />
      <line x1={mx - dy} y1={my + dx} x2={mx + dy} y2={my - dx} stroke="#fff" strokeWidth="3" strokeLinecap="round" />
      <line x1={mx + dy} y1={my - dx} x2={x2} y2={y2} stroke="#fff" strokeWidth="3" strokeLinecap="round" />
    </g>
  );
}

// ─── Per-floor wind arrows ─────────────────────────────────────────────────────
function WindFloorArrows({
  actors, state, ramp,
}: { actors: LoadActorState[]; state: TowerState; ramp: number }) {
  const windActors = actors.filter(a => a.active && a.magnitude > 0 &&
    (a.kind === 'wind-left' || a.kind === 'wind-right' || a.kind === 'wolf'));
  if (windActors.length === 0) return null;

  const arrows: ReactNode[] = [];
  const sup = new Set(state.supports.map(s => s.nodeId));

  windActors.forEach(actor => {
    const loadsForActor = computeActorLoads(state, { ...actor, magnitude: actor.magnitude * ramp });
    loadsForActor.forEach(lv => {
      const node = state.nodes.find(n => n.id === lv.nodeId);
      if (!node || sup.has(node.id) || Math.abs(lv.fx) < 1) return;
      const svgPos = modelToSVG(node.pos);
      const isRight = lv.fx > 0;
      const arrowLen = Math.min(35, Math.abs(lv.fx) / 200);
      const x1 = isRight ? svgPos.x - arrowLen : svgPos.x + arrowLen;
      arrows.push(
        <g key={`wind-${actor.kind}-${lv.nodeId}`}>
          <line
            x1={x1} y1={svgPos.y}
            x2={svgPos.x} y2={svgPos.y}
            stroke={actor.kind === 'wolf' ? '#9333ea' : '#2563eb'}
            strokeWidth={2} strokeLinecap="round"
            markerEnd="url(#arrow-wind)"
          />
          <text x={isRight ? x1 - 4 : x1 + 4} y={svgPos.y - 5}
            fontSize="8" fill="#1d4ed8" textAnchor={isRight ? 'end' : 'start'}>
            {(Math.abs(lv.fx) / 1000).toFixed(1)}kN
          </text>
        </g>,
      );
    });
  });

  return (
    <>
      <defs>
        <marker id="arrow-wind" markerWidth="6" markerHeight="5" refX="6" refY="2.5" orient="auto">
          <polygon points="0 0, 6 2.5, 0 5" fill="#2563eb" />
        </marker>
      </defs>
      {arrows}
    </>
  );
}

// ─── Stacking banana bundles ───────────────────────────────────────────────────
function BananaStack({
  actor, state, ramp,
}: { actor: LoadActorState; state: TowerState; ramp: number }) {
  if (!actor.active || actor.magnitude <= 0) return null;
  const targetY = actor.params?.floor !== undefined && actor.params.floor >= 0
    ? actor.params.floor : null;
  const sup = new Set(state.supports.map(s => s.nodeId));
  const freeNodes = state.nodes.filter(n => !sup.has(n.id));
  if (freeNodes.length === 0) return null;

  let floorNodes = targetY !== null
    ? freeNodes.filter(n => Math.abs(n.pos.y - targetY) < 0.6)
    : (() => {
        const maxY = Math.max(...freeNodes.map(n => n.pos.y));
        return freeNodes.filter(n => Math.abs(n.pos.y - maxY) < 0.01);
      })();
  if (floorNodes.length === 0) floorNodes = freeNodes;

  const centerNode = floorNodes.reduce((a, b) => {
    const da = Math.abs(a.pos.x); const db = Math.abs(b.pos.x);
    return da < db ? a : b;
  });
  const svgPos = modelToSVG(centerNode.pos);
  const visibleCount = Math.ceil(actor.magnitude * ramp);
  const totalWeight = (actor.magnitude * 1.5 * ramp).toFixed(1);

  return (
    <g>
      {Array.from({ length: Math.min(visibleCount, 12) }).map((_, i) => (
        <text key={i} x={svgPos.x + (i % 4) * 14 - 21} y={svgPos.y - 16 - Math.floor(i / 4) * 14}
          fontSize="12" textAnchor="middle">🍌</text>
      ))}
      {ramp > 0.05 && (
        <text x={svgPos.x} y={svgPos.y - 16 - Math.ceil(actor.magnitude / 4) * 14 - 6}
          fontSize="10" textAnchor="middle" fill="#78350f" fontWeight="bold">
          ×{Math.round(actor.magnitude)} ({totalWeight} kN)
        </text>
      )}
    </g>
  );
}

// ─── Elephant entry animation ──────────────────────────────────────────────────
function ElephantEntry({
  actor, state, ramp,
}: { actor: LoadActorState; state: TowerState; ramp: number }) {
  if (!actor.active || actor.magnitude <= 0) return null;
  const targetY = actor.params?.floor !== undefined && actor.params.floor >= 0
    ? actor.params.floor : null;
  const sup = new Set(state.supports.map(s => s.nodeId));
  const freeNodes = state.nodes.filter(n => !sup.has(n.id));
  if (freeNodes.length === 0) return null;

  let floorNodes = targetY !== null
    ? freeNodes.filter(n => Math.abs(n.pos.y - targetY) < 0.6)
    : (() => {
        const maxY = Math.max(...freeNodes.map(n => n.pos.y));
        return freeNodes.filter(n => Math.abs(n.pos.y - maxY) < 0.01);
      })();
  if (floorNodes.length === 0) floorNodes = freeNodes;

  const centerSVG = modelToSVG(floorNodes.reduce((a, b) => {
    const da = Math.abs(a.pos.x); const db = Math.abs(b.pos.x); return da < db ? a : b;
  }).pos);
  const count = Math.round(actor.magnitude);
  const visibleCount = Math.ceil(count * ramp);
  const massPreset = actor.params?.massPreset ?? 1;
  const presetWeights = [25, 50, 100];
  const weightKN = presetWeights[Math.max(0, Math.min(2, Math.round(massPreset)))];

  return (
    <g>
      {Array.from({ length: visibleCount }).map((_, i) => (
        <text key={i} x={centerSVG.x + (i - (visibleCount - 1) / 2) * 22} y={centerSVG.y - 14}
          fontSize="18" textAnchor="middle">🐘</text>
      ))}
      {visibleCount > 0 && (
        <text x={centerSVG.x} y={centerSVG.y - 35}
          fontSize="10" textAnchor="middle" fill="#1e3a5f" fontWeight="bold">
          {visibleCount}×{weightKN}kN = {(visibleCount * weightKN).toFixed(0)}kN
        </text>
      )}
    </g>
  );
}

// ─── Lightning bolt ────────────────────────────────────────────────────────────
function LightningBolt({
  actor, state, ramp, simTime,
}: { actor: LoadActorState; state: TowerState; ramp: number; simTime: number }) {
  if (!actor.active || ramp < 0.1) return null;
  const activeMembers = state.members.filter(m => m.active && !m.isGhost);
  const idx = Math.floor(actor.params?.targetMemberIndex ?? 0);
  const target = activeMembers[Math.max(0, Math.min(idx, activeMembers.length - 1))];
  if (!target) return null;
  const nA = state.nodes.find(n => n.id === target.nodeAId);
  const nB = state.nodes.find(n => n.id === target.nodeBId);
  if (!nA || !nB) return null;
  const svgA = modelToSVG(nA.pos);
  const svgB = modelToSVG(nB.pos);
  const mx = (svgA.x + svgB.x) / 2;
  const my = (svgA.y + svgB.y) / 2;
  const blink = (Math.floor(simTime * 3) % 2 === 0);
  const damagePercent = Math.round((actor.params?.damageFraction ?? 0.5) * 100);

  return (
    <g opacity={blink ? 1 : 0.4}>
      {/* Storm cloud */}
      <ellipse cx={mx} cy={30} rx={30} ry={16} fill="#4b5563" opacity={0.9} />
      <ellipse cx={mx - 18} cy={36} rx={18} ry={12} fill="#374151" />
      <ellipse cx={mx + 18} cy={36} rx={18} ry={12} fill="#374151" />
      {/* Bolt path */}
      <polyline
        points={`${mx},46 ${mx - 8},${my - 20} ${mx + 6},${my - 20} ${mx},${my}`}
        stroke="#fef08a" strokeWidth={blink ? 3 : 1.5} fill="none" strokeLinejoin="round"
      />
      {/* Glow on struck member */}
      <line x1={svgA.x} y1={svgA.y} x2={svgB.x} y2={svgB.y}
        stroke="#fef08a" strokeWidth={blink ? 6 : 2} opacity={0.7} strokeLinecap="round" />
      {/* Damage label */}
      <rect x={mx - 42} y={my + 8} width={84} height={16} rx={4}
        fill="#7f1d1d" opacity={0.85} />
      <text x={mx} y={my + 18} fontSize="9" textAnchor="middle" fill="#fca5a5" fontWeight="bold">
        ⚠ -{damagePercent}% strength (educational)
      </text>
    </g>
  );
}

// ─── Earthquake shake transform ────────────────────────────────────────────────
function EarthquakeShake({
  actor, simTime, children,
}: { actor: LoadActorState | undefined; simTime: number; children: ReactNode }) {
  if (!actor?.active) return <>{children}</>;
  const amp = Math.min(6, (actor.magnitude - 4) * 1.5);
  const shakeX = Math.sin(simTime * 10) * amp;
  const shakeY = Math.cos(simTime * 7) * amp * 0.4;
  return (
    <g transform={`translate(${shakeX},${shakeY})`}>{children}</g>
  );
}

// ─── Wolf cheeks animation ─────────────────────────────────────────────────────
function WolfSprite({
  actor, simTime, ramp,
}: { actor: LoadActorState; simTime: number; ramp: number }) {
  if (!actor.active) return null;
  const phase = actorPhase(ramp, ramp > 0);
  const isRight = (actor.params?.direction ?? 1) > 0;
  const walkX = phase === 'approaching' ? Math.sin(simTime * 4) * 4 : 0;
  const cheekScale = phase === 'preparing' ? 1.3 : 1;
  const x = isRight ? 24 + walkX : CANVAS_W - 24 - walkX;
  const y = GROUND_SVG_Y - 30;
  const isGusting = (actor.params?.gusting ?? 0) > 0;
  const gustAlpha = isGusting ? (0.5 + 0.5 * Math.abs(Math.sin(simTime * 4))) : 1;

  return (
    <g opacity={gustAlpha}>
      <text x={x} y={y} fontSize="28" textAnchor="middle" dominantBaseline="middle"
        style={{ transform: `scale(${cheekScale})`, transformOrigin: `${x}px ${y}px` }}>
        🐺
      </text>
      {phase === 'acting' && (
        <text x={x + (isRight ? 30 : -30)} y={y}
          fontSize="14" textAnchor="middle" dominantBaseline="middle">
          {isGusting ? '💨💨' : '💨'}
        </text>
      )}
      <text x={x} y={y + 22} fontSize="8" textAnchor="middle" fill="#6b21a8">
        {actor.magnitude}m/s
      </text>
    </g>
  );
}

// ─── Monkey sprite ─────────────────────────────────────────────────────────────
function MonkeySprite({
  actor, state, simTime, ramp,
}: { actor: LoadActorState; state: TowerState; simTime: number; ramp: number }) {
  if (!actor.active) return null;
  const sup = new Set(state.supports.map(s => s.nodeId));
  const freeNodes = state.nodes.filter(n => !sup.has(n.id));
  const storyNodes = freeNodes.filter(n => Math.abs(n.pos.y - actor.targetStory) < 0.8);
  const targetNodes = storyNodes.length > 0 ? storyNodes : freeNodes;
  if (targetNodes.length === 0) return null;

  const isRight = (actor.params?.direction ?? 1) < 0;  // negative direction means push from right
  const edge = isRight
    ? targetNodes.reduce((a, b) => a.pos.x >= b.pos.x ? a : b)
    : targetNodes.reduce((a, b) => a.pos.x <= b.pos.x ? a : b);
  const edgeSVG = modelToSVG(edge.pos);

  const phase = actorPhase(ramp, ramp > 0);
  const walkOffset = phase === 'approaching'
    ? (isRight ? 80 : -80) * (1 - ramp / 0.15)
    : phase === 'preparing' ? (isRight ? 36 : -36)
    : (isRight ? 30 : -30);
  const walkX = Math.sin(simTime * 5) * (phase === 'approaching' ? 5 : 0);
  const x = edgeSVG.x + walkOffset + walkX;
  const y = edgeSVG.y;

  return (
    <g>
      <text x={x} y={y} fontSize="22" textAnchor="middle" dominantBaseline="middle">🐒</text>
      {phase === 'acting' && (
        <>
          <line x1={x} y1={y} x2={edgeSVG.x} y2={edgeSVG.y}
            stroke="#f97316" strokeWidth={2} strokeDasharray="3,2" />
          <text x={(x + edgeSVG.x) / 2} y={y - 12}
            fontSize="9" textAnchor="middle" fill="#c2410c" fontWeight="bold">
            {(actor.magnitude * ramp / 1000).toFixed(1)} kN
          </text>
        </>
      )}
      {phase === 'reacting' && (
        <text x={x} y={y - 24} fontSize="11" textAnchor="middle">
          {ramp >= 1 ? '😮' : '💪'}
        </text>
      )}
    </g>
  );
}

// ─── Actor control panel ───────────────────────────────────────────────────────
function ActorControlPanel({
  actor, storyLevels, memberCount, onUpdate,
}: {
  actor: LoadActorState;
  storyLevels: number[];
  memberCount: number;
  onUpdate: (kind: string, patch: Partial<LoadActorState>) => void;
}) {
  const meta = ACTOR_META[actor.kind];
  if (!meta) return null;

  const setParam = (key: string, value: number) =>
    onUpdate(actor.kind, { params: { ...actor.params, [key]: value } });

  const floorOptions = [
    { label: 'Roof', value: -1 },
    ...storyLevels.map(y => ({ label: `Floor y=${y.toFixed(1)}m`, value: y })),
  ];

  return (
    <div className="ml-7 mt-0.5 flex flex-col gap-1 text-xs">
      {/* Magnitude / main value */}
      <div className="flex items-center gap-1">
        <span className="text-gray-400 w-14 shrink-0">
          {actor.kind === 'elephant' ? 'Count' :
           actor.kind === 'banana' ? 'Bundles' :
           actor.kind === 'wolf' ? 'Wind speed' :
           actor.kind === 'lightning' ? 'Damage' :
           actor.kind === 'earthquake' ? 'Magnitude' : 'Force'}
        </span>
        {(actor.kind === 'elephant' || actor.kind === 'banana') ? (
          <div className="flex items-center gap-1">
            <button
              className="w-5 h-5 rounded bg-gray-200 text-gray-700 font-bold leading-none flex items-center justify-center hover:bg-gray-300"
              onClick={() => onUpdate(actor.kind, { magnitude: Math.max(meta.min, actor.magnitude - meta.step) })}
            >−</button>
            <span className="w-6 text-center font-bold">{Math.round(actor.magnitude)}</span>
            <button
              className="w-5 h-5 rounded bg-gray-200 text-gray-700 font-bold leading-none flex items-center justify-center hover:bg-gray-300"
              onClick={() => onUpdate(actor.kind, { magnitude: Math.min(meta.max, actor.magnitude + meta.step) })}
            >+</button>
          </div>
        ) : (
          <div className="flex items-center gap-1 flex-1">
            <input type="range" min={meta.min} max={meta.max} step={meta.step}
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

      {/* Monkey-specific: story + direction */}
      {actor.kind === 'monkey' && (
        <>
          <div className="flex items-center gap-1">
            <span className="text-gray-400 w-14 shrink-0">Story</span>
            <select
              value={actor.targetStory}
              onChange={e => onUpdate(actor.kind, { targetStory: Number(e.target.value) })}
              className="text-xs border rounded px-1 py-0.5 flex-1"
            >
              {storyLevels.map(y => (
                <option key={y} value={y}>y = {y.toFixed(1)} m</option>
              ))}
            </select>
          </div>
          <div className="flex items-center gap-1">
            <span className="text-gray-400 w-14 shrink-0">Direction</span>
            <div className="flex gap-1">
              {([1, -1] as const).map(d => (
                <button key={d}
                  onClick={() => setParam('direction', d)}
                  className={`px-2 py-0.5 rounded text-xs font-semibold transition ${
                    (actor.params?.direction ?? 1) === d
                      ? 'bg-primary text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                  }`}
                >
                  {d === 1 ? '→ Push right' : '← Push left'}
                </button>
              ))}
            </div>
          </div>
        </>
      )}

      {/* Wolf-specific: direction + gusting */}
      {actor.kind === 'wolf' && (
        <>
          <div className="flex items-center gap-1">
            <span className="text-gray-400 w-14 shrink-0">Direction</span>
            <div className="flex gap-1">
              {([1, -1] as const).map(d => (
                <button key={d}
                  onClick={() => setParam('direction', d)}
                  className={`px-2 py-0.5 rounded text-xs font-semibold transition ${
                    (actor.params?.direction ?? 1) === d
                      ? 'bg-primary text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                  }`}
                >
                  {d === 1 ? '→ L-to-R' : '← R-to-L'}
                </button>
              ))}
            </div>
          </div>
          <div className="flex items-center gap-1">
            <span className="text-gray-400 w-14 shrink-0">Pattern</span>
            <div className="flex gap-1">
              {[0, 1].map(g => (
                <button key={g}
                  onClick={() => setParam('gusting', g)}
                  className={`px-2 py-0.5 rounded text-xs font-semibold transition ${
                    (actor.params?.gusting ?? 0) === g
                      ? 'bg-primary text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                  }`}
                >
                  {g === 0 ? '〰 Steady' : '💨 Gusting'}
                </button>
              ))}
            </div>
          </div>
        </>
      )}

      {/* Elephant-specific: mass preset + floor */}
      {actor.kind === 'elephant' && (
        <>
          <div className="flex items-center gap-1">
            <span className="text-gray-400 w-14 shrink-0">Mass</span>
            <div className="flex flex-col gap-0.5 flex-1">
              {MASS_LABELS.map((label, i) => (
                <button key={i}
                  onClick={() => setParam('massPreset', i)}
                  className={`px-2 py-0.5 rounded text-xs font-semibold transition text-left ${
                    Math.round(actor.params?.massPreset ?? 1) === i
                      ? 'bg-primary text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <div className="flex items-center gap-1">
            <span className="text-gray-400 w-14 shrink-0">Floor</span>
            <select
              value={actor.params?.floor ?? -1}
              onChange={e => setParam('floor', Number(e.target.value))}
              className="text-xs border rounded px-1 py-0.5 flex-1"
            >
              {floorOptions.map(o => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </select>
          </div>
        </>
      )}

      {/* Banana-specific: floor */}
      {actor.kind === 'banana' && (
        <div className="flex items-center gap-1">
          <span className="text-gray-400 w-14 shrink-0">Floor</span>
          <select
            value={actor.params?.floor ?? -1}
            onChange={e => setParam('floor', Number(e.target.value))}
            className="text-xs border rounded px-1 py-0.5 flex-1"
          >
            {floorOptions.map(o => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </select>
        </div>
      )}

      {/* Earthquake-specific: distance + soil + direction */}
      {actor.kind === 'earthquake' && (
        <>
          <div className="flex items-center gap-1">
            <span className="text-gray-400 w-14 shrink-0">Distance</span>
            <input type="range" min={5} max={500} step={5}
              value={actor.params?.distanceKm ?? 20}
              onChange={e => setParam('distanceKm', Number(e.target.value))}
              className="flex-1 accent-primary h-1.5" />
            <span className="text-gray-500 w-12 text-right">{actor.params?.distanceKm ?? 20} km</span>
          </div>
          <div className="flex items-center gap-1">
            <span className="text-gray-400 w-14 shrink-0">Ground</span>
            <div className="flex flex-col gap-0.5 flex-1">
              {SOIL_LABELS.map((label, i) => (
                <button key={i}
                  onClick={() => setParam('soilType', i)}
                  className={`px-2 py-0.5 rounded text-xs font-semibold transition text-left ${
                    Math.round(actor.params?.soilType ?? 1) === i
                      ? 'bg-primary text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <div className="flex items-center gap-1">
            <span className="text-gray-400 w-14 shrink-0">Shaking</span>
            <div className="flex gap-1">
              {([1, -1] as const).map(d => (
                <button key={d}
                  onClick={() => setParam('direction', d)}
                  className={`px-2 py-0.5 rounded text-xs font-semibold transition ${
                    (actor.params?.direction ?? 1) === d
                      ? 'bg-primary text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                  }`}
                >
                  {d === 1 ? '→ Right' : '← Left'}
                </button>
              ))}
            </div>
          </div>
        </>
      )}

      {/* Lightning-specific: target member + damage fraction */}
      {actor.kind === 'lightning' && (
        <>
          <div className="flex items-center gap-1">
            <span className="text-gray-400 w-14 shrink-0">Target</span>
            <input type="range" min={0} max={Math.max(0, memberCount - 1)} step={1}
              value={actor.params?.targetMemberIndex ?? 0}
              onChange={e => setParam('targetMemberIndex', Number(e.target.value))}
              className="flex-1 accent-primary h-1.5" />
            <span className="text-gray-500 w-10 text-right">#{Math.round(actor.params?.targetMemberIndex ?? 0) + 1}</span>
          </div>
          <div className="flex items-center gap-1">
            <span className="text-gray-400 w-14 shrink-0">Damage</span>
            <input type="range" min={0.05} max={0.95} step={0.05}
              value={actor.params?.damageFraction ?? 0.5}
              onChange={e => setParam('damageFraction', Number(e.target.value))}
              className="flex-1 accent-primary h-1.5" />
            <span className="text-gray-500 w-10 text-right">
              {Math.round((actor.params?.damageFraction ?? 0.5) * 100)}%
            </span>
          </div>
          <div className="text-[9px] text-amber-600 italic">Simplified educational model</div>
        </>
      )}
    </div>
  );
}

// ─── Main component ────────────────────────────────────────────────────────────
interface TestTabProps {
  towerState: TowerState;
}

type SimPhase = 'idle' | 'playing' | 'warning' | 'failed' | 'safe';

export default function TestTab({ towerState }: TestTabProps) {
  const [actors, setActors] = useState<LoadActorState[]>(defaultActors);
  const [ramp, setRamp] = useState(0);
  const [simTime, setSimTime] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isSlowMo, setIsSlowMo] = useState(false);
  const [phase, setPhase] = useState<SimPhase>('idle');
  const [liveResult, setLiveResult] = useState<SolverResult | null>(null);
  const [failureResult, setFailureResult] = useState<FailureResult | null>(null);
  const [failureSearching, setFailureSearching] = useState(false);
  const intervalRef = useRef<number | null>(null);

  // Derived values
  const activeMembers = towerState.members.filter(m => m.active && !m.isGhost);
  const hasStructure = activeMembers.length >= 2;
  const storyLevels = useMemo(() => getStoryLevels(towerState), [towerState]);
  const earthquakeActor = actors.find(a => a.kind === 'earthquake' && a.active);

  // Solve on ramp/actor change
  useEffect(() => {
    if (!hasStructure) { setLiveResult(null); return; }
    const scaledActors = actors.map(a => ({ ...a, magnitude: a.magnitude * ramp }));
    const loaded = applyLoadActors(towerState, scaledActors);
    const result = solve(loaded);
    setLiveResult(result);

    if (ramp === 0 || !isPlaying) {
      setPhase(p => (p === 'failed' || p === 'safe' ? p : 'idle'));
    } else if (result.isMechanism || result.safetyFactor < 1.0) {
      setPhase('failed');
    } else {
      const maxUtil = Object.values(result.members).reduce((mx, r) => Math.max(mx, r.utilization), 0);
      setPhase(maxUtil >= 0.8 ? 'warning' : 'playing');
    }
  }, [ramp, actors, towerState, hasStructure, isPlaying]);

  // Animation loop
  useEffect(() => {
    if (!isPlaying) {
      if (intervalRef.current) clearInterval(intervalRef.current);
      intervalRef.current = null;
      return;
    }
    if (phase === 'failed') { setIsPlaying(false); return; }

    const reducedMotion = getState().preferences.reducedMotion;
    const tickRate = (isSlowMo || reducedMotion) ? TICK_MS * 4 : TICK_MS;
    const rampStep = tickRate / (RAMP_DURATION_S * 1000);

    intervalRef.current = window.setInterval(() => {
      setSimTime(t => t + tickRate / 1000);
      setRamp(r => {
        const next = Math.min(1, r + rampStep);
        if (next >= 1) { setIsPlaying(false); setPhase(p => (p === 'failed' ? p : 'safe')); return 1; }
        return next;
      });
    }, tickRate);

    return () => { if (intervalRef.current) clearInterval(intervalRef.current); };
  }, [isPlaying, isSlowMo, phase]);

  useEffect(() => { if (phase === 'failed') setIsPlaying(false); }, [phase]);

  const handlePlay    = useCallback(() => { if (phase !== 'failed' && phase !== 'safe') setIsPlaying(true); }, [phase]);
  const handlePause   = useCallback(() => setIsPlaying(false), []);
  const handleStep    = useCallback(() => {
    setIsPlaying(false);
    setRamp(r => Math.min(1, r + 0.05));
    setSimTime(t => t + 0.1);
  }, []);
  const handleReset   = useCallback(() => {
    setIsPlaying(false); setRamp(0); setSimTime(0);
    setPhase('idle'); setLiveResult(null); setFailureResult(null);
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

  const updateActor = useCallback((kind: string, patch: Partial<LoadActorState>) => {
    setActors(prev => prev.map(a => a.kind === kind ? { ...a, ...patch } : a));
  }, []);

  const toggleActor = useCallback((kind: string) => {
    setActors(prev => prev.map(a => a.kind === kind ? { ...a, active: !a.active } : a));
  }, []);

  // Doll pose
  const maxUtil = liveResult && !liveResult.isMechanism
    ? Object.values(liveResult.members).reduce((mx, r) => Math.max(mx, r.utilization), 0) : 0;
  let dollPose: 'idle' | 'inspect' | 'wave' | 'celebrate' = 'idle';
  if (phase === 'failed') dollPose = 'wave';
  else if (phase === 'safe' && ramp >= 1) dollPose = 'celebrate';
  else if (phase === 'warning' || maxUtil >= 0.8) dollPose = 'wave';
  else if (isPlaying) dollPose = 'inspect';

  // Phase banner
  const phaseBanner = (() => {
    if (!hasStructure) return null;
    if (phase === 'failed') return { bg: 'bg-red-100 border-red-300', icon: '💥', text: 'Tower failed! Add more bracing.' };
    if (phase === 'safe')   return { bg: 'bg-green-100 border-green-300', icon: '🏆', text: `Standing strong! SF = ${liveResult?.safetyFactor.toFixed(2) ?? '—'}` };
    if (phase === 'warning') return { bg: 'bg-orange-100 border-orange-300', icon: '⚠️', text: 'High stress — close to failure!' };
    if (phase === 'playing') return { bg: 'bg-blue-50 border-blue-200', icon: '🔬', text: `Loading… ${(ramp * 100).toFixed(0)}%` };
    return null;
  })();

  if (!hasStructure) {
    return (
      <div className="flex flex-col items-center justify-center h-full py-16 space-y-3 text-center">
        <div className="text-5xl">🏗️</div>
        <div className="text-lg font-bold text-gray-700">No tower built yet!</div>
        <p className="text-sm text-muted-foreground max-w-xs">
          Go to the <strong>Build</strong> tab and place some columns, beams, and diagonal braces.
          Then come back here to test it.
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3 p-2">

      {/* ── Toolbar ── */}
      <div className="flex items-center gap-2 flex-wrap">
        <button onClick={handlePlay} disabled={isPlaying || phase === 'failed' || phase === 'safe'}
          className="px-3 py-1.5 rounded-lg bg-green-500 text-white font-bold text-sm disabled:opacity-40 hover:bg-green-600 transition">
          ▶ Play
        </button>
        <button onClick={handlePause} disabled={!isPlaying}
          className="px-3 py-1.5 rounded-lg bg-yellow-500 text-white font-bold text-sm disabled:opacity-40 hover:bg-yellow-600 transition">
          ⏸ Pause
        </button>
        <button onClick={handleStep} disabled={isPlaying || phase === 'failed' || phase === 'safe'}
          className="px-3 py-1.5 rounded-lg bg-blue-500 text-white font-bold text-sm disabled:opacity-40 hover:bg-blue-600 transition">
          ⏭ Step
        </button>
        <button onClick={handleReset}
          className="px-3 py-1.5 rounded-lg bg-gray-400 text-white font-bold text-sm hover:bg-gray-500 transition">
          ↺ Reset
        </button>
        <button onClick={() => setIsSlowMo(s => !s)}
          className={`px-3 py-1.5 rounded-lg font-bold text-sm transition ${isSlowMo ? 'bg-purple-500 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'}`}>
          🐢 Slow Mo
        </button>
        <div className="flex-1" />
        <button onClick={handleFindFailure} disabled={failureSearching || !actors.some(a => a.active)}
          className="px-3 py-1.5 rounded-lg bg-red-500 text-white font-bold text-sm disabled:opacity-40 hover:bg-red-600 transition">
          {failureSearching ? '🔍 Searching…' : '💣 Find Failure Point'}
        </button>
      </div>

      {/* ── Phase banner ── */}
      {phaseBanner && (
        <div className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-sm font-semibold ${phaseBanner.bg}`}>
          <span className="text-xl">{phaseBanner.icon}</span>
          <span>{phaseBanner.text}</span>
        </div>
      )}

      {/* ── Failure result ── */}
      {failureResult && (
        <div className={`px-3 py-2 rounded-lg border text-sm ${failureResult.mode === 'mechanism' ? 'bg-red-50 border-red-300' : 'bg-amber-50 border-amber-300'}`}>
          <div className="font-bold">
            {failureResult.mode === 'mechanism' ? '🚫 Mechanism' : `💣 Failure @ ${(failureResult.failureLoad / 1000).toFixed(2)} kN`}
          </div>
          <div className="text-gray-600 text-xs mt-0.5">{failureResult.description}</div>
          <div className="text-gray-500 text-xs mt-0.5 italic">{failureResult.suggestion}</div>
        </div>
      )}

      {/* ── Main layout ── */}
      <div className="flex gap-3 items-start">

        {/* Actor panel */}
        <div className="flex flex-col gap-1 min-w-[170px] max-w-[200px] overflow-y-auto max-h-[480px]">
          <div className="text-xs font-bold text-gray-500 uppercase tracking-wide mb-1">Load Actors</div>
          {actors.map(a => {
            const meta = ACTOR_META[a.kind];
            if (!meta) return null;
            return (
              <div key={a.kind} className="flex flex-col">
                <button
                  onClick={() => toggleActor(a.kind)}
                  className={`flex items-center gap-1.5 px-2 py-1 rounded-lg text-xs font-semibold transition text-left ${
                    a.active ? 'bg-primary text-white shadow' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                  }`}
                >
                  <span className="text-base leading-none">{meta.emoji}</span>
                  <span>{meta.label}</span>
                </button>
                {a.active && (
                  <ActorControlPanel
                    actor={a}
                    storyLevels={storyLevels}
                    memberCount={activeMembers.length}
                    onUpdate={updateActor}
                  />
                )}
              </div>
            );
          })}
        </div>

        {/* SVG canvas */}
        <div className="flex-1 min-w-0">
          <svg
            viewBox={`0 0 ${CANVAS_W} ${CANVAS_H}`}
            width="100%"
            style={{ background: '#fdf6e3', borderRadius: 12, display: 'block', border: '2px solid #e5d9b6' }}
          >
            {/* Ground */}
            <rect x={0} y={GROUND_SVG_Y} width={CANVAS_W} height={CANVAS_H - GROUND_SVG_Y} fill="#d4c49a" />
            <line x1={0} y1={GROUND_SVG_Y} x2={CANVAS_W} y2={GROUND_SVG_Y} stroke="#b8a87a" strokeWidth={2} />

            {/* Arrow defs */}
            <defs>
              <marker id="arrowhead" markerWidth="8" markerHeight="6" refX="8" refY="3" orient="auto">
                <polygon points="0 0, 8 3, 0 6" fill="#2563eb" />
              </marker>
            </defs>

            {/* Lightning bolt (behind structure) */}
            {actors.find(a => a.kind === 'lightning' && a.active) && (
              <LightningBolt
                actor={actors.find(a => a.kind === 'lightning')!}
                state={towerState}
                ramp={ramp}
                simTime={simTime}
              />
            )}

            {/* Earthquake shake wraps structure */}
            <EarthquakeShake actor={earthquakeActor} simTime={simTime}>
              {/* Support symbols */}
              {towerState.supports.map(sp => {
                const node = towerState.nodes.find(n => n.id === sp.nodeId);
                if (!node) return null;
                const { x, y } = modelToSVG(node.pos);
                return (
                  <g key={sp.id}>
                    <polygon
                      points={`${x},${y} ${x - 10},${y + 16} ${x + 10},${y + 16}`}
                      fill={sp.type === 'pin' ? '#8b7355' : '#a08060'}
                      stroke="#5a4a2a" strokeWidth={1.5}
                    />
                    {sp.type === 'roller-y' && (
                      <circle cx={x} cy={y + 18} r={4} fill="#c4a882" stroke="#5a4a2a" strokeWidth={1} />
                    )}
                  </g>
                );
              })}

              {/* Deformed members */}
              {activeMembers.map(m => {
                const nA = towerState.nodes.find(n => n.id === m.nodeAId);
                const nB = towerState.nodes.find(n => n.id === m.nodeBId);
                if (!nA || !nB) return null;
                const svgA = deformedSVG(m.nodeAId, towerState, liveResult, DISP_MAGNIFICATION);
                const svgB = deformedSVG(m.nodeBId, towerState, liveResult, DISP_MAGNIFICATION);
                const mr = liveResult?.members[m.id];
                const util = mr?.utilization ?? 0;
                const isFailed = util >= 1.0 || mr?.hasBuckled;
                const stroke = liveResult?.isMechanism ? '#dc2626' : utilColor(util);
                const strokeW = m.kind === 'column' ? 8 : m.kind === 'beam' ? 6 : 4;
                return (
                  <g key={m.id}>
                    <line
                      x1={svgA.x} y1={svgA.y} x2={svgB.x} y2={svgB.y}
                      stroke={stroke} strokeWidth={strokeW} strokeLinecap="round"
                      opacity={isFailed ? 0.7 : 1}
                    />
                    {isFailed && <CrackOverlay x1={svgA.x} y1={svgA.y} x2={svgB.x} y2={svgB.y} />}
                  </g>
                );
              })}
            </EarthquakeShake>

            {/* Per-floor wind arrows */}
            <WindFloorArrows actors={actors} state={towerState} ramp={ramp} />

            {/* Vertical force arrows (elephant/banana/roof loads) */}
            {hasStructure && liveResult && !liveResult.isMechanism && (() => {
              const arrows: ReactNode[] = [];
              towerState.nodes.forEach(node => {
                const svgPos = modelToSVG(node.pos);
                const scaledActors = actors.map(a => ({ ...a, magnitude: a.magnitude * ramp }));
                const allLV = scaledActors.flatMap(a => computeActorLoads(towerState, a));
                const nodeLV = allLV.filter(lv => lv.nodeId === node.id);
                const totalFy = nodeLV.reduce((s, lv) => s + lv.fy, 0);
                if (Math.abs(totalFy) > 100) {
                  arrows.push(
                    <ForceArrow key={`fy-${node.id}`}
                      x={svgPos.x} y={svgPos.y}
                      magnitude={Math.min(35, Math.abs(totalFy) / 2000)}
                      angle={totalFy < 0 ? 90 : 270}
                      label={`${(Math.abs(totalFy) / 1000).toFixed(1)}kN`}
                      color="#7c3aed" scale={1}
                    />,
                  );
                }
              });
              return arrows;
            })()}

            {/* Banana stacks */}
            {actors.filter(a => a.kind === 'banana' && a.active).map(a => (
              <BananaStack key="banana-stack" actor={a} state={towerState} ramp={ramp} />
            ))}

            {/* Elephant entry */}
            {actors.filter(a => a.kind === 'elephant' && a.active).map(a => (
              <ElephantEntry key="elephant-entry" actor={a} state={towerState} ramp={ramp} />
            ))}

            {/* Wolf sprite */}
            {actors.filter(a => a.kind === 'wolf' && a.active).map(a => (
              <WolfSprite key="wolf" actor={a} simTime={simTime} ramp={ramp} />
            ))}

            {/* Monkey sprite */}
            {actors.filter(a => a.kind === 'monkey' && a.active).map(a => (
              <MonkeySprite key="monkey" actor={a} state={towerState} simTime={simTime} ramp={ramp} />
            ))}

            {/* Earthquake ground waves */}
            {earthquakeActor && isPlaying && (
              <text
                x={CANVAS_W / 2 + Math.sin(simTime * 12) * 3}
                y={GROUND_SVG_Y + 14}
                textAnchor="middle" fontSize="11" fill="#7a6040" fontFamily="Space Mono, monospace"
              >
                〰〰〰〰〰〰〰〰〰〰〰〰〰〰
              </text>
            )}

            {/* Load ramp bar */}
            <rect x={8} y={CANVAS_H - 14} width={CANVAS_W - 16} height={6} rx={3} fill="#e5e7eb" />
            <rect x={8} y={CANVAS_H - 14} width={(CANVAS_W - 16) * ramp} height={6} rx={3}
              fill={phase === 'failed' ? '#dc2626' : phase === 'safe' ? '#22c55e' : '#3b82f6'} />
            <text x={CANVAS_W / 2} y={CANVAS_H - 4} textAnchor="middle" fontSize="9" fill="#6b7280"
              fontFamily="Space Mono,monospace">
              Load {(ramp * 100).toFixed(0)}%
            </text>
          </svg>
        </div>

        {/* Doll + info panel */}
        <div className="flex flex-col items-center gap-2 min-w-[90px]">
          <DollAvatar doll={getState().dolls[getState().activeDollIndex]} showPose={dollPose} size={72} />
          <div className={`text-xs font-bold text-center px-1 py-0.5 rounded ${
            phase === 'failed' ? 'text-red-600' :
            phase === 'safe' ? 'text-green-600' :
            phase === 'warning' ? 'text-orange-600' : 'text-gray-500'
          }`}>
            {phase === 'idle' ? 'Ready' : phase === 'playing' ? 'Testing…' :
             phase === 'warning' ? 'Watch out!' : phase === 'failed' ? 'Failed!' : 'Safe! 🎉'}
          </div>

          {liveResult && !liveResult.isMechanism && (
            <div className="text-center">
              <div className="text-[10px] text-gray-400 uppercase tracking-wide">SF</div>
              <div className={`text-base font-bold font-mono ${
                liveResult.safetyFactor >= 1.5 ? 'text-green-600' :
                liveResult.safetyFactor >= 1.0 ? 'text-orange-500' : 'text-red-600'
              }`}>{liveResult.safetyFactor.toFixed(2)}</div>
            </div>
          )}
          {liveResult?.isMechanism && (
            <div className="text-xs text-red-600 font-bold text-center">Mechanism!</div>
          )}
          {liveResult && !liveResult.isMechanism && maxUtil > 0.05 && (
            <div className="text-center">
              <div className="text-[10px] text-gray-400 uppercase tracking-wide">Max util</div>
              <div className="text-sm font-bold font-mono" style={{ color: utilColor(maxUtil) }}>
                {(maxUtil * 100).toFixed(0)}%
              </div>
            </div>
          )}

          {/* Active load summary */}
          {actors.some(a => a.active) && ramp > 0 && (
            <div className="text-[9px] text-gray-400 text-center mt-1 space-y-0.5">
              {actors.filter(a => a.active && a.magnitude > 0).map(a => {
                const meta = ACTOR_META[a.kind];
                const loads = computeActorLoads(towerState, { ...a, magnitude: a.magnitude * ramp });
                const totalF = loads.reduce((s, lv) => s + Math.sqrt(lv.fx ** 2 + lv.fy ** 2), 0);
                return totalF > 0.1 ? (
                  <div key={a.kind}>{meta?.emoji} {(totalF / 1000).toFixed(2)} kN</div>
                ) : null;
              })}
            </div>
          )}
        </div>
      </div>

      {/* ── Utilisation legend ── */}
      <div className="flex gap-2 text-xs flex-wrap">
        {[
          { color: '#22c55e', label: 'Safe (<50%)' },
          { color: '#eab308', label: 'Loaded (50–80%)' },
          { color: '#f97316', label: 'Warning (80–100%)' },
          { color: '#dc2626', label: 'Failed (>100%)' },
        ].map(({ color, label }) => (
          <div key={label} className="flex items-center gap-1">
            <div className="w-3 h-3 rounded-sm flex-shrink-0" style={{ background: color }} />
            <span className="text-gray-500">{label}</span>
          </div>
        ))}
      </div>

    </div>
  );
}
