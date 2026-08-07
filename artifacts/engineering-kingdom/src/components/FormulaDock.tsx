/**
 * FormulaDock.tsx — Live Formula Workspace dock for the Candy Tower.
 *
 * A collapsible, draggable panel that sits beside or over the Build and Test
 * tabs, showing live formula cards wired to the current solver snapshot.
 *
 * Features:
 *   • 8 formula cards (Pythag, Force, Equil., Stress, Buckling, Overturning, Cost, SF)
 *   • Pin up to 3 cards simultaneously
 *   • Show One / Show Pinned / Show All view modes
 *   • Minimise / Expand
 *   • Draggable via pointer events; Reset dock position
 *   • Before/After comparison snapshot
 *   • Sliders that mutate the actual tower structure via towerHook.dispatch
 *   • Learns lens (Picture Play / Builder Math / Engineer Math)
 *   • State persisted to localStorage
 */

import { useState, useRef, useMemo, useEffect, useCallback } from 'react';
import type { TowerState, MaterialDefinition } from '@/lib/engines/towerModel';
import { memberLengthM } from '@/lib/engines/trussHelpers';
import type { FormulaDockProps, FormulaId, FormulaDockState, DockViewMode } from '@/lib/formulaDock/types';
import { FORMULA_ORDER, DOCK_DEFAULT_STATE, VAR_COLORS } from '@/lib/formulaDock/types';
import {
  computeAllFormulas,
  computePythag,
  computeForce,
  computeStress,
  computeBuckling,
  computeOverturning,
  computeCost,
  computeSafetyFactor,
  type AllFormulaValues,
} from '@/lib/formulaDock/formulaEngine';
import { AnimatedPythagorean, AnimatedForceDecomp, EquilibriumBalance, MomentLeverArm } from './MathTab';
import { useLearningLens } from '@/lib/hooks/useLearningLens';

// ─── Constants ────────────────────────────────────────────────────────────────

const STORAGE_KEY = 'candy-tower-formula-dock';
const DOCK_W = 360; // px width
const MAX_PINS = 3;
const DEFAULT_POS = { x: 880, y: 100 };

const FORMULA_META: Record<FormulaId, { name: string; emoji: string; color: string; formula: string; shortDesc: string }> = {
  pythag:       { name: 'Pythagorean',      emoji: '📐', color: VAR_COLORS.diagonal, formula: 'c² = x² + y²',      shortDesc: 'Brace length from grid steps' },
  force:        { name: 'Force Components', emoji: '↗️', color: VAR_COLORS.extForce, formula: 'Fx = Fd · x/c',     shortDesc: 'Split diagonal force into x & y' },
  equilibrium:  { name: 'Equilibrium',      emoji: '⚖️', color: '#06b6d4',          formula: 'ΣFx = ΣFy = 0',     shortDesc: 'Forces balance at every joint' },
  stress:       { name: 'Member Stress',    emoji: '💪', color: VAR_COLORS.stress,   formula: 'σ = F / A',          shortDesc: 'Force per candy area' },
  buckling:     { name: 'Euler Buckling',   emoji: '🏛️', color: '#8b5cf6',          formula: 'Pcr = π²EI/L²',      shortDesc: 'Max compression before snap' },
  overturning:  { name: 'Overturning',      emoji: '🌀', color: '#f59e0b',          formula: 'Mo = Σ(Fi × hi)',     shortDesc: 'Wind tips vs weight resists' },
  cost:         { name: 'Cost',             emoji: '💰', color: VAR_COLORS.cost,    formula: 'Cost = Σ(L·n·p)',     shortDesc: 'Total candy coin budget' },
  safetyFactor: { name: 'Safety Factor',   emoji: '🛡️', color: '#16a34a',          formula: 'SF = cap / demand',   shortDesc: 'Weakest member margin' },
};

// ─── Helpers ──────────────────────────────────────────────────────────────────

function f2(n: number) { return n.toFixed(2); }
function kN(n: number) { return `${(n / 1000).toFixed(2)} kN`; }

function loadDockState(): FormulaDockState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<FormulaDockState>;
      return { ...DOCK_DEFAULT_STATE, ...parsed };
    }
  } catch { /* ignore */ }
  return { ...DOCK_DEFAULT_STATE, ...DEFAULT_POS };
}

function saveDockState(s: FormulaDockState) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(s)); } catch { /* quota */ }
}

// ─── Status badge ─────────────────────────────────────────────────────────────

