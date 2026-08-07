/**
 * TrussCanvas — Interactive SVG drag-and-drop tower construction workspace.
 * Replaces the slider-only Build tab for the Candy Tower project.
 *
 * Grid coordinate system:
 *   Model coords: x in metres, origin at tower base centre; y = 0 is ground.
 *   SVG coords: derived by modelToSVG(). Y increases downward.
 */
import { useState, useCallback, useEffect, useRef, useMemo, type ReactElement } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import DollAvatar, { type DollPose } from '@/components/DollAvatar';
import { useAppState } from '@/lib/stateStore';
import { playSnap, playDelete, playUndo } from '@/lib/audio';
import type { UseTowerStateReturn } from '@/lib/hooks/useTowerState';
import type {
  TowerState, TowerNode, TowerMember, Vec2,
  MemberKind, MaterialDefinition, SolverResult,
} from '@/lib/engines/towerModel';
import {
  GRID_PX, CANVAS_W, CANVAS_H, GROUND_SVG_Y, ORIGIN_SVG_X,
  GRID_X_MIN, GRID_X_MAX, GRID_Y_MIN, GRID_Y_MAX,
  modelToSVG, svgToModel, snapToGrid, clientToSVGGrid, posEq,
  memberLengthM, braceAngleDeg, isBraceValid, memberCostCalc, totalCost,
  detectUnstableStories, amplifiedModelPos,
} from '@/lib/engines/trussHelpers';
import { solve, applyWindLoad } from '@/lib/engines/trussEngine';

// Re-export for CandyTower.tsx header cost badge
export { totalCost };

// ─── State helpers ───────────────────────────────────────────────────────────

function genId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function findNodeAt(state: TowerState, pos: Vec2): TowerNode | undefined {
  return state.nodes.find(n => posEq(n.pos, pos));
}

function ensureNode(state: TowerState, pos: Vec2): [TowerNode, TowerState] {
  const existing = findNodeAt(state, pos);
  if (existing) return [existing, state];
  const node: TowerNode = { id: `n-${genId()}`, pos, fx: 0, fy: 0 };
  return [node, { ...state, nodes: [...state.nodes, node] }];
}

function buildMember(
  nodeA: TowerNode, nodeB: TowerNode, kind: MemberKind, mat: MaterialDefinition,
): TowerMember {
  const area = 0.04;
  return {
    id: `m-${genId()}`,
    nodeAId: nodeA.id, nodeBId: nodeB.id, kind,
    area,
    modulus: mat.modulus,
    tensileCapacity: mat.tensileStrength * area,
    compressiveCapacity: mat.compressiveStrength * area,
    layers: 1, materialId: mat.id,
    costPerMetre: mat.costPerMetrePerLayer,
    active: true, isGhost: false,
  };
}

/** Remove nodes that have no remaining active members. */
function pruneUnusedNodes(state: TowerState): TowerState {
  const usedIds = new Set<string>();
  state.members.filter(m => !m.isGhost).forEach(m => {
    usedIds.add(m.nodeAId);
    usedIds.add(m.nodeBId);
  });
  // Always keep support nodes
  state.supports.forEach(s => usedIds.add(s.nodeId));
  return { ...state, nodes: state.nodes.filter(n => usedIds.has(n.id)) };
}

// ─── Part definitions ────────────────────────────────────────────────────────

interface PartDef {
  kind: MemberKind;
  label: string;
  emoji: string;
  description: string;
  /** [dx, dy] of nodeB relative to placement snap point (nodeA). */
  dxDy: [number, number];
  defaultMaterialId: string;
  /** When true, places only a node (marshmallow joint marker) — no member created. */
  nodeOnly?: boolean;
  /** If set, places a support of this type at posA instead of creating a member. */
  supportOnly?: 'pin' | 'roller-y' | 'roller-x';
}

const PART_DEFS: PartDef[] = [
  { kind: 'column',         label: 'Column',       emoji: '🍬', description: 'Vertical candy cane column',      dxDy: [0, 1],  defaultMaterialId: 'candy-cane'  },
  { kind: 'beam',           label: 'Beam',         emoji: '🍫', description: 'Horizontal chocolate beam',       dxDy: [1, 0],  defaultMaterialId: 'chocolate'   },
  { kind: 'diagonal-left',  label: 'Brace /',      emoji: '🍭', description: 'Left-rising diagonal brace (45°–80°)', dxDy: [1, 1],  defaultMaterialId: 'candy-cane'  },
  { kind: 'diagonal-right', label: 'Brace \\',     emoji: '🍭', description: 'Right-rising diagonal brace',    dxDy: [-1, 1], defaultMaterialId: 'candy-cane'  },
  { kind: 'floor',          label: 'Floor',        emoji: '🧁', description: 'Floor platform',                  dxDy: [1, 0],  defaultMaterialId: 'chocolate'   },
  { kind: 'foundation',     label: 'Foundation',   emoji: '🏗️', description: 'Ground foundation block',        dxDy: [1, 0],  defaultMaterialId: 'chocolate'   },
  { kind: 'column',         label: 'Joint',        emoji: '🍡', description: 'Marshmallow joint — snap-point node', dxDy: [0, 0],  defaultMaterialId: 'marshmallow', nodeOnly: true },
  { kind: 'foundation',     label: 'Pinned',       emoji: '🔺', description: 'Pinned support — fix both x and y at a node', dxDy: [0, 0], defaultMaterialId: 'chocolate', supportOnly: 'pin' },
  { kind: 'foundation',     label: 'Roller',       emoji: '🔘', description: 'Roller support — fix y only, free to slide in x', dxDy: [0, 0], defaultMaterialId: 'chocolate', supportOnly: 'roller-y' },
];

// Material colors
const MAT_COLORS: Record<string, string> = {
  'candy-cane':  '#FF6B9D',
  'chocolate':   '#7B4F2A',
  'marshmallow': '#FFF5E4',
  'gummy-bear':  '#FF9F1C',
  'wafer-stick': '#F5DEB3',
  'licorice':    '#2D1B4E',
};

const KIND_STROKE: Record<MemberKind, number> = {
  column: 5, beam: 5, 'diagonal-left': 4, 'diagonal-right': 4,
  floor: 6, foundation: 8,
};

// ─── Mode discriminated union ─────────────────────────────────────────────────

type Mode =
  | { kind: 'idle' }
  | { kind: 'yard-drag'; part: PartDef; snapA: Vec2; snapB: Vec2; valid: boolean; err: string }
  | { kind: 'endpoint-drag'; memberId: string; which: 'A' | 'B'; snapNew: Vec2; valid: boolean; err: string }
  | { kind: 'selected'; memberId: string };

// ─── Utilization colour scale ─────────────────────────────────────────────────

/**
 * Returns a colour for a member based on its structural utilization (0–1+).
 * Falls back to the material colour when no solver result is available.
 */
function utilizationColor(util: number | undefined, matColor: string): string {
  if (util === undefined) return matColor;
  if (util <= 0) return matColor;          // no significant load — show material colour
  if (util < 0.5)  return '#06A77D';      // green  — safe
  if (util < 0.8)  return '#FFBE0B';      // yellow — moderate
  if (util < 1.0)  return '#FF6B35';      // orange — high
  return '#E63946';                        // red    — failed / over capacity
}

// ─── Main component ──────────────────────────────────────────────────────────

interface TrussCanvasProps {
  towerHook: UseTowerStateReturn;
  /** Called whenever the solver produces a new result (or null when the structure is empty/cleared). */
  onSolverResult?: (result: SolverResult | null) => void;
  /** Member id highlighted from MathTab formula click; renders a teal glow ring. */
  highlightedMathId?: string | null;
  /** Shared wind force lifted to CandyTower — slider value in Newtons. */
  windForce?: number;
  /** Setter for the shared wind force (lifted to CandyTower). */
  setWindForce?: (v: number) => void;
  /** Called when the user selects or deselects a member (lifted to CandyTower for FormulaDock). */
  onMemberSelect?: (memberId: string | null) => void;
}

