# Baseline Recovery Plan — Engineering Kingdom

**Date:** 2026-07-30  
**Purpose:** Establish what the current scaffold has, what is missing per the spec, and the ordered repair sequence for the Candy Tower vertical slice and the remaining 18 projects.

---

## 1. What the Scaffold Has

### Infrastructure (complete and stable)
- React 19 + Vite 7 monorepo under `artifacts/engineering-kingdom/`
- Wouter router with 22 routes (3 hub + 19 projects), all opening without errors
- `ProjectShell` — shared 6-tab frame (Build / Test / Math / Worked Example / Calculus / Optimize) used by all 19 projects
- Shadcn/ui component library (Button, Badge, Slider, Tabs, Card, etc.)
- Tailwind CSS v4 theming
- `stateStore.ts` — Zustand-based global state (progress, doll selection, project sessions, learned equations)
- `projectDefinitions.ts` — typed registry of all 19 projects with id, title, world, description, icon, difficulty
- Vitest + jsdom test harness (101 tests passing across 6 files)

### Candy Tower (deep feature work complete through Task 5C)
- `towerModel.ts` — full TypeScript type system (TowerNode, TowerMember, TowerSupport, MaterialDefinition, SolverResult, etc.)
- `trussHelpers.ts` — grid constants, coordinate transforms, geometry helpers, cost model, instability detection
- `trussEngine.ts` — 2D stiffness-method truss solver (Gaussian elimination, mechanism detection, Euler buckling)
- `TrussCanvas.tsx` — full SVG drag-and-drop editor (snap grid, parts yard, undo/redo, inspector, utilization colouring)
- `CandyTower.tsx` — wired to real solver: SF badge, Math tab (force table), Worked Example tab (step-by-step derivation)
- `useTowerState.ts` — 100-entry undo/redo hook

### Other 18 Projects (scaffold level)
- Each project has a `calculate()` function with a domain formula (spring energy, buoyancy, Euler beam, etc.)
- Build tab: 2–4 sliders + static SVG preview + `AnalysisResult` returned
- All non-Build tabs: one-liner static placeholder strings

### Shared Engine Stubs (exist but not wired)
- `animationEngine.ts` — RAF loop class (86 lines)
- `calculusEngine.ts` — `derivative()` and `integral()` numerical helpers (39 lines; used by Spring Shot only)
- `costEngine.ts` — `CostBreakdown` interface (82 lines; not connected to any UI)
- `failureEngine.ts` — `MemberResult` interface (91 lines; not connected to any UI)
- `loadEngine.ts` — `LoadActor` add/update/remove (118 lines; not connected to any UI)

---

## 2. What Is Missing

### 2.1 Candy Tower (priority: in-progress vertical slice)

| Gap | Detail |
|-----|--------|
| Animated load actors | Monkey, wolf, elephant walk-on animations; no actor sprites or entry sequences |
| Progressive failure animation | Members turning red, buckling pop, collapse sequence |
| Test tab | Placeholder only; no animated test run |
| Calculus tab | Stub formulas; no live dSF/dA, ∫q dy, or ∂M_o/∂H computation |
| Optimize tab | Stub; no cost-minimization algorithm |
| Doll reactions | No pose change on pass/fail; doll is header-only |
| Worked Example (calculus) | Current worked example covers σ = F/A; no calculus derivation step |

### 2.2 All 18 Other Projects

| Gap | Scale |
|-----|-------|
| Drag-and-drop / member-graph Build tab | All 18 projects |
| Real physics solver (stiffness matrix, mechanism detection) | All 18 projects |
| Animated test actors (project-specific) | All 18 projects |
| Working Math tab (equation cards, live substitution) | All 18 projects |
| Working Worked Example tab (step-by-step from live state) | All 18 projects |
| Working Calculus tab (derivatives, integrals from live state) | All 18 projects |
| Working Optimize tab (cost minimization or equivalent) | All 18 projects |
| Doll reactions and pose changes | All 19 projects |
| Project-specific tests | All 18 projects |
| Playwright / browser-level integration tests | All 19 projects |

### 2.3 Shared Infrastructure Gaps

