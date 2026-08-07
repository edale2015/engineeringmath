/**
 * trussHelpers.ts — Pure helper functions for the TrussCanvas SVG editor.
 * No React imports. Safe to import from both component files and test files.
 */
import type { TowerNode, TowerMember, TowerState, Vec2 } from './towerModel';

// ─── Grid constants ──────────────────────────────────────────────────────────

export const GRID_PX = 80;       // SVG pixels per grid unit (≈ 1 m)
export const CANVAS_W = 560;     // SVG viewBox width
export const CANVAS_H = 540;     // SVG viewBox height
export const GROUND_SVG_Y = 500; // SVG y of model y = 0 (ground level)
export const ORIGIN_SVG_X = 280; // SVG x of model x = 0 (tower centre)

export const GRID_X_MIN = -3;
export const GRID_X_MAX = 3;
export const GRID_Y_MIN = 0;
export const GRID_Y_MAX = 6;

// ─── Coordinate transforms ───────────────────────────────────────────────────

export function modelToSVG(pos: Vec2): { x: number; y: number } {
  return { x: ORIGIN_SVG_X + pos.x * GRID_PX, y: GROUND_SVG_Y - pos.y * GRID_PX };
}

export function svgToModel(svgX: number, svgY: number): Vec2 {
  return { x: (svgX - ORIGIN_SVG_X) / GRID_PX, y: (GROUND_SVG_Y - svgY) / GRID_PX };
}

export function snapToGrid(model: Vec2): Vec2 {
  return {
    x: Math.round(Math.max(GRID_X_MIN, Math.min(GRID_X_MAX, model.x))),
    y: Math.round(Math.max(GRID_Y_MIN, Math.min(GRID_Y_MAX, model.y))),
  };
}

export function clientToSVGGrid(clientX: number, clientY: number, svgEl: SVGSVGElement): Vec2 {
  const rect = svgEl.getBoundingClientRect();
  const svgX = (clientX - rect.left) * (CANVAS_W / rect.width);
  const svgY = (clientY - rect.top) * (CANVAS_H / rect.height);
  return snapToGrid(svgToModel(svgX, svgY));
}

export function posEq(a: Vec2, b: Vec2, tol = 0.01): boolean {
  return Math.abs(a.x - b.x) < tol && Math.abs(a.y - b.y) < tol;
}

/**
 * Returns the visually amplified model-space position of a node for deformation
 * display. Physics values (node.pos, solver outputs) are NEVER mutated.
 *
 * @param modelPos  Undeformed model position (grid units = metres)
 * @param disp      Nodal displacement from the solver (metres) — undefined if node
 *                  has no solver result (new/ghost node, mechanism, etc.)
 * @param ampFactor Visual amplification factor (dimensionless, display-only).
 *                  Pass 0 to return the undeformed position.
 * @returns Amplified display position (grid units = metres), safe to feed into
 *          modelToSVG() for rendering.  The original modelPos object is not
 *          modified.
 */
export function amplifiedModelPos(
  modelPos: Vec2,
  disp: Vec2 | undefined,
  ampFactor: number,
): Vec2 {
  if (!disp || ampFactor <= 0) return modelPos;
  return { x: modelPos.x + disp.x * ampFactor, y: modelPos.y + disp.y * ampFactor };
}

// ─── Physics helpers ─────────────────────────────────────────────────────────

export function memberLengthM(nA: TowerNode, nB: TowerNode): number {
  const dx = nB.pos.x - nA.pos.x;
  const dy = nB.pos.y - nA.pos.y;
  return Math.sqrt(dx * dx + dy * dy);
}

/** Brace angle in degrees: atan2(|dy|, |dx|) — angle from horizontal. */
export function braceAngleDeg(nA: TowerNode, nB: TowerNode): number {
  const dx = Math.abs(nB.pos.x - nA.pos.x);
  const dy = Math.abs(nB.pos.y - nA.pos.y);
  return (Math.atan2(dy, dx) * 180) / Math.PI;
}

export function isBraceValid(deg: number): boolean {
  return deg >= 45 && deg <= 80;
}

/**
 * Cost of a single member.
 * costPerMetre is the per-layer rate; multiply by layers for the total per-metre cost.
 */
export function memberCostCalc(m: TowerMember, nA: TowerNode, nB: TowerNode): number {
  return memberLengthM(nA, nB) * m.costPerMetre * m.layers;
}

export function totalCost(state: TowerState): number {
  return state.members
    .filter(m => m.active && !m.isGhost)
    .reduce((sum, m) => {
      const nA = state.nodes.find(n => n.id === m.nodeAId);
      const nB = state.nodes.find(n => n.id === m.nodeBId);
      return nA && nB ? sum + memberCostCalc(m, nA, nB) : sum;
    }, 0);
}

// ─── Instability detection ───────────────────────────────────────────────────

/**
 * Returns a Set of story indices (0-based) that appear to be unbraced rectangles.
 * A story at y→y+1 is unbraced when it has columns on both sides but no diagonal.
 */
export function detectUnstableStories(state: TowerState): Set<number> {
  const active = state.members.filter(m => m.active && !m.isGhost);
  const unstable = new Set<number>();

  for (let y = GRID_Y_MIN; y < GRID_Y_MAX; y++) {
    const colsHere = active.filter(m => {
      if (m.kind !== 'column') return false;
      const nA = state.nodes.find(n => n.id === m.nodeAId);
      const nB = state.nodes.find(n => n.id === m.nodeBId);
      if (!nA || !nB) return false;
      const [lo, hi] = nA.pos.y <= nB.pos.y ? [nA, nB] : [nB, nA];
      return Math.abs(lo.pos.y - y) < 0.01 && Math.abs(hi.pos.y - (y + 1)) < 0.01;
    });
    if (colsHere.length < 2) continue;

    const hasDiag = active.some(m => {
      if (m.kind !== 'diagonal-left' && m.kind !== 'diagonal-right') return false;
      const nA = state.nodes.find(n => n.id === m.nodeAId);
      const nB = state.nodes.find(n => n.id === m.nodeBId);
      if (!nA || !nB) return false;
      const yMin = Math.min(nA.pos.y, nB.pos.y);
      const yMax = Math.max(nA.pos.y, nB.pos.y);
      return yMin <= y + 0.01 && yMax >= y + 1 - 0.01;
    });
    if (!hasDiag) unstable.add(y);
  }
  return unstable;
}
