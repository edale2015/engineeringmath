/**
 * TestTab.tsx — Animated test panel for the Candy Tower project.
 *
 * • Manages a set of LoadActorState entries (toggle + magnitude sliders).
 * • Runs a setInterval animation loop (~10 fps) that ramps load from 0→1 over 8 s.
 * • Shows deformed structure, actor sprites, force arrows on an SVG canvas.
 * • Drives DollAvatar pose based on live safety factor.
 */

import { useState, useEffect, useRef, useCallback } from 'react';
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
const TICK_MS = 100; // 10 fps
const DISP_MAGNIFICATION = 120; // visual exaggeration of displacements

// ─── Defaults ──────────────────────────────────────────────────────────────────
function defaultActors(): LoadActorState[] {
  return [
    { kind: 'monkey',     active: false, magnitude: 3_000, targetStory: 2, params: {} },
    { kind: 'wolf',       active: false, magnitude: 20,    targetStory: 0, params: {} },
    { kind: 'elephant',   active: false, magnitude: 1,     targetStory: 0, params: {} },
    { kind: 'banana',     active: false, magnitude: 5,     targetStory: 0, params: {} },
    { kind: 'wind-left',  active: false, magnitude: 2_000, targetStory: 0, params: {} },
    { kind: 'wind-right', active: false, magnitude: 2_000, targetStory: 0, params: {} },
    { kind: 'wind-roof',  active: false, magnitude: 1_500, targetStory: 0, params: {} },
    { kind: 'earthquake', active: false, magnitude: 6,     targetStory: 0, params: { distanceKm: 20, soilType: 1 } },
    { kind: 'lightning',  active: false, magnitude: 1,     targetStory: 0, params: { targetMemberIndex: 0, damageFraction: 0.5 } },
  ];
}

// ─── Actor display metadata ────────────────────────────────────────────────────
const ACTOR_META: Record<string, { emoji: string; label: string; unit: string; min: number; max: number; step: number }> = {
  'monkey':     { emoji: '🐒', label: 'Monkey',     unit: 'N',   min: 100,  max: 15_000, step: 100 },
  'wolf':       { emoji: '🐺', label: 'Wolf',       unit: 'm/s', min: 1,    max: 40,     step: 1 },
  'elephant':   { emoji: '🐘', label: 'Elephant',   unit: '×',   min: 1,    max: 5,      step: 1 },
  'banana':     { emoji: '🍌', label: 'Bananas',    unit: '×',   min: 1,    max: 20,     step: 1 },
  'wind-left':  { emoji: '🌬️', label: 'Wind ←',    unit: 'N',   min: 100,  max: 20_000, step: 100 },
  'wind-right': { emoji: '💨', label: 'Wind →',    unit: 'N',   min: 100,  max: 20_000, step: 100 },
  'wind-roof':  { emoji: '🌀', label: 'Wind ↓',    unit: 'N',   min: 100,  max: 10_000, step: 100 },
  'earthquake': { emoji: '🌍', label: 'Earthquake', unit: 'Mw',  min: 4,    max: 9,      step: 0.1 },
  'lightning':  { emoji: '⚡', label: 'Lightning',  unit: '%',   min: 10,   max: 90,     step: 5 },
};

// ─── SVG helper: deformed node position ───────────────────────────────────────
function deformedSVG(
  nodeId: string,
  base: TowerState,
  result: SolverResult | null,
  mag: number,
): { x: number; y: number } {
  const node = base.nodes.find(n => n.id === nodeId);
  if (!node) return { x: 0, y: 0 };
  const disp = result?.displacements?.[nodeId];
  if (!disp || result?.isMechanism) return modelToSVG(node.pos);
  return modelToSVG({
    x: node.pos.x + disp.x * mag,
    y: node.pos.y + disp.y * mag,
  });
}