function StatusBadge({ status }: { status: 'ok' | 'warning' | 'failed' | 'empty' }) {
  if (status === 'empty') return null;
  const map = { ok: ['✅', 'text-green-700 bg-green-50'], warning: ['⚠️', 'text-amber-700 bg-amber-50'], failed: ['❌', 'text-red-700 bg-red-50'] } as const;
  const [icon, cls] = map[status];
  return <span className={`text-xs font-bold px-1.5 py-0.5 rounded ${cls}`}>{icon} {status.toUpperCase()}</span>;
}

// ─── Substitution block ────────────────────────────────────────────────────────

function SubBlock({ lines, color }: { lines: string[]; color: string }) {
  return (
    <div className="rounded-lg overflow-hidden border" style={{ borderColor: color + '40' }}>
      {lines.map((line, i) => (
        <div key={i} className={`text-xs font-mono px-2 py-0.5 ${i % 2 === 0 ? 'bg-muted/40' : 'bg-muted/20'} ${line.startsWith('✓') ? 'text-green-700' : line.includes('⚠️') || line.includes('❌') ? 'text-red-700' : 'text-foreground'}`}>
          {line}
        </div>
      ))}
    </div>
  );
}

// ─── Labelled slider ──────────────────────────────────────────────────────────

function VarSlider({
  label, symbol, value, min, max, step, units, color, onChange,
}: {
  label: string; symbol: string; value: number;
  min: number; max: number; step: number; units: string;
  color: string;
  onChange: (v: number) => void;
}) {
  return (
    <div className="mb-2">
      <div className="flex items-center justify-between mb-0.5">
        <span className="text-xs font-bold" style={{ color }}>{symbol}</span>
        <span className="text-xs text-muted-foreground">{label}</span>
        <span className="text-xs font-mono font-bold">{value.toFixed(step < 1 ? 2 : 0)} {units}</span>
      </div>
      <input
        type="range" min={min} max={max} step={step} value={value}
        onChange={e => onChange(Number(e.target.value))}
        className="w-full h-1.5 rounded-full accent-primary"
        style={{ accentColor: color }}
      />
    </div>
  );
}

// ─── Before / After comparison ────────────────────────────────────────────────

function CompareRow({ label, before, after, unit }: { label: string; before: number; after: number; unit: string }) {
  const delta = after - before;
  const pct = before !== 0 ? ((delta / Math.abs(before)) * 100).toFixed(0) : '—';
  const sign = delta >= 0 ? '+' : '';
  return (
    <div className="grid grid-cols-4 text-xs gap-1 py-0.5 border-b border-border/30">
      <span className="text-muted-foreground truncate">{label}</span>
      <span className="font-mono text-muted-foreground">{before.toFixed(2)}</span>
      <span className="font-mono">{after.toFixed(2)} {unit}</span>
      <span className={`font-mono font-bold ${delta > 0 ? 'text-green-700' : delta < 0 ? 'text-red-700' : 'text-muted-foreground'}`}>
        {sign}{delta.toFixed(2)} ({sign}{pct}%)
      </span>
    </div>
  );
}

// ─── Individual formula card ───────────────────────────────────────────────────

