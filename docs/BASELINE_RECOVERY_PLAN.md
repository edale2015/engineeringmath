# Baseline Recovery Plan
Generated: 2026-07-30

## What the scaffold has

- 22 routes (3 hub + 19 projects), all navigable, zero console errors
- Slider-driven physics with live safety-factor badge per project
- Basic Math tab (2–3 formula substitutions per project)
- `stateStore.ts` with localStorage persistence, 3 default dolls
- Engine stubs: `animationEngine`, `loadEngine`, `failureEngine`, `costEngine`, `calculusEngine`
- Data: `equationLibrary` (19 equations / 9 domains), `wardrobeCatalog` (130+ items), `projectDefinitions` (19 entries)
- `DollAvatar.tsx` renders doll silhouette in project headers

## What is missing

### Candy Tower (highest priority — vertical slice)

| Area | Missing |
|------|---------|
| Construction | Parts yard, draggable members, snap grid, member graph |
| Geometry | Brace angle from endpoints (`atan2`), Pythagorean display |
| Solver | 2D stiffness matrix K, K·u=F, mechanism detection, axial force/stress/utilization/buckling per member |
| Load actors | Monkey, wolf, elephants/bananas, multi-wind, lightning, earthquake (all must enter solver) |
| Failure animation | Displacement magnification, utilization color ramp, crack/snap/collapse |
| Doll | Pose reactions (measuring, cheering, ducking, pointing) |
| Math tab | Joint FBD, Pythagorean squares, live substitution of all 8 required equations |
| Worked Example | Generated from current structure, not static text |
| Calculus tab | Derivative, integral, partial-derivative using `calculusEngine` with live values |
| Optimize tab | Cost minimizer, computer reference design, beat-the-computer |
| Tests | Zero — need unit tests + browser test |

### All other 18 projects (after Candy Tower acceptance)

- Test tab: animated simulation loop, animated load actors, Play/Pause/Reset/SlowMotion/Step
- Worked Example tab: generated from current slider state
- Calculus tab: wired to `calculusEngine`
- Optimize tab: cost/performance optimizer
- Doll pose reactions

### Hub pages

- EquationNotebook: expand to 30+ equations, 10 domains, live substitution from project state
- DollStudio: wardrobe SVG visually changes on selection, pose preview, magnified mode

## Repair sequence (recovery-pack order)

1. ✅ **Task #4** — Write audit docs (this file + siblings) — **DONE**
2. ⬜ **Task 5A** — Test harness + Candy Tower data model (TypeScript interfaces, undo/redo/save/reset)
3. ⬜ **Task 5B** — Constructable SVG tower editor (parts yard, drag/drop, snap grid, brace-angle enforcement)
4. ⬜ **Task 5C** — Real 2D truss solver (stiffness matrix, mechanism detection, per-member results)
5. ⬜ **Task 5D** — Animated load actors + failure animation (monkey, wolf, elephants, wind, lightning, earthquake; progressive failure)
6. ⬜ **Task 5E** — All six functional tabs + doll + math + optimization
7. ⬜ **Task 5F** — Vertical-slice QA: full acceptance checklist, screenshots, checkpoint
8. ⬜ Future — Replicate patterns across remaining 18 projects
9. ⬜ Future — Complete Equation Notebook (30+ equations, 10 domains)
10. ⬜ Future — Complete Doll Studio (SVG wardrobe rendering, pose animations)

## Architecture constraints

- **Truss solver must be a pure TypeScript module** (`lib/engines/trussEngine.ts`) — no React imports, fully unit-testable before UI wiring.
- **Drag-and-drop canvas must be an isolated component** (`components/TrussCanvas.tsx`) — state managed via the Candy Tower data model, not inside the canvas itself.
- **No physics inside React render** — all calculations in engine modules; React components only display results.
- **Do not touch the other 18 project files** during Tasks 5A–5F.