// ─── Utilization → colour ─────────────────────────────────────────────────────
function utilColor(util: number): string {
  if (util >= 1.0) return '#dc2626'; // red: failed
  if (util >= 0.8) return '#f97316'; // orange: warning
  if (util >= 0.5) return '#eab308'; // yellow: loaded
  return '#22c55e';                  // green: safe
}

// ─── SVG crack overlay for a failed member ─────────────────────────────────────
function CrackOverlay({ x1, y1, x2, y2 }: { x1: number; y1: number; x2: number; y2: number }) {
  const mx = (x1 + x2) / 2;
  const my = (y1 + y2) / 2;
  const dx = (x2 - x1) * 0.12;
  const dy = (y2 - y1) * 0.12;
  return (
    <g>
      <line x1={x1} y1={y1} x2={mx - dy} y2={my + dx} stroke="#fff" strokeWidth="3" strokeLinecap="round" />
      <line x1={mx - dy} y1={my + dx} x2={mx + dy} y2={my - dx} stroke="#fff" strokeWidth="3" strokeLinecap="round" />
      <line x1={mx + dy} y1={my - dx} x2={x2} y2={y2} stroke="#fff" strokeWidth="3" strokeLinecap="round" />
    </g>
  );
}

// ─── Actor emoji sprites on SVG canvas ────────────────────────────────────────
function ActorSprites({
  actors, base, ramp, simTime,
}: {
  actors: LoadActorState[];
  base: TowerState;
  ramp: number;
  simTime: number;
}) {
  const activeNodes = base.nodes.filter(n => !base.supports.some(s => s.nodeId === n.id));
  if (activeNodes.length === 0) return null;

  const maxY = Math.max(...activeNodes.map(n => n.pos.y));
  const roofSVG = modelToSVG({ x: 0, y: maxY });

  // Walk oscillation for monkey/wolf
  const walkX = Math.sin(simTime * 3) * 6;

  return (
    <>
      {actors.filter(a => a.active && a.magnitude > 0).map(a => {
        const meta = ACTOR_META[a.kind];
        if (!meta) return null;

        // Position logic per actor kind
        let sx = CANVAS_W / 2;
        let sy = CANVAS_H / 2;
        let fontSize = 24;
        let extraText: string | null = null;

        switch (a.kind) {
          case 'monkey': {
            const storyNodes = activeNodes.filter(n => Math.abs(n.pos.y - a.targetStory) < 1);
            const leftMost = storyNodes.reduce<typeof activeNodes[0] | null>(
              (p, n) => (!p || n.pos.x < p.pos.x ? n : p), null,
            );
            if (leftMost) {
              const svgPos = modelToSVG(leftMost.pos);
              sx = svgPos.x - 50 + walkX;
              sy = svgPos.y;
            }
            break;
          }
          case 'wolf': {
            sx = 28 + walkX;
            sy = roofSVG.y - 20;
            break;
          }
          case 'elephant':
          case 'banana': {
            sx = roofSVG.x + (a.kind === 'elephant' ? 30 : -30) * ramp;
            sy = roofSVG.y - 18;
            if (a.kind === 'elephant') extraText = `×${Math.round(a.magnitude)}`;
            if (a.kind === 'banana') extraText = `×${Math.round(a.magnitude)}`;
            break;
          }
          case 'wind-left':
            sx = 32; sy = roofSVG.y - 30;
            break;
          case 'wind-right':
            sx = CANVAS_W - 32; sy = roofSVG.y - 30;
            break;
          case 'wind-roof':
            sx = roofSVG.x; sy = roofSVG.y - 50;
            break;
          case 'earthquake':
            sx = CANVAS_W / 2 + Math.sin(simTime * 8) * 4;
            sy = GROUND_SVG_Y + 20;
            break;
          case 'lightning': {
            const activeMembers = base.members.filter(m => m.active && !m.isGhost);
            const idx = Math.floor(a.params?.targetMemberIndex ?? 0);
            const target = activeMembers[idx];
            if (target) {
              const nA = base.nodes.find(n => n.id === target.nodeAId);
              const nB = base.nodes.find(n => n.id === target.nodeBId);
              if (nA && nB) {
                const svgA = modelToSVG(nA.pos);
                const svgB = modelToSVG(nB.pos);
                sx = (svgA.x + svgB.x) / 2;
                sy = (svgA.y + svgB.y) / 2 - 20;
              }
            }
            fontSize = 28;
            break;
          }
        }

        return (
          <g key={a.kind}>
            <text x={sx} y={sy} textAnchor="middle" dominantBaseline="middle" fontSize={fontSize}>
              {meta.emoji}
            </text>
            {extraText && (
              <text x={sx + 20} y={sy + 10} textAnchor="start" dominantBaseline="middle"
                fontSize="12" fontWeight="bold" fill="#fff"
                style={{ textShadow: '0 1px 2px black' }}>
                {extraText}
              </text>
            )}
          </g>
        );
      })}
    </>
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

  // Derived: active member count
  const activeMembers = towerState.members.filter(m => m.active && !m.isGhost);
  const hasStructure = activeMembers.length >= 2;

  // Compute live solver result whenever ramp/actors/state changes
  useEffect(() => {
    if (!hasStructure) { setLiveResult(null); return; }

    // Scale active actors by current ramp
    const scaledActors = actors.map(a => ({ ...a, magnitude: a.magnitude * ramp }));
    const loaded = applyLoadActors(towerState, scaledActors);
    const result = solve(loaded);
    setLiveResult(result);

    // Update phase
    if (ramp === 0 || !isPlaying) {
      setPhase(p => p === 'failed' || p === 'safe' ? p : 'idle');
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

    // Stop if already failed
    if (phase === 'failed') {
      setIsPlaying(false);
      return;
    }

    const reducedMotion = getState().preferences.reducedMotion;
    const tickRate = (isSlowMo || reducedMotion) ? TICK_MS * 4 : TICK_MS;
    const rampStep = tickRate / (RAMP_DURATION_S * 1000);

    intervalRef.current = window.setInterval(() => {
      setSimTime(t => t + tickRate / 1000);
      setRamp(r => {
        const next = Math.min(1, r + rampStep);
        if (next >= 1) {
          setIsPlaying(false);
          setPhase(p => p === 'failed' ? p : 'safe');
          return 1;
        }
        return next;
      });
    }, tickRate);

    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [isPlaying, isSlowMo, phase]);

  // Stop automatically when failed
  useEffect(() => {
    if (phase === 'failed') {
      setIsPlaying(false);
    }
  }, [phase]);

  const handlePlay = useCallback(() => {
    if (phase === 'failed' || phase === 'safe') return;
    setIsPlaying(true);
  }, [phase]);

  const handlePause = useCallback(() => {
    setIsPlaying(false);
  }, []);

  const handleStep = useCallback(() => {
    setIsPlaying(false);
    setRamp(r => Math.min(1, r + 0.05));
    setSimTime(t => t + 0.1);
  }, []);

  const handleReset = useCallback(() => {
    setIsPlaying(false);
    setRamp(0);
    setSimTime(0);
    setPhase('idle');
    setLiveResult(null);
    setFailureResult(null);
  }, []);

  const handleFindFailure = useCallback(async () => {
    if (!hasStructure) return;
    setFailureSearching(true);
    setFailureResult(null);

    const activeActor = actors.find(a => a.active);
    const rampKind = activeActor?.kind ?? 'wind-right';

    // Run synchronously (fast enough for browser — 24 bisection × solve calls)
    setTimeout(() => {
      const result = findFailurePoint(towerState, actors, rampKind, 200_000);
      setFailureResult(result);
      setFailureSearching(false);
    }, 0);
  }, [actors, towerState, hasStructure]);

  const toggleActor = useCallback((kind: string) => {
    setActors(prev => prev.map(a => a.kind === kind ? { ...a, active: !a.active } : a));
  }, []);

  const setMagnitude = useCallback((kind: string, value: number) => {
    setActors(prev => prev.map(a => a.kind === kind ? { ...a, magnitude: value } : a));
  }, []);

  // Doll pose derived from phase + utilisation
  const maxUtil = liveResult && !liveResult.isMechanism
    ? Object.values(liveResult.members).reduce((mx, r) => Math.max(mx, r.utilization), 0)
    : 0;

  let dollPose: 'idle' | 'inspect' | 'wave' | 'celebrate' = 'idle';
  if (phase === 'failed') dollPose = 'wave';
  else if (phase === 'safe' && ramp >= 1) dollPose = 'celebrate';
  else if (phase === 'warning' || maxUtil >= 0.8) dollPose = 'wave';
  else if (isPlaying) dollPose = 'inspect';

  // Phase banner content
  const phaseBanner = (() => {
    if (!hasStructure) return null;
    if (phase === 'failed') return { bg: 'bg-red-100 border-red-300', icon: '💥', text: 'Tower failed! Add more bracing.' };
    if (phase === 'safe') return { bg: 'bg-green-100 border-green-300', icon: '🏆', text: `Standing strong! SF = ${liveResult?.safetyFactor.toFixed(2) ?? '—'}` };
    if (phase === 'warning') return { bg: 'bg-orange-100 border-orange-300', icon: '⚠️', text: 'High stress — close to failure!' };
    if (phase === 'playing') return { bg: 'bg-blue-50 border-blue-200', icon: '🔬', text: `Loading… ${(ramp * 100).toFixed(0)}%` };
    return null;
  })();

  // Empty state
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

      {/* ── Top toolbar ─────────────────────────────────────────────────────── */}
      <div className="flex items-center gap-2 flex-wrap">
        <button
          onClick={handlePlay}
          disabled={isPlaying || phase === 'failed' || phase === 'safe'}
          className="px-3 py-1.5 rounded-lg bg-green-500 text-white font-bold text-sm disabled:opacity-40 hover:bg-green-600 transition"
        >
          ▶ Play
        </button>
        <button
          onClick={handlePause}
          disabled={!isPlaying}
          className="px-3 py-1.5 rounded-lg bg-yellow-500 text-white font-bold text-sm disabled:opacity-40 hover:bg-yellow-600 transition"
        >
          ⏸ Pause
        </button>
        <button
          onClick={handleStep}
          disabled={isPlaying || phase === 'failed' || phase === 'safe'}
          className="px-3 py-1.5 rounded-lg bg-blue-500 text-white font-bold text-sm disabled:opacity-40 hover:bg-blue-600 transition"
        >
          ⏭ Step
        </button>
        <button
          onClick={handleReset}
          className="px-3 py-1.5 rounded-lg bg-gray-400 text-white font-bold text-sm hover:bg-gray-500 transition"
        >
          ↺ Reset
        </button>
        <button
          onClick={() => setIsSlowMo(s => !s)}
          className={`px-3 py-1.5 rounded-lg font-bold text-sm transition ${isSlowMo ? 'bg-purple-500 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'}`}
        >
          🐢 Slow Mo
        </button>

        <div className="flex-1" />

        <button
          onClick={handleFindFailure}
          disabled={failureSearching || !actors.some(a => a.active)}
          className="px-3 py-1.5 rounded-lg bg-red-500 text-white font-bold text-sm disabled:opacity-40 hover:bg-red-600 transition"
        >
          {failureSearching ? '🔍 Searching…' : '💣 Find Failure Point'}
        </button>
      </div>

      {/* ── Phase banner ─────────────────────────────────────────────────────── */}
      {phaseBanner && (
        <div className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-sm font-semibold ${phaseBanner.bg}`}>
          <span className="text-xl">{phaseBanner.icon}</span>
          <span>{phaseBanner.text}</span>
        </div>
      )}

      {/* ── Failure search result ─────────────────────────────────────────────── */}
      {failureResult && (
        <div className={`px-3 py-2 rounded-lg border text-sm ${failureResult.mode === 'mechanism' ? 'bg-red-50 border-red-300' : 'bg-amber-50 border-amber-300'}`}>
          <div className="font-bold">
            {failureResult.mode === 'mechanism' ? '🚫 Mechanism' : `💣 Failure @ ${(failureResult.failureLoad / 1000).toFixed(2)} kN`}
          </div>
          <div className="text-gray-600 text-xs mt-0.5">{failureResult.description}</div>
          <div className="text-gray-500 text-xs mt-0.5 italic">{failureResult.suggestion}</div>
        </div>
      )}

      {/* ── Main layout: actor panel + SVG canvas + doll ─────────────────────── */}
      <div className="flex gap-3 items-start">

        {/* Actor panel */}
        <div className="flex flex-col gap-1.5 min-w-[140px]">
          <div className="text-xs font-bold text-gray-500 uppercase tracking-wide mb-1">Actors</div>
          {actors.map(a => {
            const meta = ACTOR_META[a.kind];
            if (!meta) return null;
            return (
              <div key={a.kind} className="flex flex-col gap-0.5">
                <button
                  onClick={() => toggleActor(a.kind)}
                  className={`flex items-center gap-1.5 px-2 py-1 rounded-lg text-xs font-semibold transition text-left ${
                    a.active
                      ? 'bg-primary text-white shadow'
                      : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                  }`}
                >
                  <span className="text-base leading-none">{meta.emoji}</span>
                  <span>{meta.label}</span>
                </button>
                {a.active && (
                  <div className="flex items-center gap-1 pl-7 pr-1">
                    <input
                      type="range"
                      min={meta.min}
                      max={meta.max}
                      step={meta.step}
                      value={a.magnitude}
                      onChange={e => setMagnitude(a.kind, Number(e.target.value))}
                      className="flex-1 accent-primary h-1.5"
                    />
                    <span className="text-[10px] text-gray-500 whitespace-nowrap">
                      {a.kind === 'lightning'
                        ? `${a.magnitude}%`
                        : `${a.magnitude}${meta.unit}`}
                    </span>
                  </div>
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

            {/* Ground shake effect for earthquake */}
            {actors.some(a => a.kind === 'earthquake' && a.active) && isPlaying && (
              <text
                x={CANVAS_W / 2 + Math.sin(simTime * 12) * 3}
                y={GROUND_SVG_Y + 14}
                textAnchor="middle"
                fontSize="11"
                fill="#7a6040"
                fontFamily="Space Mono, monospace"
              >
                〰〰〰〰〰〰〰〰〰〰〰〰〰〰
              </text>
            )}

            {/* Support triangles */}
            {towerState.supports.map(sp => {
              const node = towerState.nodes.find(n => n.id === sp.nodeId);
              if (!node) return null;
              const { x, y } = modelToSVG(node.pos);
              return (
                <g key={sp.id}>
                  <polygon
                    points={`${x},${y} ${x - 10},${y + 16} ${x + 10},${y + 16}`}
                    fill={sp.type === 'pin' ? '#8b7355' : '#a08060'}
                    stroke="#5a4a2a"
                    strokeWidth={1.5}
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
                    x1={svgA.x} y1={svgA.y}
                    x2={svgB.x} y2={svgB.y}
                    stroke={stroke}
                    strokeWidth={strokeW}
                    strokeLinecap="round"
                    opacity={isFailed ? 0.7 : 1}
                  />
                  {isFailed && (
                    <CrackOverlay x1={svgA.x} y1={svgA.y} x2={svgB.x} y2={svgB.y} />
                  )}
                </g>
              );
            })}

            {/* Force arrows for horizontal forces */}
            {hasStructure && liveResult && !liveResult.isMechanism && (() => {
              const arrows: ReactNode[] = [];
              towerState.nodes.forEach(node => {
                const svgPos = modelToSVG(node.pos);
                const totalFx = actors
                  .filter(a => a.active && a.magnitude > 0)
                  .flatMap(a => computeActorLoads(towerState, { ...a, magnitude: a.magnitude * ramp }))
                  .filter(lv => lv.nodeId === node.id)
                  .reduce((s, lv) => s + lv.fx, 0);
                const totalFy = actors
                  .filter(a => a.active && a.magnitude > 0)
                  .flatMap(a => computeActorLoads(towerState, { ...a, magnitude: a.magnitude * ramp }))
                  .filter(lv => lv.nodeId === node.id)
                  .reduce((s, lv) => s + lv.fy, 0);

                if (Math.abs(totalFx) > 50) {
                  arrows.push(
                    <ForceArrow
                      key={`fx-${node.id}`}
                      x={svgPos.x}
                      y={svgPos.y}
                      magnitude={Math.min(40, Math.abs(totalFx) / 400)}
                      angle={totalFx > 0 ? 0 : 180}
                      label={`${(Math.abs(totalFx) / 1000).toFixed(1)}kN`}
                      color="#2563eb"
                      scale={1}
                    />,
                  );
                }
                if (Math.abs(totalFy) > 50) {
                  arrows.push(
                    <ForceArrow
                      key={`fy-${node.id}`}
                      x={svgPos.x}
                      y={svgPos.y}
                      magnitude={Math.min(40, Math.abs(totalFy) / 400)}
                      angle={totalFy < 0 ? 90 : 270}  // SVG y-down, fy-negative means down
                      label={`${(Math.abs(totalFy) / 1000).toFixed(1)}kN`}
                      color="#7c3aed"
                      scale={1}
                    />,
                  );
                }
              });
              return arrows;
            })()}

            {/* Actor sprites */}
            <ActorSprites actors={actors} base={towerState} ramp={ramp} simTime={simTime} />

            {/* Ramp progress bar */}
            <rect x={8} y={CANVAS_H - 14} width={CANVAS_W - 16} height={6} rx={3} fill="#e5e7eb" />
            <rect
              x={8} y={CANVAS_H - 14}
              width={(CANVAS_W - 16) * ramp} height={6} rx={3}
              fill={phase === 'failed' ? '#dc2626' : phase === 'safe' ? '#22c55e' : '#3b82f6'}
            />
            <text x={CANVAS_W / 2} y={CANVAS_H - 4} textAnchor="middle" fontSize="9" fill="#6b7280" fontFamily="Space Mono,monospace">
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
            phase === 'warning' ? 'text-orange-600' :
            'text-gray-500'
          }`}>
            {phase === 'idle' ? 'Ready' :
             phase === 'playing' ? 'Testing…' :
             phase === 'warning' ? 'Watch out!' :
             phase === 'failed' ? 'Failed!' :
             phase === 'safe' ? 'Safe! 🎉' : ''}
          </div>

          {/* Live SF badge */}
          {liveResult && !liveResult.isMechanism && (
            <div className="text-center">
              <div className="text-[10px] text-gray-400 uppercase tracking-wide">SF</div>
              <div className={`text-base font-bold font-mono ${
                liveResult.safetyFactor >= 1.5 ? 'text-green-600' :
                liveResult.safetyFactor >= 1.0 ? 'text-orange-500' :
                'text-red-600'
              }`}>
                {liveResult.safetyFactor.toFixed(2)}
              </div>
            </div>
          )}
          {liveResult?.isMechanism && (
            <div className="text-xs text-red-600 font-bold text-center">Mechanism!</div>
          )}

          {/* Max utilisation */}
          {liveResult && !liveResult.isMechanism && maxUtil > 0.05 && (
            <div className="text-center">
              <div className="text-[10px] text-gray-400 uppercase tracking-wide">Max util</div>
              <div className={`text-sm font-bold font-mono ${utilColor(maxUtil)}`} style={{ color: utilColor(maxUtil) }}>
                {(maxUtil * 100).toFixed(0)}%
              </div>
            </div>
          )}
        </div>

      </div>

      {/* ── Utilisation legend ──────────────────────────────────────────────── */}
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