| Gap | Detail |
|-----|--------|
| `electric-crane` slug | Route uses `crane`; spec says `electric-crane`. No user data exists yet — cheap to fix now |
| `DollStudio` TypeScript error | Pre-existing; `DollAvatar` props mismatch — does not block other work |
| `SpringShot` TypeScript error | Pre-existing; `useEffect` dependency warning — does not block other work |
| Equation Notebook coverage | Covers < 10% of the physics domains the spec calls for |
| Doll Studio SVG rendering | `DollAvatar` renders a circle/emoji; no real SVG avatar, no pose system |

---

## 3. Ordered Repair Sequence

The sequence follows the Candy Tower vertical slice (Tasks 5A–5F) before touching other projects.

### Phase 1 — Candy Tower vertical slice (Tasks 5A–5C: COMPLETE)
1. ✅ **5A** — Test harness + data model (`towerModel.ts`, `useTowerState.ts`, Vitest config)
2. ✅ **5B** — Constructable SVG tower editor (`TrussCanvas.tsx`, `trussHelpers.ts`)
3. ✅ **5C** — Real 2D truss solver (`trussEngine.ts`, wired to Build/Math/WorkedExample tabs)

### Phase 2 — Candy Tower completion (Tasks 5D–5F)
4. **5D** — Animated load actors and failure animation (monkey/wolf/elephant entry; progressive buckling)
5. **5E** — All six tabs, doll reactions, load controls, Math/Calculus/Optimize filled
6. **5F** — QA and demonstration (Playwright browser tests, full end-to-end vertical slice proof)

### Phase 3 — Cross-cutting infrastructure (after 5F)
7. Equation Notebook — expand to cover all 10+ physics domains with full worked problems
8. Doll Studio — SVG avatar rendering, pose animations, project-scene integration
9. Slug fix — rename `crane` → `electric-crane` in `projectDefinitions.ts`, `App.tsx`, `Crane.tsx`

### Phase 4 — Remaining 18 projects
10. Replace slider-only build tabs with domain-appropriate interactive editors (phased; start with Structures world)
11. Implement real physics solvers for each domain
12. Fill Test / Math / Worked Example / Calculus / Optimize tabs
13. Add animated load actors per project
14. Add doll pose reactions per project
15. Write per-project test suites

---

## 4. Risk Notes

### 4.1 Truss Engine Isolation (already applied)
The 2D stiffness solver (`trussEngine.ts`) and all geometry helpers (`trussHelpers.ts`) are isolated from React — pure TypeScript with no DOM imports. This is **required** for:
- Vitest unit testing (no jsdom overhead)
- Vite Fast Refresh (components with a default export must not export non-component values)
- Future server-side use or WebWorker offloading

**Rule:** Any new physics engine must follow the same pattern — pure TypeScript file, no React imports, exported via named exports only, imported by the component as a side-effect-free module.

### 4.2 Drag-and-Drop Canvas Isolation (already applied)
`TrussCanvas.tsx` imports all helpers from `trussHelpers.ts` and the solver from `trussEngine.ts`. It does **not** define or export helper functions. Vite Fast Refresh breaks if a file with a default React component export also exports non-component values that change at runtime.

### 4.3 Extending to Other Projects
When building physics editors for the other 18 projects, the same separation must be maintained:
- `src/lib/engines/<project>Engine.ts` — pure solver
- `src/lib/engines/<project>Helpers.ts` — pure geometry/cost helpers
- `src/components/<Project>Canvas.tsx` — React SVG component, imports from helpers and engine
- `src/pages/projects/<Project>.tsx` — page component, imports canvas and uses result

### 4.4 Playwright Deferral
Playwright 1.62 crashes on monorepo workspace `tsconfig` project-references entries (see `.agents/memory/playwright-monorepo.md`). Browser-level interaction tests are deferred until Task 5F, which must find an alternative approach (likely: Vitest + jsdom for component tests, or a Playwright config override that bypasses the tsconfig issue).

### 4.5 No Production Data to Migrate
There are no persisted user accounts, no database, and no deployed version with real user data. This means:
- The `crane` → `electric-crane` slug rename has zero migration cost right now.
- Stale `stateStore` keys in localStorage will auto-reset on next page load (Zustand default).
- All schema changes to `towerModel.ts` are safe without a migration script until deployment.