function FormulaCard({
  id,
  inputs,
  values,
  snapshotValues,
  showComparison,
  isPinned,
  isActive,
  onPin,
  onHighlight,
  highlightedId,
  onSetWindForce,
  onDispatch,
  towerState,
  lens,
}: {
  id: FormulaId;
  inputs: { windForce: number; selectedMemberId?: string | null };
  values: AllFormulaValues;
  snapshotValues: AllFormulaValues | null;
  showComparison: boolean;
  isPinned: boolean;
  isActive: boolean;
  onPin: () => void;
  onHighlight: (id: string | null) => void;
  highlightedId?: string | null;
  onSetWindForce: (v: number) => void;
  onDispatch: (newState: TowerState, label: string) => void;
  towerState: TowerState;
  lens: 'picture' | 'builder' | 'engineer';
}) {
  const meta = FORMULA_META[id];
  const v = values[id];
  const snap = snapshotValues?.[id];
  const [animActive, setAnimActive] = useState(false);
  const highlighted = v.relatedMemberId && v.relatedMemberId === highlightedId;

  useEffect(() => {
    // Auto-play animation when card first shows
    const t = setTimeout(() => setAnimActive(true), 200);
    return () => clearTimeout(t);
  }, []);

  // ── Derived inputs for sliders ──
  const active = towerState.members.filter(m => m.active && !m.isGhost);
  const selMember = inputs.selectedMemberId
    ? active.find(m => m.id === inputs.selectedMemberId) ?? active.find(m => m.kind === 'diagonal-left' || m.kind === 'diagonal-right') ?? active[0]
    : active.find(m => m.kind === 'diagonal-left' || m.kind === 'diagonal-right') ?? active[0];

  const selMemberNa = selMember ? towerState.nodes.find(n => n.id === selMember.nodeAId) : null;
  const selMemberNb = selMember ? towerState.nodes.find(n => n.id === selMember.nodeBId) : null;
  const currentDx = selMemberNa && selMemberNb ? Math.abs(selMemberNb.pos.x - selMemberNa.pos.x) : 1;
  const currentDy = selMemberNa && selMemberNb ? Math.abs(selMemberNb.pos.y - selMemberNa.pos.y) : 1;

  // Move node B to (nA.x ± newDx, nA.y + newDy), snapped to grid
  function moveMemberDx(newDx: number) {
    if (!selMember || !selMemberNa || !selMemberNb) return;
    const sign = selMemberNb.pos.x >= selMemberNa.pos.x ? 1 : -1;
    const newBx = Math.round(Math.max(-3, Math.min(3, selMemberNa.pos.x + sign * newDx)));
    if (newBx === selMemberNb.pos.x) return;
    const newNodes = towerState.nodes.map(n =>
      n.id === selMember.nodeBId ? { ...n, pos: { x: newBx, y: n.pos.y } } : n,
    );
    onDispatch({ ...towerState, nodes: newNodes }, 'formula-x-slider');
  }

  function moveMemberDy(newDy: number) {
    if (!selMember || !selMemberNa || !selMemberNb) return;
    const newBy = Math.round(Math.max(0, Math.min(6, selMemberNa.pos.y + newDy)));
    if (newBy === selMemberNb.pos.y) return;
    const newNodes = towerState.nodes.map(n =>
      n.id === selMember.nodeBId ? { ...n, pos: { x: n.pos.x, y: newBy } } : n,
    );
    onDispatch({ ...towerState, nodes: newNodes }, 'formula-y-slider');
  }

  function setMemberLayers(newLayers: number) {
    if (!selMember) return;
    const mat = towerState.materials.find(mat => mat.id === selMember.materialId);
    const newMembers = towerState.members.map(m =>
      m.id === selMember.id
        ? { ...m, layers: newLayers, area: 0.04 * newLayers, costPerMetre: mat?.costPerMetrePerLayer ?? m.costPerMetre }
        : m,
    );
    onDispatch({ ...towerState, members: newMembers }, 'formula-layers-slider');
  }

  function setMemberMaterial(matId: string) {
    if (!selMember) return;
    const mat = towerState.materials.find(m => m.id === matId);
    if (!mat) return;
    const newMembers = towerState.members.map(m =>
      m.id === selMember.id
        ? {
            ...m,
            materialId: mat.id,
            modulus: mat.modulus,
            tensileCapacity: mat.tensileStrength * m.area,
            compressiveCapacity: mat.compressiveStrength * m.area,
            costPerMetre: mat.costPerMetrePerLayer,
          }
        : m,
    );
    onDispatch({ ...towerState, members: newMembers }, 'formula-material-selector');
  }

  // ── Diagram SVG per formula ──
  function renderDiagram() {
    if (id === 'pythag') {
      const dx = (v.variables.x as number) ?? 1;
      const dy = (v.variables.y as number) ?? 1;
      const L = (v.variables.c as number) ?? Math.hypot(dx, dy);
      return <AnimatedPythagorean dx={dx} dy={dy} L={L} active={animActive} />;
    }
    if (id === 'force') {
      const Fd = (v.variables.Fd as number) ?? 0;
      const Fx = (v.variables.Fx as number) ?? 0;
      const Fy = (v.variables.Fy as number) ?? 0;
      const dx = (v.variables.dx as number) ?? 1;
      const dy = (v.variables.dy as number) ?? 1;
      const L = (v.variables.L as number) ?? 1;
      return <AnimatedForceDecomp Fx={Fx} Fy={Fy} Fd={Fd} dx={dx} dy={dy} L={L} active={animActive}
        onHighlightFd={v.relatedMemberId ? () => onHighlight(v.relatedMemberId!) : undefined} />;
    }
    if (id === 'equilibrium') {
      const sumFx = (v.variables.sumFx as number) ?? 0;
      const sumFy = (v.variables.sumFy as number) ?? 0;
      const extFx = (v.variables.extFx as number) ?? 0;
      const extFy = (v.variables.extFy as number) ?? 0;
      return (
        <div className="flex gap-1">
          <EquilibriumBalance sumFx={sumFx} sumFy={sumFy} extFx={extFx} extFy={extFy} axis="x" active={animActive} />
          <EquilibriumBalance sumFx={sumFx} sumFy={sumFy} extFx={extFy} extFy={extFy} axis="y" active={animActive} />
        </div>
      );
    }
    if (id === 'overturning') {
      const Mo = (v.variables.Mo as number) ?? 0;
      const Mr = (v.variables.Mr as number) ?? 0;
      const supIds = new Set(towerState.supports.map(s => s.nodeId));
      const terms = towerState.nodes
        .filter(n => !supIds.has(n.id) && Math.abs(n.fx) > 1)
        .map(n => ({ F: Math.abs(n.fx), h: Math.max(0, n.pos.y), label: `node` }))
        .sort((a, b) => a.h - b.h);
      return <MomentLeverArm terms={terms} Mo={Mo} Mr={Mr} active={animActive} />;
    }
    // Simple diagrams for stress, buckling, cost, safetyFactor
    if (id === 'stress') {
      const isTension = (v.extra?.forceType ?? 'tension') === 'tension';
      const col = isTension ? '#22c55e' : '#f97316';
      return (
        <svg viewBox="0 0 130 60" width={130} height={60}>
          <rect x={25} y={15} width={80} height={30} fill={col + '22'} stroke={col} strokeWidth="2" rx="3" />
          <text x={65} y={34} textAnchor="middle" fontSize="11" fill={col} fontWeight="bold">A</text>
          {isTension
            ? <><line x1={5} y1={30} x2={20} y2={30} stroke={col} strokeWidth="3" markerEnd="url(#arrt)" />
               <line x1={110} y1={30} x2={125} y2={30} stroke={col} strokeWidth="3" markerEnd="url(#arrt2)" /></>
            : <><line x1={20} y1={30} x2={5} y2={30} stroke={col} strokeWidth="3" markerEnd="url(#arrc)" />
               <line x1={110} y1={30} x2={125} y2={30} stroke={col} strokeWidth="3" markerEnd="url(#arrc2)" /></>}
          <text x={65} y={10} textAnchor="middle" fontSize="8" fill={col} fontFamily="monospace">{isTension ? 'TENSION' : 'COMPRESSION'}</text>
          <defs>
            <marker id="arrt" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto"><path d="M0,0 L0,6 L6,3 Z" fill={col} /></marker>
            <marker id="arrt2" markerWidth="6" markerHeight="6" refX="1" refY="3" orient="auto"><path d="M6,0 L6,6 L0,3 Z" fill={col} /></marker>
            <marker id="arrc" markerWidth="6" markerHeight="6" refX="1" refY="3" orient="auto"><path d="M6,0 L6,6 L0,3 Z" fill={col} /></marker>
            <marker id="arrc2" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto"><path d="M0,0 L0,6 L6,3 Z" fill={col} /></marker>
          </defs>
        </svg>
      );
    }
    if (id === 'buckling') {
      const hasBuckled = v.extra?.hasBuckled as boolean ?? false;
      const col = hasBuckled ? '#dc2626' : '#3b82f6';
      const curve = hasBuckled ? 'M40,5 Q55,30 40,55 Q25,80 40,105' : 'M40,5 L40,105';
      return (
        <svg viewBox="0 0 80 120" width={60} height={90}>
          <path d={curve} fill="none" stroke={col} strokeWidth="4" strokeLinecap="round" />
          <rect x={25} y={0} width={30} height={8} fill="#78716c" />
          <rect x={25} y={105} width={30} height={8} fill="#78716c" />
          {hasBuckled && <text x={40} y={60} textAnchor="middle" fontSize="16">💥</text>}
        </svg>
      );
    }
    if (id === 'safetyFactor') {
      const sf = (v.variables.safetyFactor as number) ?? 0;
      const pct = Math.min(100, (sf / 3) * 100);
      const col = sf >= 1.5 ? '#16a34a' : sf >= 1 ? '#f59e0b' : '#dc2626';
      return (
        <svg viewBox="0 0 160 50" width={160} height={50}>
          <rect x={5} y={20} width={150} height={20} fill="#e5e7eb" rx="4" />
          <rect x={5} y={20} width={Math.max(4, pct * 1.5)} height={20} fill={col} rx="4" />
          <text x={80} y={35} textAnchor="middle" fontSize="11" fill="white" fontWeight="bold" fontFamily="monospace">SF = {sf.toFixed(2)}</text>
        </svg>
      );
    }
    if (id === 'cost') {
      const total = (v.variables.total as number) ?? 0;
      const n = (v.variables.memberCount as number) ?? 1;
      return (
        <svg viewBox="0 0 160 50" width={160} height={50}>
          <text x={80} y={28} textAnchor="middle" fontSize="24" fontWeight="bold" fill={VAR_COLORS.cost} fontFamily="monospace">${total.toFixed(0)}</text>
          <text x={80} y={45} textAnchor="middle" fontSize="10" fill="#6b7280" fontFamily="monospace">{n} members</text>
        </svg>
      );
    }
    return null;
  }

  // ── Sliders per formula ──
  function renderSliders() {
    if (lens === 'picture') return null;
    if (v.status === 'empty') return null;

    if (id === 'pythag' && selMember) {
      return (
        <div className="mt-2 space-y-1">
          <div className="text-xs font-bold text-muted-foreground uppercase tracking-wide mb-1">Independent Variables</div>
          <VarSlider label="Horizontal run" symbol="x" value={currentDx} min={0} max={6} step={1} units="m" color={VAR_COLORS.horizontal}
            onChange={moveMemberDx} />
          <VarSlider label="Vertical rise" symbol="y" value={currentDy} min={0} max={6} step={1} units="m" color={VAR_COLORS.vertical}
            onChange={moveMemberDy} />
        </div>
      );
    }

    if ((id === 'force' || id === 'overturning') && inputs.windForce !== undefined) {
      return (
        <div className="mt-2">
          <div className="text-xs font-bold text-muted-foreground uppercase tracking-wide mb-1">Load Inputs</div>
          <VarSlider label="Wind force" symbol="W" value={inputs.windForce} min={0} max={10_000} step={500} units="N" color={VAR_COLORS.extForce}
            onChange={v => onSetWindForce(v)} />
        </div>
      );
    }

    if ((id === 'stress' || id === 'buckling') && selMember) {
      return (
        <div className="mt-2">
          <div className="text-xs font-bold text-muted-foreground uppercase tracking-wide mb-1">Design Inputs</div>
          <VarSlider label="Candy layers" symbol="n" value={selMember.layers} min={1} max={4} step={1} units="layers" color={VAR_COLORS.area}
            onChange={setMemberLayers} />
          {id === 'buckling' && (
            <>
              <VarSlider label="Horizontal run" symbol="x" value={currentDx} min={0} max={6} step={1} units="m" color={VAR_COLORS.horizontal}
                onChange={moveMemberDx} />
              <VarSlider label="Vertical rise" symbol="y" value={currentDy} min={0} max={6} step={1} units="m" color={VAR_COLORS.vertical}
                onChange={moveMemberDy} />
            </>
          )}
        </div>
      );
    }

    if (id === 'cost' && selMember) {
      return (
        <div className="mt-2">
          <div className="text-xs font-bold text-muted-foreground uppercase tracking-wide mb-1">Material Input</div>
          <select
            value={selMember.materialId}
            onChange={e => setMemberMaterial(e.target.value)}
            className="w-full text-xs border rounded px-2 py-1 bg-background"
          >
            {towerState.materials.map(mat => (
              <option key={mat.id} value={mat.id}>{mat.name} (${mat.costPerMetrePerLayer}/m/layer)</option>
            ))}
          </select>
        </div>
      );
    }

    return null;
  }

  const isClickHighlighted = highlighted;

  return (
    <div
      className={`rounded-lg border-2 bg-card shadow-md mb-2 transition-all ${isClickHighlighted ? 'ring-2 ring-primary' : ''}`}
      style={{ borderColor: meta.color + '60', borderLeftWidth: 4, borderLeftColor: meta.color }}
    >
      {/* Card header */}
      <div className="flex items-center gap-1.5 px-2 pt-2 pb-1">
        <span className="text-base">{meta.emoji}</span>
        <div className="flex-1 min-w-0">
          <div className="font-bold text-xs leading-tight">{meta.name}</div>
          {lens !== 'picture' && (
            <code className="text-xs font-mono text-muted-foreground">{meta.formula}</code>
          )}
        </div>
        <StatusBadge status={v.status} />
        <button
          onClick={() => { if (v.relatedMemberId) onHighlight(isClickHighlighted ? null : v.relatedMemberId); }}
          className={`text-xs px-1 py-0.5 rounded transition ${v.relatedMemberId ? 'hover:bg-muted cursor-pointer opacity-70 hover:opacity-100' : 'opacity-20 cursor-default'}`}
          title="Highlight member in canvas"
        >🎯</button>
        <button
          onClick={onPin}
          className={`text-xs px-1.5 py-0.5 rounded-full font-bold transition border ${isPinned ? 'bg-primary text-primary-foreground border-primary' : 'border-border hover:border-primary hover:text-primary'}`}
          title={isPinned ? 'Unpin formula' : 'Pin formula (keep visible)'}
        >{isPinned ? '📌' : '📎'}</button>
      </div>

      {/* Picture Play: diagram only */}
      {lens === 'picture' && (
        <div className="px-2 pb-2">
          {renderDiagram()}
          <p className="text-xs text-muted-foreground mt-1 italic">{meta.shortDesc}</p>
        </div>
      )}

      {/* Builder / Engineer Math */}
      {lens !== 'picture' && (
        <div className="px-2 pb-2 space-y-2">
          {/* Diagram */}
          <div className="flex justify-center">
            {renderDiagram()}
          </div>

          {/* Live values */}
          {v.status !== 'empty' && (
            <SubBlock lines={v.substitution.slice(0, lens === 'engineer' ? undefined : 4)} color={meta.color} />
          )}

          {/* Sliders */}
          {renderSliders()}

          {/* Answer */}
          <div className="text-xs font-mono font-bold px-2 py-1 rounded"
            style={{ background: meta.color + '18', color: meta.color }}>
            {v.answer}
          </div>

          {/* Explanation (engineer mode shows full, builder shows first sentence) */}
          {v.status !== 'empty' && (
            <p className="text-xs text-muted-foreground leading-tight">
              {lens === 'engineer' ? v.explanation : v.explanation.split('.')[0] + '.'}
            </p>
          )}

          {/* Before / After comparison */}
          {showComparison && snap && snap.status !== 'empty' && v.status !== 'empty' && (
            <div className="mt-1 border-t pt-1">
              <div className="text-xs font-bold text-muted-foreground mb-1 grid grid-cols-4 gap-1">
                <span>Variable</span><span>Before</span><span>After</span><span>Δ (%)</span>
              </div>
              {Object.entries(v.variables).slice(0, 4).map(([key, after]) => {
                const before = (snap.variables[key] as number) ?? (after as number);
                return <CompareRow key={key} label={key} before={before as number} after={after as number} unit="" />;
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ─── Main FormulaDock component ───────────────────────────────────────────────

export default function FormulaDock({
  towerState,
  solverResult,
  windForce,
  setWindForce,
  selectedMemberId,
  towerHook,
  onHighlight,
  highlightedId,
}: FormulaDockProps) {
  const lens = useLearningLens();

  // ── Dock display state (persisted to localStorage) ──
  const [dockState, setDockState] = useState<FormulaDockState>(() => loadDockState());
  useEffect(() => { saveDockState(dockState); }, [dockState]);

  // ── Comparison mode ──
  const [comparisonActive, setComparisonActive] = useState(false);
  const [snapshot, setSnapshot] = useState<AllFormulaValues | null>(null);

  // ── Drag state ──
  const isDragging = useRef(false);
  const dragRef = useRef({ mx0: 0, my0: 0, dx0: 0, dy0: 0 });

  // ── Compute all formula values ──
  const inputs = useMemo(() => ({ towerState, solverResult, windForce, selectedMemberId }), [towerState, solverResult, windForce, selectedMemberId]);
  const formulaValues = useMemo(() => computeAllFormulas(inputs), [inputs]);

  // ── Helpers for dock state ──
  const updateDock = useCallback(<K extends keyof FormulaDockState>(key: K, val: FormulaDockState[K]) => {
    setDockState(prev => ({ ...prev, [key]: val }));
  }, []);

  const togglePin = useCallback((id: FormulaId) => {
    setDockState(prev => {
      const isPinned = prev.pinnedIds.includes(id);
      if (isPinned) return { ...prev, pinnedIds: prev.pinnedIds.filter(p => p !== id) };
      if (prev.pinnedIds.length >= MAX_PINS) return prev; // already at max
      return { ...prev, pinnedIds: [...prev.pinnedIds, id] };
    });
  }, []);

  const nextFormula = useCallback(() => {
    setDockState(prev => {
      const idx = FORMULA_ORDER.indexOf(prev.activeFormulaId);
      return { ...prev, activeFormulaId: FORMULA_ORDER[(idx + 1) % FORMULA_ORDER.length] };
    });
  }, []);

  const prevFormula = useCallback(() => {
    setDockState(prev => {
      const idx = FORMULA_ORDER.indexOf(prev.activeFormulaId);
      return { ...prev, activeFormulaId: FORMULA_ORDER[(idx - 1 + FORMULA_ORDER.length) % FORMULA_ORDER.length] };
    });
  }, []);

  // ── Drag handlers ──
  function onDragPointerDown(e: React.PointerEvent<HTMLDivElement>) {
    isDragging.current = true;
    dragRef.current = { mx0: e.clientX, my0: e.clientY, dx0: dockState.x, dy0: dockState.y };
    e.currentTarget.setPointerCapture(e.pointerId);
    e.preventDefault();
  }

  function onDragPointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (!isDragging.current) return;
    const dx = e.clientX - dragRef.current.mx0;
    const dy = e.clientY - dragRef.current.my0;
    setDockState(prev => ({
      ...prev,
      x: Math.max(0, Math.min(window.innerWidth - DOCK_W - 8, dragRef.current.dx0 + dx)),
      y: Math.max(0, Math.min(window.innerHeight - 80, dragRef.current.dy0 + dy)),
    }));
  }

  function onDragPointerUp() {
    isDragging.current = false;
  }

  // ── Snapshot for comparison ──
  function takeSnapshot() {
    setSnapshot(formulaValues);
    setComparisonActive(true);
  }

  function clearComparison() {
    setComparisonActive(false);
    setSnapshot(null);
  }

  // ── Determine which cards to show ──
  const cardsToShow: FormulaId[] = (() => {
    if (dockState.viewMode === 'all') return [...FORMULA_ORDER];
    if (dockState.viewMode === 'pinned') {
      return dockState.pinnedIds.length > 0 ? [...dockState.pinnedIds] : [dockState.activeFormulaId];
    }
    return [dockState.activeFormulaId];
  })();

  const activeIdx = FORMULA_ORDER.indexOf(dockState.activeFormulaId);
  const activeMeta = FORMULA_META[dockState.activeFormulaId];

  if (!dockState.visible) {
    return (
      <button
        data-testid="formula-dock-toggle"
        onClick={() => updateDock('visible', true)}
        className="fixed bottom-4 right-4 z-[9990] hidden sm:flex items-center gap-1.5 px-3 py-2 rounded-xl shadow-lg bg-primary text-primary-foreground text-sm font-bold hover:bg-primary/90 transition"
        title="Open Live Formula Workspace"
      >🔬 Formulas</button>
    );
  }

  return (
    <div
      data-testid="formula-dock"
      style={{
        position: 'fixed',
        left: dockState.x,
        top: dockState.y,
        width: DOCK_W,
        zIndex: 9990,
        maxHeight: 'calc(100vh - 40px)',
        display: 'flex',
        flexDirection: 'column',
      }}
      className="hidden sm:flex"
    >
      {/* ─── Title bar (drag handle) ─────────────────────────────── */}
      <div
        className="flex items-center gap-1 px-2 py-1.5 bg-card border border-border rounded-t-xl shadow-lg cursor-grab active:cursor-grabbing select-none"
        style={{ borderBottom: `3px solid ${activeMeta.color}` }}
        onPointerDown={onDragPointerDown}
        onPointerMove={onDragPointerMove}
        onPointerUp={onDragPointerUp}
        onPointerCancel={onDragPointerUp}
      >
        <span className="text-sm">🔬</span>
        <span className="font-bold text-xs flex-1">Formula Workspace</span>

        {/* View mode buttons */}
        {(['one', 'pinned', 'all'] as DockViewMode[]).map(mode => (
          <button key={mode}
            onClick={e => { e.stopPropagation(); updateDock('viewMode', mode); }}
            title={{ one: 'Show one formula', pinned: 'Show pinned formulas', all: 'Show all formulas' }[mode]}
            className={`text-xs px-1.5 py-0.5 rounded font-mono transition ${dockState.viewMode === mode ? 'bg-primary text-primary-foreground' : 'hover:bg-muted'}`}
          >{{ one: '1', pinned: '📌', all: '☰' }[mode]}</button>
        ))}

        {/* Minimize */}
        <button
          onClick={e => { e.stopPropagation(); updateDock('minimized', !dockState.minimized); }}
          title={dockState.minimized ? 'Expand' : 'Minimise'}
          className="text-xs px-1.5 py-0.5 rounded hover:bg-muted transition font-mono"
        >{dockState.minimized ? '▼' : '▲'}</button>

        {/* Hide — onPointerDown stops propagation so the drag handler's
             e.preventDefault() does NOT swallow the click event */}
        <button
          onClick={e => { e.stopPropagation(); updateDock('visible', false); }}
          onPointerDown={e => e.stopPropagation()}
          title="Close formula dock"
          className="text-xs px-1.5 py-0.5 rounded hover:bg-destructive/10 hover:text-destructive transition"
        >×</button>
      </div>

      {/* ─── Body (hidden when minimized) ────────────────────────── */}
      {!dockState.minimized && (
        <div className="bg-card border border-t-0 border-border rounded-b-xl shadow-lg overflow-y-auto flex-1"
          style={{ maxHeight: 'calc(100vh - 180px)' }}>

          {/* Formula selector bar */}
          {dockState.viewMode === 'one' && (
            <div className="flex items-center gap-1 px-2 py-1.5 border-b bg-muted/30">
              <button onClick={prevFormula} className="text-xs px-1.5 py-0.5 rounded hover:bg-muted transition font-bold">←</button>
              <div className="flex-1 flex flex-wrap gap-1 justify-center">
                {FORMULA_ORDER.map(fid => (
                  <button key={fid}
                    onClick={() => updateDock('activeFormulaId', fid)}
                    title={FORMULA_META[fid].name}
                    className={`text-xs px-1.5 py-0.5 rounded-full transition ${dockState.activeFormulaId === fid ? 'ring-2 font-bold' : 'hover:bg-muted'}`}
                    style={dockState.activeFormulaId === fid ? { background: FORMULA_META[fid].color + '20', color: FORMULA_META[fid].color, outline: `2px solid ${FORMULA_META[fid].color}` } : {}}
                  >{FORMULA_META[fid].emoji}</button>
                ))}
              </div>
              <button onClick={nextFormula} className="text-xs px-1.5 py-0.5 rounded hover:bg-muted transition font-bold">→</button>
            </div>
          )}

          {/* Pinned formula selector (when in pinned mode) */}
          {dockState.viewMode === 'pinned' && dockState.pinnedIds.length === 0 && (
            <div className="px-3 py-2 text-xs text-muted-foreground italic">
              No formulas pinned yet. Switch to Show One, click 📎 to pin up to {MAX_PINS} cards.
            </div>
          )}

          {/* Comparison controls */}
          <div className="flex items-center gap-2 px-2 py-1.5 border-b bg-muted/10">
            <button
              onClick={takeSnapshot}
              className="text-xs px-2 py-0.5 rounded border hover:bg-muted transition"
              title="Snapshot current values for Before/After comparison"
            >📸 Snapshot</button>
            {comparisonActive && (
              <>
                <span className="text-xs text-green-700 font-bold">Before/After: ON</span>
                <button onClick={clearComparison} className="text-xs px-1.5 py-0.5 rounded hover:bg-muted transition">✕</button>
              </>
            )}
            {!comparisonActive && snapshot && (
              <button onClick={() => setComparisonActive(true)} className="text-xs px-2 py-0.5 rounded border hover:bg-muted transition">Show Δ</button>
            )}
            <button
              onClick={() => setDockState(prev => ({ ...prev, ...DEFAULT_POS }))}
              className="text-xs px-2 py-0.5 rounded border hover:bg-muted transition ml-auto"
              title="Move dock to home position"
            >⌖ Home pos.</button>
          </div>

          {/* Learning lens label */}
          <div className="px-2 py-1 text-xs text-muted-foreground border-b bg-muted/5">
            {lens === 'picture' ? '🎨 Picture Play' : lens === 'builder' ? '🔧 Builder Math' : '🔬 Engineer Math'}
            {' · '}
            {dockState.pinnedIds.length}/{MAX_PINS} pinned
          </div>

          {/* Formula cards */}
          <div className="px-2 pt-2 pb-1">
            {cardsToShow.map(fid => (
              <FormulaCard
                key={fid}
                id={fid}
                inputs={{ windForce, selectedMemberId }}
                values={formulaValues}
                snapshotValues={snapshot}
                showComparison={comparisonActive}
                isPinned={dockState.pinnedIds.includes(fid)}
                isActive={fid === dockState.activeFormulaId}
                onPin={() => togglePin(fid)}
                onHighlight={onHighlight ?? (() => {})}
                highlightedId={highlightedId}
                onSetWindForce={setWindForce}
                onDispatch={towerHook.dispatch}
                towerState={towerState}
                lens={lens}
              />
            ))}
          </div>

          {/* Revert last slider change (separate from main undo stack label) */}
          {towerHook.canUndo && (
            <div className="px-2 pb-2">
              <button
                data-testid="formula-dock-revert"
                onClick={towerHook.undo}
                className="w-full text-xs py-1 rounded border border-border hover:bg-muted transition text-muted-foreground"
              >↩ Revert last slider change</button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ─── Toggle button (shown when dock is closed) ────────────────────────────────

export function FormulaDockToggle({ onClick }: { onClick: () => void }) {
  return (
    <button
      data-testid="formula-dock-toggle"
      onClick={onClick}
      className="fixed bottom-4 right-4 z-[9990] hidden sm:flex items-center gap-1.5 px-3 py-2 rounded-xl shadow-lg bg-primary text-primary-foreground text-sm font-bold hover:bg-primary/90 transition"
      title="Open Live Formula Workspace"
    >
      🔬 Formulas
    </button>
  );
}