export default function TrussCanvas({ towerHook, onSolverResult, highlightedMathId, windForce: windForceProp, setWindForce: setWindForceProp, onMemberSelect }: TrussCanvasProps) {
  const { state, dispatch, undo, redo, canUndo, canRedo } = towerHook;
  const svgRef = useRef<SVGSVGElement>(null);
  const [mode, setMode] = useState<Mode>({ kind: 'idle' });
  const [errMsg, setErrMsg] = useState('');
  const [kbCursor, setKbCursor] = useState<Vec2 | null>(null);
  const [kbPart, setKbPart] = useState<PartDef | null>(null);
  // Wind force: prefer lifted prop from CandyTower; fall back to local state for standalone use
  const [windForceLocal, setWindForceLocal] = useState(2000);
  const windForce = windForceProp ?? windForceLocal;
  const setWindForce = setWindForceProp ?? setWindForceLocal;

  // Mission banner — dismissed state lives in localStorage
  const [missionDismissed, setMissionDismissed] = useState(() => {
    try { return localStorage.getItem('candy-tower-mission-dismissed') === '1'; } catch { return false; }
  });
  function dismissMission() {
    setMissionDismissed(true);
    try { localStorage.setItem('candy-tower-mission-dismissed', '1'); } catch {}
  }

  const [view, setView] = useState({ panX: 0, panY: 0, scale: 1 });
  const [panStart, setPanStart] = useState<{ svgX: number; svgY: number; panX: number; panY: number } | null>(null);
  const [panMoved, setPanMoved] = useState(false);

  // Doll panel — state only; pose computation deferred until after Computed block
  const [dollSize, setDollSize] = useState(100); // 60–200px (controlled by slider)
  const [briefPose, setBriefPose] = useState<DollPose | null>(null);
  const briefTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Track the most-recently placed member id for the pop-in animation
  const [justPlacedId, setJustPlacedId] = useState<string | null>(null);
  const justPlacedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Hover state — drives the candy-hover halo
  const [hoveredMemberId, setHoveredMemberId] = useState<string | null>(null);
  // Engineering X-Ray mode: T/C labels, utilization colors, reaction arrows, stress equation
  const [xRayMode, setXRayMode] = useState(false);

  // ── Deformation display ───────────────────────────────────────────────────
  // Visual amplification factor for nodal displacements. 0 = off (undeformed).
  // Physics values are NEVER mutated — this only scales the SVG rendering.
  const DEFORM_AMP_OPTIONS = [0, 50, 200, 500, 2000] as const;
  const [deformAmp, setDeformAmp] = useState<number>(500);

  const [appState] = useAppState();
  const activeDoll = appState.dolls[appState.activeDollIndex] ?? appState.dolls[0];
  const soundEnabled = appState.preferences.soundEnabled;

  function flashBriefPose(pose: DollPose, ms = 1500) {
    setBriefPose(pose);
    if (briefTimerRef.current) clearTimeout(briefTimerRef.current);
    briefTimerRef.current = setTimeout(() => setBriefPose(null), ms);
  }

  // Cleanup timers on unmount
  useEffect(() => () => {
    if (briefTimerRef.current) clearTimeout(briefTimerRef.current);
    if (justPlacedTimerRef.current) clearTimeout(justPlacedTimerRef.current);
  }, []);

  // Lift selected member id to CandyTower (for FormulaDock)
  useEffect(() => {
    if (mode.kind === 'selected') {
      onMemberSelect?.(mode.memberId);
    } else {
      onMemberSelect?.(null);
    }
  }, [mode, onMemberSelect]);

  // Computed
  const cost = useMemo(() => totalCost(state), [state]);
  const unstable = useMemo(() => detectUnstableStories(state), [state]);

  /** Real truss solver result — recomputed on every state or wind-force change. */
  const solverResult = useMemo<SolverResult | null>(() => {
    const activeMembers = state.members.filter(m => m.active && !m.isGhost);
    if (activeMembers.length === 0) return null;
    try {
      const loaded = applyWindLoad(state, windForce);
      return solve(loaded);
    } catch {
      return null;
    }
  }, [state, windForce]);

  // Always notify parent when solver result changes — including null (empty/cleared structure)
  useEffect(() => {
    if (onSolverResult) onSolverResult(solverResult);
  }, [solverResult, onSolverResult]);

  // Build-tab doll pose — computed after unstable + solverResult are ready
  const baseDollPose = useMemo((): DollPose => {
    if (mode.kind === 'yard-drag')  return 'carrying-beam';
    if (mode.kind === 'selected')   return 'inspecting';
    if (errMsg)                     return 'warning';
    if (unstable.size > 0)          return 'warning';
    if (solverResult?.isMechanism)  return 'surprised';
    if (solverResult && !solverResult.isMechanism) {
      if (solverResult.safetyFactor >= 1.5) return 'celebrating';
      if (solverResult.safetyFactor < 1)    return 'warning';
    }
    return 'standing';
  }, [mode, errMsg, unstable, solverResult]);

  const currentDollPose: DollPose = briefPose ?? baseDollPose;

  // ── Companion doll canvas-walk position ──────────────────────────────
  // `right` % of the canvas div — higher value moves doll further left
  const dollCanvasRight = useMemo((): string => {
    switch (currentDollPose) {
      case 'carrying-beam':   return '3%';   // right edge — just grabbed a piece
      case 'placing-member':  return '18%';  // walks toward tower center
      case 'celebrating':     return '35%';  // near tower center — jumping with joy
      case 'calculating':     return '5%';   // standing back, thinking
      case 'warning':         return '20%';  // moved to a "safe distance"
      case 'surprised':       return '2%';   // ran to far right corner
      case 'laughing-collapse': return '2%'; // still far right, laughing
      case 'sheltering-lightning': return '3%'; // huddled at right edge
      case 'balancing-earthquake': return '12%'; // bracing midway
      case 'inspecting':      return '10%';  // leaning toward the structure
      default:                return '4%';   // standing at rest
    }
  }, [currentDollPose]);

  // ── Story narrative: doll says something based on build state ────────
  const dollNarrative = useMemo((): string | null => {
    const name = activeDoll.name || 'Your engineer';
    const memberCount = state.members.filter(m => m.active && !m.isGhost).length;
    if (memberCount === 0) return null; // show mission text when canvas is empty

    // Find the most-stressed member to give specific guidance
    const worstEntry = solverResult
      ? Object.entries(solverResult.members).sort(([, a], [, b]) => b.utilization - a.utilization)[0]
      : null;
    const worstMemberId = worstEntry?.[0];
    const worstUtil = worstEntry?.[1]?.utilization ?? 0;
    const worstKind = worstMemberId
      ? state.members.find(m => m.id === worstMemberId)?.kind ?? 'member'
      : 'member';

    if (currentDollPose === 'laughing-collapse')
      return `${name} says: Ha! Watch out for falling candy! 😂`;
    if (currentDollPose === 'surprised')
      return `${name} says: Uh oh — the tower is wobbly! 😮`;
    if (currentDollPose === 'celebrating' && solverResult && solverResult.safetyFactor >= 5)
      return `${name} says: The Candy Queen will love this! ✨`;
    if (currentDollPose === 'celebrating')
      return `${name} says: Looking strong! Can we do even better? 🌟`;
    if (currentDollPose === 'warning' && worstUtil >= 1.0)
      return `${name} says: That ${worstKind} is cracking! ⚠️`;
    if (currentDollPose === 'warning' && worstUtil >= 0.8)
      return `${name} says: The ${worstKind} is under stress! ⚠️`;
    if (currentDollPose === 'warning')
      return `${name} says: Careful — this might not hold! ⚠️`;
    if (currentDollPose === 'placing-member' && memberCount === 1)
      return `${name} says: Let's see if this will hold! 🔧`;
    if (currentDollPose === 'placing-member')
      return `${name} says: Good — keep building! 🍬`;
    if (currentDollPose === 'calculating')
      return `${name} says: Running the numbers... 🧮`;
    return null;
  }, [currentDollPose, activeDoll.name, state.members, solverResult]);

  const selectedMember = mode.kind === 'selected'
    ? state.members.find(m => m.id === mode.memberId) ?? null
    : null;

  // ── Keyboard shortcuts ──────────────────────────────────────────────────

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'z' && (e.ctrlKey || e.metaKey) && !e.shiftKey) { e.preventDefault(); undo(); if (soundEnabled) playUndo(); }
      if ((e.key === 'y' && (e.ctrlKey || e.metaKey)) || (e.key === 'z' && e.shiftKey && (e.ctrlKey || e.metaKey))) { e.preventDefault(); redo(); }
      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (mode.kind === 'selected') deleteMember(mode.memberId);
      }
      if (e.key === 'Escape') { setMode({ kind: 'idle' }); setKbPart(null); setKbCursor(null); }
      // Keyboard placement navigation
      if (kbPart && kbCursor) {
        const moves: Record<string, Vec2> = {
          ArrowLeft: { x: -1, y: 0 }, ArrowRight: { x: 1, y: 0 },
          ArrowUp: { x: 0, y: 1 },    ArrowDown:  { x: 0, y: -1 },
        };
        if (e.key in moves) {
          e.preventDefault();
          const m = moves[e.key];
          setKbCursor(snapToGrid({ x: kbCursor.x + m.x, y: kbCursor.y + m.y }));
        }
        if (e.key === 'Enter') {
          e.preventDefault();
          placeFromKbCursor();
        }
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mode, undo, redo, kbPart, kbCursor, state, soundEnabled]);

  // ── Zoom via non-passive wheel listener ────────────────────────────────

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    function onWheel(e: WheelEvent) {
      e.preventDefault();
      const rect = svg!.getBoundingClientRect();
      const mouseX = (e.clientX - rect.left) * (CANVAS_W / rect.width);
      const mouseY = (e.clientY - rect.top) * (CANVAS_H / rect.height);
      const factor = e.deltaY < 0 ? 1.12 : 0.88;
      setView(v => {
        const newScale = Math.min(5, Math.max(0.25, v.scale * factor));
        const gx = (mouseX - v.panX) / v.scale;
        const gy = (mouseY - v.panY) / v.scale;
        return { scale: newScale, panX: mouseX - gx * newScale, panY: mouseY - gy * newScale };
      });
    }
    svg.addEventListener('wheel', onWheel, { passive: false });
    return () => svg.removeEventListener('wheel', onWheel);
  }, []);

  // ── Placement helpers ───────────────────────────────────────────────────

  function getMat(id: string): MaterialDefinition {
    return state.materials.find(m => m.id === id) ?? state.materials[0];
  }

  function placeFromKbCursor() {
    if (!kbPart || !kbCursor) return;
    const posA = kbCursor;
    const posB = snapToGrid({ x: posA.x + kbPart.dxDy[0], y: posA.y + kbPart.dxDy[1] });
    placePartAt(kbPart, posA, posB);
    setKbPart(null);
    setKbCursor(null);
  }

  function placePartAt(part: PartDef, posA: Vec2, posB: Vec2) {
    // Marshmallow joint: place node marker only, no structural member
    if (part.nodeOnly) {
      let s = state;
      let n: TowerNode;
      [n, s] = ensureNode(s, posA);
      s = { ...s, nodes: s.nodes.map(nd => nd.id === n.id ? { ...nd, isJoint: true } : nd) };
      dispatch(s, 'place-joint');
      return;
    }
    if (part.supportOnly) {
      let s = state;
      let n: TowerNode;
      [n, s] = ensureNode(s, posA);
      // Only add if not already there
      if (!s.supports.some(sp => sp.nodeId === n.id && sp.type === part.supportOnly)) {
        const sp = { id: `sp-${genId()}`, nodeId: n.id, type: part.supportOnly };
        s = { ...s, supports: [...s.supports, sp] };
      }
      dispatch(s, `place-${part.supportOnly}`);
      setMode({ kind: 'idle' });
      return;
    }
    if (posEq(posA, posB)) { flash('Parts need two different endpoints!'); return; }
    const fakeA: TowerNode = { id: '', pos: posA, fx: 0, fy: 0 };
    const fakeB: TowerNode = { id: '', pos: posB, fx: 0, fy: 0 };
    if (part.kind === 'diagonal-left' || part.kind === 'diagonal-right') {
      const ang = braceAngleDeg(fakeA, fakeB);
      if (!isBraceValid(ang)) {
        flash(`Brace angle ${ang.toFixed(0)}° is outside 45–80°. Try a different position! 🎯`);
        return;
      }
    }
    const mat = getMat(part.defaultMaterialId);
    let s = state;
    let nA: TowerNode; let nB: TowerNode;
    [nA, s] = ensureNode(s, posA);
    [nB, s] = ensureNode(s, posB);
    const member = buildMember(nA, nB, part.kind, mat);
    // Add ground supports for foundations
    let supports = [...s.supports];
    if (part.kind === 'foundation' || posA.y === 0 || posB.y === 0) {
      if (!supports.some(sp => sp.nodeId === nA.id)) {
        supports.push({ id: `sp-${genId()}`, nodeId: nA.id, type: 'pin' });
      }
      if (!supports.some(sp => sp.nodeId === nB.id)) {
        supports.push({ id: `sp-${genId()}`, nodeId: nB.id, type: 'roller-y' });
      }
    }
    dispatch({ ...s, members: [...s.members, member], supports }, `place-${part.kind}`);
    flashBriefPose('placing-member');
    if (soundEnabled) playSnap();
    // Trigger pop-in animation for the newly placed member
    setJustPlacedId(member.id);
    if (justPlacedTimerRef.current) clearTimeout(justPlacedTimerRef.current);
    justPlacedTimerRef.current = setTimeout(() => setJustPlacedId(null), 400);
    setMode({ kind: 'selected', memberId: member.id });
  }

  // ── SVG pointer event handling ──────────────────────────────────────────

  function pointerGridPos(e: React.PointerEvent<SVGSVGElement>): Vec2 {
    if (!svgRef.current) return { x: 0, y: 0 };
    const rect = svgRef.current.getBoundingClientRect();
    const svgX = (e.clientX - rect.left) * (CANVAS_W / rect.width);
    const svgY = (e.clientY - rect.top) * (CANVAS_H / rect.height);
    // Undo view group transform before converting to model coords
    const gx = (svgX - view.panX) / view.scale;
    const gy = (svgY - view.panY) / view.scale;
    return snapToGrid(svgToModel(gx, gy));
  }

  function svgCoords(e: React.PointerEvent<SVGSVGElement>): { svgX: number; svgY: number } {
    if (!svgRef.current) return { svgX: 0, svgY: 0 };
    const rect = svgRef.current.getBoundingClientRect();
    return {
      svgX: (e.clientX - rect.left) * (CANVAS_W / rect.width),
      svgY: (e.clientY - rect.top) * (CANVAS_H / rect.height),
    };
  }

  function onSVGPointerMove(e: React.PointerEvent<SVGSVGElement>) {
    // Handle canvas pan
    if (panStart) {
      const { svgX, svgY } = svgCoords(e);
      const dx = svgX - panStart.svgX;
      const dy = svgY - panStart.svgY;
      if (Math.abs(dx) > 2 || Math.abs(dy) > 2) {
        setPanMoved(true);
        setView(v => ({ ...v, panX: panStart.panX + dx, panY: panStart.panY + dy }));
      }
      return;
    }
    const grid = pointerGridPos(e);
    if (mode.kind === 'yard-drag') {
      const posA = grid;
      if (mode.part.nodeOnly || mode.part.supportOnly) {
        setMode({ ...mode, snapA: posA, snapB: posA });
        return;
      }
      const posB = snapToGrid({ x: posA.x + mode.part.dxDy[0], y: posA.y + mode.part.dxDy[1] });
      let valid = true; let err = '';
      if (mode.part.kind === 'diagonal-left' || mode.part.kind === 'diagonal-right') {
        const fA: TowerNode = { id: '', pos: posA, fx: 0, fy: 0 };
        const fB: TowerNode = { id: '', pos: posB, fx: 0, fy: 0 };
        const ang = braceAngleDeg(fA, fB);
        valid = isBraceValid(ang);
        if (!valid) err = `${ang.toFixed(0)}° — needs 45°–80°`;
      }
      setMode({ ...mode, snapA: posA, snapB: posB, valid, err });
    } else if (mode.kind === 'endpoint-drag') {
      const member = state.members.find(m => m.id === mode.memberId);
      if (!member) return;
      const otherNodeId = mode.which === 'A' ? member.nodeBId : member.nodeAId;
      const otherNode = state.nodes.find(n => n.id === otherNodeId)!;
      const newPos = grid;
      const fA: TowerNode = { id: '', pos: mode.which === 'A' ? newPos : otherNode.pos, fx: 0, fy: 0 };
      const fB: TowerNode = { id: '', pos: mode.which === 'B' ? newPos : otherNode.pos, fx: 0, fy: 0 };
      let valid = true; let err = '';
      if (member.kind === 'diagonal-left' || member.kind === 'diagonal-right') {
        const ang = braceAngleDeg(fA, fB);
        valid = isBraceValid(ang);
        if (!valid) err = `${ang.toFixed(0)}° — needs 45°–80°`;
      }
      if (posEq(newPos, otherNode.pos)) { valid = false; err = 'Endpoints must be different!'; }
      setMode({ ...mode, snapNew: newPos, valid, err });
    }
  }

  function onSVGPointerUp(e: React.PointerEvent<SVGSVGElement>) {
    if (panStart) {
      if (!panMoved) setMode({ kind: 'idle' }); // click on bg → deselect
      setPanStart(null);
      setPanMoved(false);
      return;
    }
    if (mode.kind === 'yard-drag') {
      if (mode.valid) placePartAt(mode.part, mode.snapA, mode.snapB);
      else flash(mode.err || 'Invalid placement');
      setMode({ kind: 'idle' });
    } else if (mode.kind === 'endpoint-drag' && mode.valid) {
      moveEndpoint(mode.memberId, mode.which, mode.snapNew);
      setMode({ kind: 'selected', memberId: mode.memberId });
    } else if (mode.kind === 'endpoint-drag') {
      flash(mode.err);
      setMode({ kind: 'selected', memberId: mode.memberId });
    }
  }

  function onSVGPointerDown(e: React.PointerEvent<SVGSVGElement>) {
    if (mode.kind === 'yard-drag' || mode.kind === 'endpoint-drag') return;
    if ((e.target as SVGElement).dataset.type === 'canvas-bg') {
      // Start pan tracking; deselect only if no movement (click, not drag)
      const { svgX, svgY } = svgCoords(e);
      setPanStart({ svgX, svgY, panX: view.panX, panY: view.panY });
      setPanMoved(false);
      e.currentTarget.setPointerCapture(e.pointerId);
    }
  }

  // ── Member operations ───────────────────────────────────────────────────

  function selectMember(id: string) {
    setMode({ kind: 'selected', memberId: id });
  }

  function deleteMember(id: string) {
    const updated = state.members.map(m =>
      m.id === id ? { ...m, active: false, isGhost: true } : m
    );
    const next = pruneUnusedNodes({ ...state, members: updated });
    dispatch(next, 'delete-member');
    if (soundEnabled) playDelete();
    setMode({ kind: 'idle' });
  }

  function restoreGhost(id: string) {
    const updated = state.members.map(m =>
      m.id === id ? { ...m, active: true, isGhost: false } : m
    );
    // Re-add nodes if needed
    const ghost = state.members.find(m => m.id === id)!;
    let s = { ...state, members: updated };
    const origA = state.nodes.find(n => n.id === ghost.nodeAId);
    const origB = state.nodes.find(n => n.id === ghost.nodeBId);
    if (origA && !s.nodes.find(n => n.id === origA.id)) {
      s = { ...s, nodes: [...s.nodes, origA] };
    }
    if (origB && !s.nodes.find(n => n.id === origB.id)) {
      s = { ...s, nodes: [...s.nodes, origB] };
    }
    dispatch(s, 'restore-ghost');
    setMode({ kind: 'selected', memberId: id });
  }

  function moveEndpoint(memberId: string, which: 'A' | 'B', newPos: Vec2) {
    const member = state.members.find(m => m.id === memberId)!;
    const oldNodeId = which === 'A' ? member.nodeAId : member.nodeBId;
    let s = state;
    let newNode: TowerNode;
    [newNode, s] = ensureNode(s, newPos);
    // Count other members using the old node
    const oldNodeUsedElsewhere = s.members.filter(m =>
      m.id !== memberId && !m.isGhost && (m.nodeAId === oldNodeId || m.nodeBId === oldNodeId)
    ).length > 0;
    const updated = s.members.map(m => {
      if (m.id !== memberId) return m;
      return which === 'A'
        ? { ...m, nodeAId: newNode.id }
        : { ...m, nodeBId: newNode.id };
    });
    s = { ...s, members: updated };
    if (!oldNodeUsedElsewhere) {
      s = { ...s, nodes: s.nodes.filter(n => n.id !== oldNodeId) };
    }
    dispatch(s, 'move-endpoint');
  }

  function thickenMember(id: string, delta: number) {
    const updated = state.members.map(m => {
      if (m.id !== id) return m;
      const layers = Math.max(1, Math.min(4, m.layers + delta));
      const area = 0.04 * layers;
      const mat = getMat(m.materialId);
      return {
        ...m, layers, area,
        tensileCapacity: mat.tensileStrength * area,
        compressiveCapacity: mat.compressiveStrength * area,
        // costPerMetre stays as per-layer rate; totalCost multiplies by layers
        costPerMetre: mat.costPerMetrePerLayer,
      };
    });
    dispatch({ ...state, members: updated }, 'thicken');
  }

  function changeMaterial(id: string, matId: string) {
    const mat = getMat(matId);
    const updated = state.members.map(m => {
      if (m.id !== id) return m;
      const area = 0.04 * m.layers;
      return {
        ...m, materialId: matId, modulus: mat.modulus,
        tensileCapacity: mat.tensileStrength * area,
        compressiveCapacity: mat.compressiveStrength * area,
        costPerMetre: mat.costPerMetrePerLayer * m.layers,
      };
    });
    dispatch({ ...state, members: updated }, 'change-material');
  }

  function duplicateMember(id: string) {
    const m = state.members.find(x => x.id === id)!;
    const nA = state.nodes.find(n => n.id === m.nodeAId)!;
    const nB = state.nodes.find(n => n.id === m.nodeBId)!;
    // Offset by 1 in x
    const newPosA = snapToGrid({ x: nA.pos.x + 1, y: nA.pos.y });
    const newPosB = snapToGrid({ x: nB.pos.x + 1, y: nB.pos.y });
    let s = state;
    let newNA: TowerNode; let newNB: TowerNode;
    [newNA, s] = ensureNode(s, newPosA);
    [newNB, s] = ensureNode(s, newPosB);
    const mat = getMat(m.materialId);
    const newMember = buildMember(newNA, newNB, m.kind, mat);
    dispatch({ ...s, members: [...s.members, { ...newMember, layers: m.layers }] }, 'duplicate');
    setMode({ kind: 'selected', memberId: newMember.id });
  }

  function flash(msg: string) {
    setErrMsg(msg);
    setTimeout(() => setErrMsg(''), 3000);
  }

  // ── Yard drag start ─────────────────────────────────────────────────────

  function startYardDrag(e: React.PointerEvent<HTMLButtonElement>, part: PartDef) {
    e.preventDefault();
    if (!svgRef.current) return;
    const grid = clientToSVGGrid(e.clientX, e.clientY, svgRef.current);
    const posB = (part.nodeOnly || part.supportOnly)
      ? grid
      : snapToGrid({ x: grid.x + part.dxDy[0], y: grid.y + part.dxDy[1] });
    setMode({ kind: 'yard-drag', part, snapA: grid, snapB: posB, valid: true, err: '' });
  }

  function startKbPlacement(part: PartDef) {
    setKbPart(part);
    setKbCursor({ x: 0, y: 0 });
    flash('Arrow keys to move cursor, Enter to place, Escape to cancel');
  }

  // ── Render helpers ──────────────────────────────────────────────────────

  function memberColor(m: TowerMember): string {
    const result = solverResult?.members?.[m.id];
    return utilizationColor(result?.utilization, MAT_COLORS[m.materialId] ?? '#888');
  }

  // ── Candy shape rendering helpers ──────────────────────────────────────

  /** Returns material-specific decorative SVG elements drawn on top of the
   *  candy bar body.  All coordinates are in SVG px. */
  function renderCandyDecor(
    pA: { x: number; y: number }, pB: { x: number; y: number },
    matId: string, halfW: number, len: number,
    ux: number, uy: number, px: number, py: number,
    angle: number, cx: number, cy: number,
  ) {
    // Shared guard: degenerate members from the optimizer can have non-finite
    // or extremely large len, which makes Math.floor(len/N) exceed V8's max
    // array length (2^32-1) and crash with "Invalid array length".
    if (!Number.isFinite(len) || len <= 0 || len > 10_000) return null;

    switch (matId) {
      case 'candy-cane': {
        // Diagonal white stripe bands across the bar
        const stripeCount = Math.min(500, Math.max(2, Math.floor(len / 18)));
        return Array.from({ length: stripeCount }, (_, i) => {
          const t = (i + 0.5) / stripeCount;
          const sx = pA.x + ux * t * len;
          const sy = pA.y + uy * t * len;
          return (
            <line key={i}
              x1={sx + px * halfW} y1={sy + py * halfW}
              x2={sx - px * halfW} y2={sy - py * halfW}
              stroke="rgba(255,255,255,0.65)" strokeWidth={halfW * 0.75}
              strokeLinecap="round" />
          );
        });
      }
      case 'chocolate': {
        // Perpendicular segment-divider lines
        // Guard: non-finite, negative, or extremely large len would crash Array.from
        // (V8 max array length is 2^32-1; also cap at 500 segments for any real member)
        if (!Number.isFinite(len) || len <= 0) return null;
        const segCount = Math.max(1, Math.floor(len / 22));
        if (segCount <= 1 || segCount > 500) return null;
        return Array.from({ length: segCount - 1 }, (_, i) => {
          const t = (i + 1) / segCount;
          const sx = pA.x + ux * t * len;
          const sy = pA.y + uy * t * len;
          return (
            <line key={i}
              x1={sx + px * halfW * 0.88} y1={sy + py * halfW * 0.88}
              x2={sx - px * halfW * 0.88} y2={sy - py * halfW * 0.88}
              stroke="rgba(0,0,0,0.38)" strokeWidth={1.5} />
          );
        });
      }
      case 'marshmallow': {
        // Inner soft oval — puffy look
        return (
          <rect x={cx - len * 0.4} y={cy - halfW * 0.55}
            width={len * 0.8} height={halfW * 1.1} rx={halfW * 0.5}
            transform={`rotate(${angle}, ${cx}, ${cy})`}
            fill="rgba(255,255,255,0.48)" />
        );
      }
      case 'wafer-stick': {
        // Grid crosshatch — horizontal + vertical lines
        const step = 11;
        const hCount = Math.floor(len / step);
        const items = [];
        // Perpendicular rules (across the bar)
        for (let i = 1; i < hCount; i++) {
          const t = i / hCount;
          const sx = pA.x + ux * t * len;
          const sy = pA.y + uy * t * len;
          items.push(
            <line key={`v${i}`}
              x1={sx + px * halfW * 0.85} y1={sy + py * halfW * 0.85}
              x2={sx - px * halfW * 0.85} y2={sy - py * halfW * 0.85}
              stroke="rgba(140,90,30,0.4)" strokeWidth={1} />
          );
        }
        // Centre-line along the member
        items.push(
          <line key="cl"
            x1={pA.x} y1={pA.y} x2={pB.x} y2={pB.y}
            stroke="rgba(140,90,30,0.3)" strokeWidth={1} />
        );
        return items;
      }
      case 'licorice': {
        // Rope-twist: two parallel grooves along the bar
        return (
          <>
            <line
              x1={pA.x + px * halfW * 0.42} y1={pA.y + py * halfW * 0.42}
              x2={pB.x + px * halfW * 0.42} y2={pB.y + py * halfW * 0.42}
              stroke="rgba(70,40,110,0.65)" strokeWidth={halfW * 0.55}
              strokeLinecap="round" />
            <line
              x1={pA.x - px * halfW * 0.42} y1={pA.y - py * halfW * 0.42}
              x2={pB.x - px * halfW * 0.42} y2={pB.y - py * halfW * 0.42}
              stroke="rgba(10,0,20,0.45)" strokeWidth={halfW * 0.38}
              strokeLinecap="round" />
          </>
        );
      }
      case 'gummy-bear': {
        // Translucent inner highlight stripe
        return (
          <line
            x1={pA.x + px * halfW * 0.3} y1={pA.y + py * halfW * 0.3}
            x2={pB.x + px * halfW * 0.3} y2={pB.y + py * halfW * 0.3}
            stroke="rgba(255,255,255,0.5)" strokeWidth={halfW * 0.52}
            strokeLinecap="round" />
        );
      }
      default:
        return null;
    }
  }

  /**
   * Renders a candy-shaped member as a rotated pill (rounded rect) with
   * material-specific decoration.  `opacity` controls ghosting.
   */
  function renderCandyBody(
    pA: { x: number; y: number }, pB: { x: number; y: number },
    matId: string, halfW: number, opacity = 1,
  ) {
    const dx = pB.x - pA.x;
    const dy = pB.y - pA.y;
    const len = Math.sqrt(dx * dx + dy * dy);
    if (len < 2) return null;
    const ux = dx / len; const uy = dy / len;
    const perX = -uy; const perY = ux;          // perpendicular unit vector
    const angle = Math.atan2(dy, dx) * 180 / Math.PI;
    const cx = (pA.x + pB.x) / 2;
    const cy = (pA.y + pB.y) / 2;
    const baseColor = MAT_COLORS[matId] ?? '#888';

    return (
      <g opacity={opacity}>
        {/* Drop shadow */}
        <rect x={cx - len / 2 + 1} y={cy - halfW + 3}
          width={len - 2} height={halfW * 2 - 2} rx={halfW}
          transform={`rotate(${angle}, ${cx + 1}, ${cy + 3})`}
          fill="rgba(0,0,0,0.18)" />
        {/* Main candy body */}
        <rect x={cx - len / 2} y={cy - halfW}
          width={len} height={halfW * 2} rx={halfW}
          transform={`rotate(${angle}, ${cx}, ${cy})`}
          fill={baseColor} />
        {/* Material-specific decoration */}
        {renderCandyDecor(pA, pB, matId, halfW, len, ux, uy, perX, perY, angle, cx, cy)}
        {/* Universal top-shine highlight */}
        <rect x={cx - len / 2 + halfW * 0.8} y={cy - halfW + 2}
          width={Math.max(0, len - halfW * 1.6)} height={halfW * 0.5}
          rx={halfW * 0.25}
          transform={`rotate(${angle}, ${cx}, ${cy})`}
          fill="rgba(255,255,255,0.26)" />
      </g>
    );
  }

  function renderGrid() {
    const dots = [];
    for (let gx = GRID_X_MIN; gx <= GRID_X_MAX; gx++) {
      for (let gy = GRID_Y_MIN; gy <= GRID_Y_MAX; gy++) {
        const { x, y } = modelToSVG({ x: gx, y: gy });
        dots.push(
          <circle key={`${gx},${gy}`} cx={x} cy={y} r={3}
            fill={gy === 0 ? '#8B6914' : '#C9B89A'} opacity={0.6} />
        );
      }
    }
    return dots;
  }

  /**
   * Returns the SVG position of a node, optionally offset by the solver's nodal
   * displacement scaled by the current visual amplification factor.
   * Ghost/preview nodes always return the undeformed grid position.
   * Physics values are NEVER mutated — amplification is display-only.
   */
  function getNodeSVGPos(node: TowerNode, ghost = false): { x: number; y: number } {
    if (ghost || !solverResult || solverResult.isMechanism || deformAmp <= 0) {
      return modelToSVG(node.pos);
    }
    const disp = solverResult.displacements[node.id];
    const displaced = amplifiedModelPos(node.pos, disp, deformAmp);
    return modelToSVG(displaced);
  }

  function renderMember(m: TowerMember, isSelected: boolean, isGhostPreview = false) {
    const nA = state.nodes.find(n => n.id === m.nodeAId);
    const nB = state.nodes.find(n => n.id === m.nodeBId);
    if (!nA || !nB) return null;
    // Ghost/preview members use undeformed coordinates so drag UX is unaffected
    const isGhost = m.isGhost || isGhostPreview;
    const pA = getNodeSVGPos(nA, isGhost);
    const pB = getNodeSVGPos(nB, isGhost);
    const isMathHighlighted = !isGhost && highlightedMathId === m.id;
    const isJustPlaced = !isGhost && m.id === justPlacedId;

    // ── Stress system ────────────────────────────────────────────────────
    const memberResult = !isGhost ? solverResult?.members?.[m.id] : undefined;
    const util = memberResult?.utilization ?? 0;
    const stressOverlayColor =
      util >= 1.0 ? '#E63946' :
      util >= 0.8 ? '#FF6B35' :
      util >= 0.5 ? '#FFBE0B' : null;
    const stressOverlayOpacity =
      util >= 1.0 ? 0.48 :
      util >= 0.8 ? 0.32 :
      util >= 0.5 ? 0.16 : 0;
    const stressAnimClass =
      util >= 1.0 ? 'member-crack-shake' :
      util >= 0.8 ? 'stress-pulse' :
      util >= 0.5 ? 'member-sway' : undefined;

    // Candy-bar half-width: base per kind, scaled by layers
    const BASE_HALF_W: Record<MemberKind, number> = {
      column: 7, beam: 7, 'diagonal-left': 6, 'diagonal-right': 6,
      floor: 8, foundation: 10,
    };
    const halfW = (BASE_HALF_W[m.kind] ?? 7) + (m.layers - 1) * 2;

    // Compute the rotated-rect geometry for halos (matching candy body)
    const dx = pB.x - pA.x; const dy = pB.y - pA.y;
    const len = Math.sqrt(dx * dx + dy * dy);
    const angle = len > 0 ? Math.atan2(dy, dx) * 180 / Math.PI : 0;
    const cx = (pA.x + pB.x) / 2; const cy = (pA.y + pB.y) / 2;

    const isHovered = !isGhost && hoveredMemberId === m.id;

    // Build-tab failure warning: use a non-terminal looping pulse so the member
    // stays visible and clickable. The terminal animations (licorice-stretch, etc.)
    // belong only to TestTab's cascade/removal lifecycle.
    const matFailureClass = !isGhost && util >= 1.0 ? 'candy-fail-warn' : undefined;
    const gClassName = [isJustPlaced ? 'candy-member-pop' : undefined, matFailureClass]
      .filter(Boolean).join(' ') || undefined;

    return (
      <g key={m.id}
        onClick={() => !isGhost && selectMember(m.id)}
        onPointerEnter={() => !isGhost && setHoveredMemberId(m.id)}
        onPointerLeave={() => setHoveredMemberId(id => id === m.id ? null : id)}
        style={{ cursor: 'pointer' }}
        className={gClassName}>
        {/* Hover halo — white brightness ring, distinct from yellow selection halo */}
        {isHovered && !isSelected && (
          <rect x={cx - len / 2 - 4} y={cy - halfW - 4}
            width={len + 8} height={halfW * 2 + 8} rx={halfW + 4}
            transform={`rotate(${angle}, ${cx}, ${cy})`}
            fill="rgba(255,255,255,0.55)" />
        )}
        {/* Math-highlight glow ring (teal, from MathTab formula click) */}
        {isMathHighlighted && (
          <rect x={cx - len / 2 - 8} y={cy - halfW - 8}
            width={len + 16} height={halfW * 2 + 16} rx={halfW + 8}
            transform={`rotate(${angle}, ${cx}, ${cy})`}
            fill="#06b6d4" opacity={0.38} />
        )}
        {/* Selection halo */}
        {isSelected && (
          <rect x={cx - len / 2 - 5} y={cy - halfW - 5}
            width={len + 10} height={halfW * 2 + 10} rx={halfW + 5}
            transform={`rotate(${angle}, ${cx}, ${cy})`}
            fill="#FFBE0B" opacity={0.55} />
        )}
        {/* Ghost members: dashed line, no candy texture */}
        {isGhost ? (
          <line x1={pA.x} y1={pA.y} x2={pB.x} y2={pB.y}
            stroke="#aaa" strokeWidth={3}
            strokeDasharray="6 4" strokeLinecap="round" opacity={0.5}
            data-type="member" data-id={m.id} />
        ) : (
          /* Candy-shaped body + stress overlays */
          <g data-type="member" data-id={m.id} className={stressAnimClass}>
            {renderCandyBody(pA, pB, m.materialId, halfW)}

            {/* X-Ray mode: strong utilization-color overlay — members read green→yellow→orange→red.
                Zero-force members show green (safe) rather than the material colour fallback,
                because in X-Ray mode the solver has run and any member with util=0 is genuinely safe. */}
            {xRayMode && memberResult && (
              <rect
                x={cx - len / 2} y={cy - halfW}
                width={len} height={halfW * 2} rx={halfW}
                transform={`rotate(${angle}, ${cx}, ${cy})`}
                fill={util <= 0 ? '#06A77D' : utilizationColor(util, MAT_COLORS[m.materialId] ?? '#888')}
                opacity={0.82}
                style={{ transition: 'fill 0.5s ease' }}
                pointerEvents="none"
              />
            )}

            {/* Stress colour overlay — transitions smoothly as utilization rises (Normal mode) */}
            {!xRayMode && stressOverlayColor && (
              <rect
                x={cx - len / 2} y={cy - halfW}
                width={len} height={halfW * 2} rx={halfW}
                transform={`rotate(${angle}, ${cx}, ${cy})`}
                fill={stressOverlayColor} opacity={stressOverlayOpacity}
                style={{ transition: 'fill 0.5s ease, opacity 0.5s ease' }}
                pointerEvents="none"
              />
            )}

            {/* Crack / hairline fracture for near-failure members */}
            {util >= 0.9 && (() => {
              const perpX = len > 0 ? -(pB.y - pA.y) / len : 0;
              const perpY = len > 0 ?  (pB.x - pA.x) / len : 1;
              const axX   = len > 0 ?  (pB.x - pA.x) / len : 0;
              const axY   = len > 0 ?  (pB.y - pA.y) / len : 0;
              const spread = halfW * 1.35;
              const zag    = 5; // px zigzag offset along member axis
              return (
                <polyline
                  points={[
                    `${cx - perpX * spread - axX * zag},${cy - perpY * spread - axY * zag}`,
                    `${cx + axX * zag * 0.4},${cy + axY * zag * 0.4}`,
                    `${cx + perpX * spread + axX * zag},${cy + perpY * spread + axY * zag}`,
                  ].join(' ')}
                  fill="none"
                  stroke="rgba(255,255,255,0.92)"
                  strokeWidth={util >= 1.0 ? 2.5 : 1.5}
                  strokeLinecap="round"
                  pointerEvents="none"
                />
              );
            })()}
          </g>
        )}
        {/* Endpoint drag handles (only when selected and not ghost) */}
        {isSelected && !isGhost && (
          <>
            <circle cx={pA.x} cy={pA.y} r={8} fill="#FFBE0B" stroke="#333" strokeWidth={1.5}
              style={{ cursor: 'grab' }}
              onPointerDown={e => { e.stopPropagation(); setMode({ kind: 'endpoint-drag', memberId: m.id, which: 'A', snapNew: nA.pos, valid: true, err: '' }); }}
            />
            <circle cx={pB.x} cy={pB.y} r={8} fill="#FFBE0B" stroke="#333" strokeWidth={1.5}
              style={{ cursor: 'grab' }}
              onPointerDown={e => { e.stopPropagation(); setMode({ kind: 'endpoint-drag', memberId: m.id, which: 'B', snapNew: nB.pos, valid: true, err: '' }); }}
            />
          </>
        )}
      </g>
    );
  }

  function renderGhostPreview() {
    if (mode.kind !== 'yard-drag') return null;
    const pA = modelToSVG(mode.snapA);

    // Support parts: show a support symbol preview
    if (mode.part.supportOnly) {
      const isPin = mode.part.supportOnly === 'pin';
      return (
        <g style={{ pointerEvents: 'none' }} opacity={0.8}>
          {isPin
            ? <polygon points={`${pA.x},${pA.y} ${pA.x - 10},${pA.y + 16} ${pA.x + 10},${pA.y + 16}`}
                fill="#8B6914" stroke="#333" strokeWidth={1} />
            : <circle cx={pA.x} cy={pA.y + 12} r={7} fill="#8B6914" stroke="#333" strokeWidth={1} />
          }
          <text x={pA.x} y={pA.y - 12} textAnchor="middle" fontSize={11} fill="#8B6914" fontWeight="bold">
            {mode.part.label}
          </text>
        </g>
      );
    }
    // Marshmallow joint: just a node-marker circle preview
    if (mode.part.nodeOnly) {
      return (
        <g style={{ pointerEvents: 'none' }}>
          <circle cx={pA.x} cy={pA.y} r={11} fill="#FFF5E4" stroke="#FF9F1C" strokeWidth={2.5} opacity={0.85} />
          <text x={pA.x} y={pA.y - 17} textAnchor="middle" fontSize={11} fill="#FF9F1C" fontWeight="bold">Joint</text>
        </g>
      );
    }

    const pB = modelToSVG(mode.snapB);
    const col = mode.valid ? (MAT_COLORS[mode.part.defaultMaterialId] ?? '#888') : '#E63946';
    const sw = KIND_STROKE[mode.part.kind];
    // Compute live geometry labels
    const fA: TowerNode = { id: '', pos: mode.snapA, fx: 0, fy: 0 };
    const fB: TowerNode = { id: '', pos: mode.snapB, fx: 0, fy: 0 };
    const len = memberLengthM(fA, fB);
    const dx = mode.snapB.x - mode.snapA.x;
    const dy = mode.snapB.y - mode.snapA.y;
    const isDiag = mode.part.kind === 'diagonal-left' || mode.part.kind === 'diagonal-right';
    const angle = isDiag ? braceAngleDeg(fA, fB) : null;
    const mat = state.materials.find(m => m.id === mode.part.defaultMaterialId) ?? state.materials[0];
    const costEst = len * mat.costPerMetrePerLayer;
    const midX = (pA.x + pB.x) / 2;
    const midY = (pA.y + pB.y) / 2;
    const labelH = isDiag ? 58 : 42;

    const BASE_HALF_W: Record<MemberKind, number> = {
      column: 7, beam: 7, 'diagonal-left': 6, 'diagonal-right': 6,
      floor: 8, foundation: 10,
    };
    const previewHalfW = BASE_HALF_W[mode.part.kind] ?? 7;

    return (
      <g opacity={0.85} style={{ pointerEvents: 'none' }}>
        {/* Candy-shaped ghost preview at 55% opacity */}
        {mode.valid
          ? renderCandyBody(pA, pB, mode.part.defaultMaterialId, previewHalfW, 0.55)
          : <line x1={pA.x} y1={pA.y} x2={pB.x} y2={pB.y}
              stroke="#E63946" strokeWidth={previewHalfW * 2}
              strokeDasharray="8 4" strokeLinecap="round" opacity={0.5} />
        }
        <circle cx={pA.x} cy={pA.y} r={6} fill={col} />
        <circle cx={pB.x} cy={pB.y} r={6} fill={col} />
        {/* Live geometry info box */}
        <rect x={midX - 65} y={midY - labelH} width={130} height={labelH}
          fill="white" opacity={0.9} rx={5} stroke="#ddd" strokeWidth={1} />
        <text x={midX} y={midY - labelH + 14} textAnchor="middle" fontSize={10} fill="#555" fontWeight="bold">
          {`dx=${dx.toFixed(1)}m  dy=${dy.toFixed(1)}m`}
        </text>
        <text x={midX} y={midY - labelH + 27} textAnchor="middle" fontSize={10} fill="#7B2FBE" fontWeight="bold">
          {`L=${len.toFixed(2)}m   $${costEst.toFixed(0)}`}
        </text>
        {isDiag && (
          <text x={midX} y={midY - labelH + 42} textAnchor="middle" fontSize={11}
            fill={mode.valid ? '#06A77D' : '#E63946'} fontWeight="bold">
            {mode.valid ? `✓ θ=${angle!.toFixed(1)}°` : `⚠ ${mode.err}`}
          </text>
        )}
      </g>
    );
  }

  function renderEndpointDragPreview() {
    if (mode.kind !== 'endpoint-drag') return null;
    const member = state.members.find(m => m.id === mode.memberId);
    if (!member) return null;
    const otherNodeId = mode.which === 'A' ? member.nodeBId : member.nodeAId;
    const otherNode = state.nodes.find(n => n.id === otherNodeId)!;
    if (!otherNode) return null;
    const posA = mode.which === 'A' ? mode.snapNew : otherNode.pos;
    const posB = mode.which === 'B' ? mode.snapNew : otherNode.pos;
    const pA = modelToSVG(posA); const pB = modelToSVG(posB);
    const col = mode.valid ? memberColor(member) : '#E63946';
    return (
      <g opacity={0.7} style={{ pointerEvents: 'none' }}>
        <line x1={pA.x} y1={pA.y} x2={pB.x} y2={pB.y}
          stroke={col} strokeWidth={KIND_STROKE[member.kind]} strokeDasharray="6 3" strokeLinecap="round" />
        <circle cx={modelToSVG(mode.snapNew).x} cy={modelToSVG(mode.snapNew).y}
          r={8} fill={col} opacity={0.8} />
      </g>
    );
  }

  function renderJointNodes() {
    return state.nodes
      .filter(n => n.isJoint)
      .map(n => {
        // Use displaced position so joints follow their deformed location
        const { x, y } = getNodeSVGPos(n);
        // Squish joints when the solver has active loads (visible feedback that they're working)
        const isLoaded = solverResult !== null && !solverResult.isMechanism;
        return (
          <g key={`joint-${n.id}`} style={{ pointerEvents: 'none' }}>
            <circle cx={x} cy={y} r={9} fill="#FFF5E4" stroke="#FF9F1C" strokeWidth={2.5}
              className={isLoaded ? 'marshmallow-squish' : undefined} />
            <text x={x} y={y + 1} textAnchor="middle" fontSize={8} fill="#FF9F1C" dy="0.35em">🍡</text>
          </g>
        );
      });
  }

  function renderInstabilityWarnings() {
    return Array.from(unstable).map(y => {
      const { x: x1, y: y1 } = modelToSVG({ x: GRID_X_MIN, y });
      const { y: y2 } = modelToSVG({ x: GRID_X_MIN, y: y + 1 });
      const cx = ORIGIN_SVG_X;
      const cy = (y1 + y2) / 2;
      return (
        <g key={`unstable-${y}`} style={{ pointerEvents: 'none' }}>
          <rect x={ORIGIN_SVG_X - 120} y={y2} width={240} height={y1 - y2}
            fill="#FF6B35" opacity={0.07} rx={4} />
          <text x={cx} y={cy} textAnchor="middle" fontSize={13}
            fill="#E63946" fontWeight="bold" dy="0.35em">
            ⚠ Story {y + 1} unstable — add a brace!
          </text>
        </g>
      );
    });
  }

  function renderKbCursor() {
    if (!kbCursor) return null;
    const { x, y } = modelToSVG(kbCursor);
    return <circle cx={x} cy={y} r={14} fill="none" stroke="#06A77D" strokeWidth={3} strokeDasharray="4 2" />;
  }

  /** Pulsing glow ring shown at the current snap-target node during drag. */
  function renderSnapGlow() {
    let snapPos: Vec2 | null = null;
    if (mode.kind === 'yard-drag') snapPos = mode.snapA;
    else if (mode.kind === 'endpoint-drag') snapPos = mode.snapNew;
    if (!snapPos) return null;
    const { x, y } = modelToSVG(snapPos);
    return (
      <g style={{ pointerEvents: 'none' }}>
        {/* Outer pulse ring */}
        <circle cx={x} cy={y} r={16}
          fill="none" stroke="#FFBE0B" strokeWidth={3}
          className="candy-snap-glow" opacity={0.9} />
        {/* Inner fill dot */}
        <circle cx={x} cy={y} r={5}
          fill="#FFBE0B" opacity={0.7} />
      </g>
    );
  }

  function renderSupports() {
    return state.supports.map(sp => {
      const node = state.nodes.find(n => n.id === sp.nodeId);
      if (!node) return null;
      const { x, y } = modelToSVG(node.pos);
      return (
        <g key={sp.id} style={{ pointerEvents: 'none' }}>
          {sp.type === 'pin' && (
            <polygon points={`${x},${y} ${x - 8},${y + 14} ${x + 8},${y + 14}`}
              fill="#8B6914" stroke="#333" strokeWidth={1} />
          )}
          {sp.type === 'roller-y' && (
            <circle cx={x} cy={y + 10} r={5} fill="#8B6914" />
          )}
        </g>
      );
    });
  }

  // ── Inspector data ──────────────────────────────────────────────────────

  const inspectorData = useMemo(() => {
    if (!selectedMember) return null;
    const m = selectedMember;
    const nA = state.nodes.find(n => n.id === m.nodeAId);
    const nB = state.nodes.find(n => n.id === m.nodeBId);
    if (!nA || !nB) return null;
    const len = memberLengthM(nA, nB);
    const ang = (m.kind === 'diagonal-left' || m.kind === 'diagonal-right')
      ? braceAngleDeg(nA, nB) : null;
    const mCost = memberCostCalc(m, nA, nB);
    const mat = getMat(m.materialId);
    return { m, nA, nB, len, ang, mCost, mat };
  }, [selectedMember, state]);

  // ── Geometry equation panel ─────────────────────────────────────────────

  const geoPanel = useMemo(() => {
    if (!inspectorData) return null;
    const { m, nA, nB, len, ang } = inspectorData;
    if (m.kind !== 'diagonal-left' && m.kind !== 'diagonal-right') return null;
    const dx = nB.pos.x - nA.pos.x;
    const dy = nB.pos.y - nA.pos.y;
    const Fd = 1000; // example unit force
    const Fx = Fd * dx / len;
    const Fy = Fd * dy / len;
    return { dx, dy, len, ang: ang!, Fx, Fy, Fd };
  }, [inspectorData]);

  // ── Engineering X-Ray overlays (T/C labels, reaction arrows, wind vectors) ──

  function renderXRayOverlays() {
    if (!solverResult || solverResult.isMechanism) return null;

    return (
      <>
        <defs>
          <marker id="xray-arrow-h" markerWidth="6" markerHeight="5" refX="5" refY="2.5" orient="auto">
            <polygon points="0 0, 6 2.5, 0 5" fill="#0891b2" />
          </marker>
          <marker id="xray-arrow-v" markerWidth="6" markerHeight="5" refX="5" refY="2.5" orient="auto">
            <polygon points="0 0, 6 2.5, 0 5" fill="#7c3aed" />
          </marker>
          <marker id="xray-arrow-wind" markerWidth="6" markerHeight="5" refX="5" refY="2.5" orient="auto">
            <polygon points="0 0, 6 2.5, 0 5" fill="#2563eb" />
          </marker>
        </defs>

        {/* T/C axial force labels on every active member */}
        {state.members.filter(m => m.active && !m.isGhost).map(m => {
          const nA = state.nodes.find(n => n.id === m.nodeAId);
          const nB = state.nodes.find(n => n.id === m.nodeBId);
          if (!nA || !nB) return null;
          const pA = getNodeSVGPos(nA);
          const pB = getNodeSVGPos(nB);
          const mr = solverResult!.members[m.id];
          if (!mr) return null;
          const cx = (pA.x + pB.x) / 2;
          const cy = (pA.y + pB.y) / 2;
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

        {/* Support reaction arrows */}
        {state.supports.flatMap(sp => {
          const node = state.nodes.find(n => n.id === sp.nodeId);
          if (!node) return [];
          const r = solverResult!.reactions[sp.id];
          if (!r) return [];
          const pos = modelToSVG(node.pos);
          const out: ReactElement[] = [];
          if (Math.abs(r.x) > 50) {
            const dir = r.x > 0 ? 1 : -1;
            const len = Math.min(38, 10 + Math.abs(r.x) / 800);
            out.push(
              <g key={`xray-rx-${sp.id}`} style={{ pointerEvents: 'none' }}>
                <line x1={pos.x} y1={pos.y} x2={pos.x + dir * len} y2={pos.y}
                  stroke="#0891b2" strokeWidth={2.5} markerEnd="url(#xray-arrow-h)" />
                <text x={pos.x + dir * (len / 2)} y={pos.y - 7}
                  fontSize={8} fill="#0891b2" textAnchor="middle" fontWeight="700">
                  {(Math.abs(r.x) / 1000).toFixed(1)}kN
                </text>
              </g>,
            );
          }
          if (Math.abs(r.y) > 50) {
            const dir = r.y > 0 ? -1 : 1; // SVG y is flipped
            const len = Math.min(38, 10 + Math.abs(r.y) / 800);
            out.push(
              <g key={`xray-ry-${sp.id}`} style={{ pointerEvents: 'none' }}>
                <line x1={pos.x} y1={pos.y} x2={pos.x} y2={pos.y + dir * len}
                  stroke="#7c3aed" strokeWidth={2.5} markerEnd="url(#xray-arrow-v)" />
                <text x={pos.x + 7} y={pos.y + dir * (len / 2 + 4)}
                  fontSize={8} fill="#7c3aed" textAnchor="start" fontWeight="700">
                  {(Math.abs(r.y) / 1000).toFixed(1)}kN
                </text>
              </g>,
            );
          }
          return out;
        })}

        {/* Wind force vectors at free nodes (proportional to height) */}
        {windForce > 0 && (() => {
          const supportedIds = new Set(state.supports.map(s => s.nodeId));
          const freeNodes = state.nodes.filter(n => !supportedIds.has(n.id) && n.pos.y > 0);
          const totalH = freeNodes.reduce((s, n) => s + Math.max(0, n.pos.y), 0);
          if (totalH === 0) return null;
          return freeNodes.map(node => {
            const frac = Math.max(0, node.pos.y) / totalH;
            const fx = windForce * frac;
            if (fx < 80) return null;
            const pos = modelToSVG(node.pos);
            const len = Math.min(28, 8 + fx / 400);
            return (
              <g key={`xray-wind-${node.id}`} style={{ pointerEvents: 'none' }}>
                <line x1={pos.x - len} y1={pos.y} x2={pos.x - 3} y2={pos.y}
                  stroke="#2563eb" strokeWidth={2} markerEnd="url(#xray-arrow-wind)" opacity={0.75} />
              </g>
            );
          });
        })()}
      </>
    );
  }

  // ── Math-highlight overlay — node markers, dimension box, force arrows ──────

  function renderMathHighlightOverlay() {
    if (!highlightedMathId) return null;
    const member = state.members.find(m => m.id === highlightedMathId && m.active && !m.isGhost);
    if (!member) return null;
    const nA = state.nodes.find(n => n.id === member.nodeAId);
    const nB = state.nodes.find(n => n.id === member.nodeBId);
    if (!nA || !nB) return null;

    const pA = getNodeSVGPos(nA);
    const pB = getNodeSVGPos(nB);
    const svgLen = Math.hypot(pB.x - pA.x, pB.y - pA.y);
    if (svgLen < 2) return null;

    // Physical geometry (model space)
    const mdx = Math.abs(nB.pos.x - nA.pos.x);
    const mdy = Math.abs(nB.pos.y - nA.pos.y);
    const L = memberLengthM(nA, nB);
    const angleDeg = Math.abs(Math.atan2(nB.pos.y - nA.pos.y, nB.pos.x - nA.pos.x) * 180 / Math.PI);

    // SVG unit vector along member
    const unitX = (pB.x - pA.x) / svgLen;
    const unitY = (pB.y - pA.y) / svgLen;

    // Solver result
    const mr = solverResult?.members?.[member.id];
    const axialForce = mr?.axialForce ?? 0;
    const isTension = mr?.isTension ?? true;
    const hasForce = mr != null && Math.abs(axialForce) > 1;
    const forceColor = isTension ? '#16a34a' : '#dc2626';

    // Perpendicular direction — prefer pointing screen-upward (negative SVG y)
    const perpX = -unitY;
    const perpY =  unitX;
    const perpSign = perpY <= 0 ? 1 : -1;
    const boxW = 106; const boxH = hasForce ? 74 : 58;
    const midX = (pA.x + pB.x) / 2;
    const midY = (pA.y + pB.y) / 2;
    let bx = midX + perpSign * perpX * 62;
    let by = midY + perpSign * perpY * 62;
    // Clamp annotation box to canvas bounds
    bx = Math.max(boxW / 2 + 6, Math.min(CANVAS_W - boxW / 2 - 6, bx));
    by = Math.max(boxH / 2 + 6, Math.min(CANVAS_H - boxH / 2 - 6, by));

    const LH = 13; // line height inside box
    const connEndY = by + (by < midY ? boxH / 2 : -boxH / 2);

    // Force arrow geometry
    const arrowLen = 32;
    const nodeGap = 14;
    // Tension: arrows point outward from each endpoint
    // Compression: arrows point inward toward each endpoint
    const aArrowSx = pA.x + (isTension ? -unitX * nodeGap : -unitX * (nodeGap + arrowLen));
    const aArrowSy = pA.y + (isTension ? -unitY * nodeGap : -unitY * (nodeGap + arrowLen));
    const aArrowEx = pA.x + (isTension ? -unitX * (nodeGap + arrowLen) : -unitX * nodeGap);
    const aArrowEy = pA.y + (isTension ? -unitY * (nodeGap + arrowLen) : -unitY * nodeGap);
    const bArrowSx = pB.x + (isTension ?  unitX * nodeGap : unitX * (nodeGap + arrowLen));
    const bArrowSy = pB.y + (isTension ?  unitY * nodeGap : unitY * (nodeGap + arrowLen));
    const bArrowEx = pB.x + (isTension ?  unitX * (nodeGap + arrowLen) : unitX * nodeGap);
    const bArrowEy = pB.y + (isTension ?  unitY * (nodeGap + arrowLen) : unitY * nodeGap);

    return (
      <g style={{ pointerEvents: 'none' }}>
        {/* Arrow markers for force arrows */}
        <defs>
          <marker id="math-arr-t" markerWidth="7" markerHeight="6" refX="6" refY="3" orient="auto">
            <polygon points="0 0, 7 3, 0 6" fill="#16a34a" />
          </marker>
          <marker id="math-arr-c" markerWidth="7" markerHeight="6" refX="6" refY="3" orient="auto">
            <polygon points="0 0, 7 3, 0 6" fill="#dc2626" />
          </marker>
        </defs>

        {/* Node A — pulsing ring + filled dot */}
        <circle cx={pA.x} cy={pA.y} r={12} fill="none"
          stroke="#06b6d4" strokeWidth={3} className="math-node-pulse" />
        <circle cx={pA.x} cy={pA.y} r={5} fill="#06b6d4" opacity={0.85} />

        {/* Node B — pulsing ring + filled dot (delayed) */}
        <circle cx={pB.x} cy={pB.y} r={12} fill="none"
          stroke="#06b6d4" strokeWidth={3} className="math-node-pulse"
          style={{ animationDelay: '0.18s' }} />
        <circle cx={pB.x} cy={pB.y} r={5} fill="#06b6d4" opacity={0.85} />

        {/* Connector line from member midpoint to annotation box */}
        <line x1={midX} y1={midY} x2={bx} y2={connEndY}
          stroke="#06b6d4" strokeWidth={1} strokeDasharray="3 2" opacity={0.45} />

        {/* Annotation box */}
        <rect x={bx - boxW / 2} y={by - boxH / 2} width={boxW} height={boxH}
          fill="white" opacity={0.94} rx={6}
          stroke="#06b6d4" strokeWidth={1.5}
          className="math-dim-appear" />
        <text x={bx} y={by - boxH / 2 + LH}
          textAnchor="middle" fontSize={9} fill="#0891b2"
          fontFamily="monospace" fontWeight="bold">
          dx = {mdx.toFixed(2)} m
        </text>
        <text x={bx} y={by - boxH / 2 + LH * 2}
          textAnchor="middle" fontSize={9} fill="#0891b2" fontFamily="monospace">
          dy = {mdy.toFixed(2)} m
        </text>
        <text x={bx} y={by - boxH / 2 + LH * 3}
          textAnchor="middle" fontSize={10} fill="#0e7490"
          fontFamily="monospace" fontWeight="bold">
          L = {L.toFixed(2)} m
        </text>
        <text x={bx} y={by - boxH / 2 + LH * 4}
          textAnchor="middle" fontSize={9} fill="#374151" fontFamily="monospace">
          θ = {angleDeg.toFixed(1)}°
        </text>
        {hasForce && (
          <text x={bx} y={by - boxH / 2 + LH * 5}
            textAnchor="middle" fontSize={9}
            fill={forceColor} fontFamily="monospace" fontWeight="bold">
            {isTension ? 'T' : 'C'} {(Math.abs(axialForce) / 1000).toFixed(1)} kN
          </text>
        )}

        {/* Force arrows (one at each endpoint) */}
        {hasForce && (
          <>
            <line x1={aArrowSx} y1={aArrowSy} x2={aArrowEx} y2={aArrowEy}
              stroke={forceColor} strokeWidth={2.5}
              markerEnd={isTension ? 'url(#math-arr-t)' : 'url(#math-arr-c)'} />
            <line x1={bArrowSx} y1={bArrowSy} x2={bArrowEx} y2={bArrowEy}
              stroke={forceColor} strokeWidth={2.5}
              markerEnd={isTension ? 'url(#math-arr-t)' : 'url(#math-arr-c)'} />
          </>
        )}
      </g>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {/* Toolbar */}
      <div className="flex items-center gap-2 flex-wrap">
        <Button size="sm" variant="outline" onClick={undo} disabled={!canUndo} title="Undo (Ctrl+Z)">↩ Undo</Button>
        <Button size="sm" variant="outline" onClick={redo} disabled={!canRedo} title="Redo (Ctrl+Y)">↪ Redo</Button>
        <Button size="sm" variant="outline" onClick={towerHook.reset}>🗑 Clear All</Button>
        <Button size="sm" variant="outline" onClick={() => setView({ panX: 0, panY: 0, scale: 1 })} title="Reset zoom and pan">⌂ View</Button>
        {/* Deformation amplification selector */}
        <div className="flex items-center gap-1" title="Visual amplification of true nodal displacements (physics unchanged)">
          <span className="text-xs text-muted-foreground">🔬</span>
          <select
            value={deformAmp}
            onChange={e => setDeformAmp(Number(e.target.value))}
            className="text-xs border rounded px-1 py-0.5 bg-background font-mono h-7 cursor-pointer"
            title="Deformation display amplification (visual only — does not change physics)"
            aria-label="Deformation amplification"
          >
            {DEFORM_AMP_OPTIONS.map(v => (
              <option key={v} value={v}>{v === 0 ? 'Deform off' : `${v}× amp`}</option>
            ))}
          </select>
        </div>
        {/* Engineering X-Ray toggle */}
        <button
          onClick={() => setXRayMode(v => !v)}
          className={`px-2 py-1 rounded text-xs font-bold border transition ${
            xRayMode
              ? 'bg-cyan-600 text-white border-cyan-700'
              : 'bg-gray-50 text-gray-600 border-gray-200 hover:bg-cyan-50 hover:border-cyan-300'}`}
          title="Toggle Engineering X-Ray: utilization colors, T/C labels, reaction arrows, stress equations"
          aria-label={xRayMode ? 'Switch to Normal view' : 'Switch to X-Ray view'}
        >
          {xRayMode ? '🔬 X-Ray' : '👁 Normal'}
        </button>

        {/* Wind load slider */}
        <div className="flex items-center gap-2 ml-auto">
          <span className="text-xs text-muted-foreground">🌬 Wind:</span>
          <input
            data-testid="wind-slider"
            type="range" min={0} max={5000} step={100}
            value={windForce}
            onChange={e => setWindForce(Number(e.target.value))}
            className="w-24 accent-blue-500"
            title="Applied horizontal wind force (N)"
          />
          <span className="text-xs font-mono w-14">{(windForce / 1000).toFixed(1)} kN</span>
        </div>
        {/* Solver SF badge */}
        {solverResult && (
          <Badge
            variant="secondary"
            className="font-mono font-bold text-base"
            style={{ backgroundColor: solverResult.isMechanism ? '#FEE2E2' : solverResult.safetyFactor < 1 ? '#FFEDD5' : solverResult.safetyFactor < 1.5 ? '#FEF9C3' : '#DCFCE7' }}
            data-testid="canvas-sf"
          >
            SF {solverResult.isMechanism ? '💀 MECH' : solverResult.safetyFactor.toFixed(2)}
          </Badge>
        )}
        {/* Deformation HUD — shows true max displacement and the visual amplification in use */}
        {solverResult && !solverResult.isMechanism && deformAmp > 0 && solverResult.maxDisplacement > 1e-12 && (
          <Badge
            variant="secondary"
            className="font-mono text-xs bg-blue-50 text-blue-700 border border-blue-200"
            title={`True max nodal displacement: ${(solverResult.maxDisplacement * 1000).toFixed(4)} mm — displayed at ${deformAmp}× amplification`}
            data-testid="canvas-deform-hud"
          >
            {(() => {
              const d = solverResult.maxDisplacement;
              const label = d < 0.0001
                ? `${(d * 1e6).toFixed(1)} μm`
                : `${(d * 1000).toFixed(2)} mm`;
              return `⬡ Δ ${label} · ${deformAmp}×`;
            })()}
          </Badge>
        )}
        <div className="flex items-center gap-2">
          <span className="text-xs text-muted-foreground">Cost:</span>
          <Badge variant="secondary" className="font-mono font-bold text-base" data-testid="canvas-cost">
            ${cost.toFixed(0)}
          </Badge>
        </div>
      </div>

      {/* Mission banner — dismissible; updates to echo the doll's reactions */}
      {!missionDismissed && (
        <div
          className="flex items-start gap-3 rounded-xl border-2 border-orange-300 bg-gradient-to-r from-orange-50 to-yellow-50 p-3"
          data-testid="mission-banner"
        >
          <span className="text-2xl leading-none shrink-0">
            {dollNarrative ? '💬' : '👑'}
          </span>
          <p className="flex-1 text-sm font-medium text-orange-900 leading-snug">
            {dollNarrative ?? (
              <>
                <span className="font-bold">Mission:</span>{' '}
                The Candy Queen needs a lookout tower, but a giant monkey and the wolf keep testing it.
                Build a tower that survives while using as little candy as possible.
              </>
            )}
          </p>
          <button
            onClick={dismissMission}
            className="text-orange-400 hover:text-orange-700 text-xl leading-none shrink-0 transition-colors"
            title="Dismiss mission brief"
            aria-label="Dismiss mission banner"
          >
            ×
          </button>
        </div>
      )}

      {/* Error flash */}
      {errMsg && (
        <div className="bg-red-50 border border-red-300 text-red-700 rounded p-2 text-sm font-medium animate-pulse">
          ⚠️ {errMsg}
        </div>
      )}

      <div className="flex gap-4 items-start">
        {/* ── Parts Yard ──────────────────────────────────────────────── */}
        <div className="w-44 shrink-0 rounded-xl border-2 border-dashed border-orange-300 bg-orange-50 p-2">
          <div className="text-xs font-bold text-orange-700 mb-2 uppercase tracking-wide">Parts Yard</div>
          <div className="flex flex-col gap-1">
            {PART_DEFS.map(part => {
              const mat = getMat(part.defaultMaterialId);
              return (
                <button
                  key={part.label}
                  className="flex items-center gap-2 rounded-lg border border-orange-200 bg-white hover:bg-orange-100 p-2 text-left text-xs cursor-grab active:cursor-grabbing select-none focus:outline-none focus:ring-2 focus:ring-orange-400 transition-colors"
                  onPointerDown={e => startYardDrag(e, part)}
                  onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') startKbPlacement(part); }}
                  tabIndex={0}
                  aria-label={`${part.label}: ${part.description}. Press Enter to place with keyboard.`}
                  title={`Drag to place. Press Enter to place with keyboard.\n${part.description}`}
                >
                  <span className="text-lg leading-none">{part.emoji}</span>
                  <div className="min-w-0">
                    <div className="font-bold text-gray-800 truncate">{part.label}</div>
                    <div className="text-gray-500">${mat.costPerMetrePerLayer}/m · {mat.name}</div>
                  </div>
                </button>
              );
            })}
          </div>
          <div className="mt-3 text-xs text-orange-600 leading-tight">
            🖱 Drag onto canvas<br />
            ⌨️ Tab + Enter to place<br />
            🗑 Delete to remove
          </div>
        </div>

        {/* ── Doll Panel ─────────────────────────────────────────────── */}
        <div className="shrink-0 flex flex-col items-center gap-2 select-none" data-testid="doll-panel">
          <DollAvatar
            doll={activeDoll}
            size={dollSize}
            showPose={currentDollPose}
          />
          {/* Magnify slider: 60–200px (continuous 1×–3× zoom) */}
          <div className="flex flex-col items-center gap-0.5" title="Drag to resize your engineer">
            <label className="text-[10px] text-gray-400 select-none">🔍 {dollSize}px</label>
            <input
              type="range"
              min={60}
              max={200}
              step={10}
              value={dollSize}
              onChange={e => setDollSize(Number(e.target.value))}
              className="w-16 accent-orange-400 cursor-pointer"
              data-testid="doll-magnify"
              aria-label={`Doll size: ${dollSize}px`}
            />
          </div>
          {/* Pose label for accessibility */}
          <span className="text-xs text-gray-400 text-center max-w-[6rem] leading-tight">
            {currentDollPose.replace(/-/g, ' ')}
          </span>
        </div>

        {/* ── SVG Canvas ──────────────────────────────────────────────── */}
        <div className="flex-1 min-w-0 rounded-xl border-2 border-gray-200 bg-[#FDF6EC] overflow-hidden relative"
          style={{ cursor: mode.kind === 'yard-drag' ? 'copy' : 'default' }}
        >
          <svg
            ref={svgRef}
            width="100%"
            viewBox={`0 0 ${CANVAS_W} ${CANVAS_H}`}
            style={{ display: 'block', touchAction: 'none' }}
            onPointerMove={onSVGPointerMove}
            onPointerUp={onSVGPointerUp}
            onPointerDown={onSVGPointerDown}
          >
            {/* Background — stays fixed so it always covers the full canvas */}
            <rect x={0} y={0} width={CANVAS_W} height={CANVAS_H}
              fill="#FDF6EC" data-type="canvas-bg" />

            {/* Zoomable/pannable group */}
            <g transform={`translate(${view.panX},${view.panY}) scale(${view.scale})`}>
              {/* Grid dots */}
              {renderGrid()}

              {/* Ground strip */}
              <rect x={0} y={GROUND_SVG_Y} width={CANVAS_W} height={CANVAS_H - GROUND_SVG_Y}
                fill="#8B6914" opacity={0.15} data-type="canvas-bg" />
              <line x1={0} y1={GROUND_SVG_Y} x2={CANVAS_W} y2={GROUND_SVG_Y}
                stroke="#8B6914" strokeWidth={2} />

              {/* Support symbols */}
              {renderSupports()}

              {/* Joint node markers */}
              {renderJointNodes()}

              {/* Ghost members */}
              {state.members.filter(m => m.isGhost).map(m =>
                renderMember(m, false)
              )}

              {/* Active members */}
              {state.members.filter(m => m.active && !m.isGhost).map(m =>
                renderMember(m, mode.kind === 'selected' && mode.memberId === m.id)
              )}

              {/* Instability warnings */}
              {renderInstabilityWarnings()}

              {/* Snap target glow */}
              {renderSnapGlow()}

              {/* Drag previews */}
              {renderGhostPreview()}
              {renderEndpointDragPreview()}

              {/* Keyboard cursor */}
              {renderKbCursor()}

              {/* Engineering X-Ray overlays */}
              {xRayMode && renderXRayOverlays()}

              {/* Math-highlight overlays — node markers, dimension box, force arrows */}
              {renderMathHighlightOverlay()}
            </g>

            {/* Arrow head marker (outside transform so it's not scaled) */}
            <defs>
              <marker id="arrowhead" markerWidth="8" markerHeight="6" refX="8" refY="3" orient="auto">
                <polygon points="0 0, 8 3, 0 6" fill="#FF6B35" />
              </marker>
            </defs>
          </svg>

          {/* ── Companion doll overlay — walks across the canvas ────── */}
          {(() => {
            const speech: string | null = (() => {
              switch (currentDollPose) {
                case 'carrying-beam':  return '🍬 Got a beam!';
                case 'placing-member': return '🔧 Placing!';
                case 'celebrating':    return '🌟 Amazing!';
                case 'warning':        return '⚠️ Careful!';
                case 'surprised':      return '😮 Wobbly!';
                case 'inspecting':     return '🔍 Hmm...';
                case 'calculating':    return '🧮 Checking...';
                case 'standing':       return null;
                default:               return null;
              }
            })();
            // Walk animation while carrying/placing; idle sway otherwise
            const bobClass =
              currentDollPose === 'carrying-beam' || currentDollPose === 'placing-member'
                ? 'doll-walk-bob'
                : currentDollPose === 'standing' || currentDollPose === 'inspecting'
                ? 'doll-idle-sway'
                : undefined;
            return (
              <div
                style={{
                  position: 'absolute',
                  bottom: '5%',
                  right: dollCanvasRight,
                  // smooth horizontal walk between positions
                  transition: 'right 0.8s cubic-bezier(0.25, 0.46, 0.45, 0.94)',
                  display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4,
                  pointerEvents: 'none', zIndex: 10,
                }}
              >
                {speech && (
                  <div style={{
                    background: 'white', border: '1.5px solid #e5d9b6',
                    borderRadius: 8, padding: '3px 10px',
                    fontSize: 10, color: '#444', whiteSpace: 'nowrap',
                    boxShadow: '0 1px 4px rgba(0,0,0,0.12)', fontFamily: 'sans-serif',
                  }}>
                    {speech}
                  </div>
                )}
                <div className={bobClass}>
                  <DollAvatar doll={activeDoll} size={56} showPose={currentDollPose} />
                </div>
              </div>
            );
          })()}
        </div>
      </div>

      {/* ── Inspector + Geometry panels ─────────────────────────────── */}
      {inspectorData && (
        <>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Member Inspector */}
          <div className="rounded-xl border-2 border-blue-200 bg-blue-50 p-4 space-y-3" data-testid="member-inspector">
            <div className="font-bold text-blue-800 text-sm uppercase tracking-wide">Member Inspector</div>
            <div className="grid grid-cols-2 gap-2 text-sm">
              <span className="text-gray-500">Kind</span>
              <span className="font-mono font-bold">{inspectorData.m.kind}</span>
              <span className="text-gray-500">Material</span>
              <div className="flex items-center gap-1">
                <span className="inline-block w-3 h-3 rounded-full border"
                  style={{ backgroundColor: MAT_COLORS[inspectorData.m.materialId] }} />
                <span className="font-mono text-xs">{inspectorData.mat.name}</span>
              </div>
              <span className="text-gray-500">Length</span>
              <span className="font-mono">{inspectorData.len.toFixed(2)} m</span>
              <span className="text-gray-500">Area</span>
              <span className="font-mono">{(inspectorData.m.area * 10000).toFixed(0)} cm²</span>
              <span className="text-gray-500">Layers</span>
              <span className="font-mono">{inspectorData.m.layers}</span>
              <span className="text-gray-500">Utilization</span>
              {(() => {
                const mr = solverResult?.members?.[inspectorData.m.id];
                if (!mr) return <span className="font-mono text-gray-400">— (no load)</span>;
                const pct = (mr.utilization * 100).toFixed(0);
                const col = utilizationColor(mr.utilization, '#888');
                const label = mr.hasBuckled ? '💥 buckled' : mr.utilization >= 1 ? '🔴 failed' : mr.utilization >= 0.8 ? '🟠 high' : mr.utilization >= 0.5 ? '🟡 moderate' : '🟢 safe';
                return (
                  <span className="font-mono font-bold" style={{ color: col }}>
                    {pct}% {label}
                  </span>
                );
              })()}
              {solverResult?.members?.[inspectorData.m.id] && (
                <>
                  <span className="text-gray-500">Axial force</span>
                  <span className="font-mono">
                    {(() => {
                      const mr = solverResult!.members[inspectorData.m.id];
                      const kN = (mr.axialForce / 1000).toFixed(2);
                      return mr.axialForce > 0 ? `${kN} kN tension` : `${Math.abs(Number(kN)).toFixed(2)} kN compression`;
                    })()}
                  </span>
                  <span className="text-gray-500">Safety factor</span>
                  <span className="font-mono font-bold">
                    {solverResult!.members[inspectorData.m.id].safetyFactor.toFixed(2)}
                  </span>
                </>
              )}
              <span className="text-gray-500">Cost</span>
              <span className="font-mono font-bold text-green-700">${inspectorData.mCost.toFixed(2)}</span>
            </div>
            {/* Controls */}
            <div className="flex flex-wrap gap-2 pt-1">
              <Button size="sm" variant="outline" onClick={() => thickenMember(inspectorData.m.id, 1)}
                disabled={inspectorData.m.layers >= 4}>+Thicken</Button>
              <Button size="sm" variant="outline" onClick={() => thickenMember(inspectorData.m.id, -1)}
                disabled={inspectorData.m.layers <= 1}>-Thin</Button>
              <Button size="sm" variant="outline" onClick={() => duplicateMember(inspectorData.m.id)}>⊕ Duplicate</Button>
              {inspectorData.m.isGhost
                ? <Button size="sm" variant="outline" className="text-green-700" onClick={() => restoreGhost(inspectorData.m.id)}>↩ Restore</Button>
                : <Button size="sm" variant="destructive" onClick={() => deleteMember(inspectorData.m.id)}>🗑 Delete</Button>
              }
            </div>
            {/* Material picker */}
            <div className="flex flex-wrap gap-1 pt-1">
              {state.materials.map(mat => (
                <button key={mat.id}
                  className={`px-2 py-1 rounded text-xs border transition-colors ${inspectorData.m.materialId === mat.id ? 'bg-blue-200 border-blue-400 font-bold' : 'bg-white border-gray-200 hover:bg-gray-50'}`}
                  onClick={() => changeMaterial(inspectorData.m.id, mat.id)}
                  style={{ borderLeft: `4px solid ${MAT_COLORS[mat.id]}` }}
                >
                  {mat.name}
                </button>
              ))}
            </div>
          </div>

          {/* Geometry Equation Panel */}
          {geoPanel ? (
            <div className="rounded-xl border-2 border-purple-200 bg-purple-50 p-4 space-y-2" data-testid="geometry-panel">
              <div className="font-bold text-purple-800 text-sm uppercase tracking-wide">Brace Geometry</div>
              <div className="space-y-2 font-mono text-sm">
                <div className="bg-white rounded p-2 border border-purple-100">
                  <span className="text-gray-500">dx = </span>
                  <span className="text-purple-700 font-bold">{geoPanel.dx.toFixed(2)} m</span>
                  <span className="text-gray-400 ml-2">dy = </span>
                  <span className="text-purple-700 font-bold">{geoPanel.dy.toFixed(2)} m</span>
                </div>
                <div className="bg-white rounded p-2 border border-purple-100">
                  <div className="text-gray-500">c² = x² + y²</div>
                  <div>
                    <span className="text-pink-600 font-bold">L = √(dx²+dy²) = </span>
                    <span className="text-purple-700 font-bold">{geoPanel.len.toFixed(3)} m</span>
                  </div>
                  {/* Pythagorean colored squares */}
                  <svg width="90" height="70" viewBox="0 0 90 70" className="mt-1">
                    <rect x={0} y={35} width={Math.min(Math.abs(geoPanel.dx) * 15, 35)} height={Math.min(Math.abs(geoPanel.dx) * 15, 35)} fill="#FF6B9D" opacity={0.5} />
                    <rect x={37} y={35} width={Math.min(Math.abs(geoPanel.dy) * 15, 35)} height={Math.min(Math.abs(geoPanel.dy) * 15, 35)} fill="#06A77D" opacity={0.5} />
                    <rect x={0} y={0} width={Math.min(geoPanel.len * 10, 35)} height={Math.min(geoPanel.len * 10, 35)} fill="#7B2FBE" opacity={0.35} />
                    <text x={8} y={60} fontSize={8} fill="#FF6B9D">x²</text>
                    <text x={45} y={60} fontSize={8} fill="#06A77D">y²</text>
                    <text x={8} y={28} fontSize={8} fill="#7B2FBE">c²</text>
                  </svg>
                </div>
                <div className="bg-white rounded p-2 border border-purple-100">
                  <div className="text-gray-500">θ = atan2(|dy|, |dx|)</div>
                  <span className="text-orange-600 font-bold">θ = {geoPanel.ang.toFixed(1)}°</span>
                  <span className={`ml-2 text-xs font-bold ${isBraceValid(geoPanel.ang) ? 'text-green-600' : 'text-red-600'}`}>
                    {isBraceValid(geoPanel.ang) ? '✓ valid' : '✗ needs 45–80°'}
                  </span>
                </div>
                <div className="bg-white rounded p-2 border border-purple-100">
                  <div className="text-gray-500">Force components (per 1 kN axial):</div>
                  <div>Fx = Fd·(dx/L) = <span className="text-blue-600 font-bold">{(geoPanel.Fx / 1000).toFixed(3)} kN</span></div>
                  <div>Fy = Fd·(dy/L) = <span className="text-green-600 font-bold">{(geoPanel.Fy / 1000).toFixed(3)} kN</span></div>
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-xl border-2 border-purple-100 bg-purple-50/30 p-4 flex items-center justify-center text-sm text-gray-400">
              Select a diagonal brace to see geometry equations →
            </div>
          )}
        </div>

        {/* X-Ray equation panel — shows governing stress equation for selected member */}
        {xRayMode && inspectorData && solverResult?.members?.[inspectorData.m.id] && (() => {
          const mr = solverResult!.members[inspectorData.m.id];
          const areaCm2 = (inspectorData.m.area * 10000).toFixed(0);
          const axialKN = (mr.axialForce / 1000).toFixed(2);
          const stressMPa = (Math.abs(mr.stress) / 1e6).toFixed(2);
          const utilPct = (mr.utilization * 100).toFixed(0);
          const uColor = utilizationColor(mr.utilization, '#888');

          // Governing capacity: for compression, use min(material strength, Euler buckling)
          // This matches how the solver computes utilization = |F| / min(Pc, Pcr)
          const isGoverningBuckling =
            !mr.isTension && mr.bucklingCapacity < inspectorData.m.compressiveCapacity;
          const govCapN = mr.isTension
            ? inspectorData.m.tensileCapacity
            : Math.min(inspectorData.m.compressiveCapacity, mr.bucklingCapacity);
          const govCapKN = (govCapN / 1000).toFixed(1);
          const govCapMPa = (govCapN / inspectorData.m.area / 1e6).toFixed(2);

          return (
            <div className="rounded-xl border-2 border-cyan-200 bg-cyan-50 p-4 space-y-2 text-xs font-mono eq-fade-in"
              data-testid="xray-equation-panel">
              <div className="font-bold text-cyan-800 text-sm uppercase tracking-wide">🔬 X-Ray: Governing Equations</div>
              <div className="bg-white rounded p-2 border border-cyan-100 space-y-1">
                <div className="text-[10px] text-gray-400 uppercase">Axial stress</div>
                <div>σ = F / A = {axialKN} kN / {areaCm2} cm²</div>
                <div className="font-bold" style={{ color: mr.isTension ? '#2563eb' : '#ea580c' }}>
                  σ = {stressMPa} MPa ({mr.isTension ? 'tension ↑' : 'compression ↓'})
                </div>
              </div>
              <div className="bg-white rounded p-2 border border-cyan-100 space-y-1">
                <div className="text-[10px] text-gray-400 uppercase">
                  Utilization check
                  {isGoverningBuckling && (
                    <span className="text-orange-600 ml-1">(buckling governs)</span>
                  )}
                </div>
                {/* Utilization = |F| / F_governing — matches the solver exactly */}
                <div>util = |F| / F_gov = |{axialKN}| / {govCapKN} kN</div>
                <div className="text-[9px] text-gray-400">
                  F_gov = {isGoverningBuckling
                    ? `Pcr (buckling) = ${govCapKN} kN`
                    : `${mr.isTension ? 'tensile' : 'compressive'} strength = ${govCapMPa} MPa × A`}
                </div>
                <div className="font-bold" style={{ color: uColor }}>
                  util = {utilPct}%&nbsp;
                  {mr.utilization < 1 ? '✓ safe' : '✗ FAILED'}
                </div>
              </div>
              {!mr.isTension && (
                <div className="bg-white rounded p-2 border border-cyan-100 space-y-1">
                  <div className="text-[10px] text-gray-400 uppercase">Euler buckling</div>
                  <div>Pcr = π²EI / L² = {(mr.bucklingCapacity / 1000).toFixed(1)} kN</div>
                  <div>Pc (material) = {(inspectorData.m.compressiveCapacity / 1000).toFixed(1)} kN</div>
                  <div className={`font-bold ${isGoverningBuckling ? 'text-orange-600' : 'text-green-600'}`}>
                    {isGoverningBuckling ? '⚠ Buckling governs — Pcr < Pc' : '✓ Strength governs — Pcr > Pc'}
                  </div>
                </div>
              )}
              <div className="text-[9px] text-cyan-500">SF = {mr.safetyFactor >= 999 ? '∞' : mr.safetyFactor.toFixed(2)}</div>
            </div>
          );
        })()}
        </>
      )}
    </div>
  );
}

