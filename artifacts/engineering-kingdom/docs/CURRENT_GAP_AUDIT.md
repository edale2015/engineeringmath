# Current Gap Audit — Engineering Kingdom

**Audit date:** 2026-07-30  
**Auditor:** Agent (Task #4)  
**Codebase:** `artifacts/engineering-kingdom/`

---

## 1. Baseline Determination

This codebase is a **newly generated React/Vite scaffold** — not an imported v1.1 baseline.  
All 19 project routes exist and render without errors, but the implementation depth varies greatly:

- Candy Tower has received purposeful feature work through Tasks 5A–5C (data model, SVG editor, truss solver).
- Spring Shot has a reasonably complete slider/animation build tab carried over from the original scaffold.
- The remaining 17 projects have slider-only build tabs and one-liner placeholder tabs for Test, Math, Worked Example, Calculus, and Optimize.

There is no imported physics engine, no doll pose system, no animation framework tied to structure simulation, and no prior test suite beyond what Tasks 5A–5C added.

---

## 2. Route Inventory

| # | Route | Component file | Status |
|---|-------|----------------|--------|
| 1 | `/` | `src/pages/KingdomMap.tsx` | ✅ Opens |
| 2 | `/doll-studio` | `src/pages/DollStudio.tsx` | ✅ Opens (pre-existing TS error, unrelated to project work) |
| 3 | `/equations` | `src/pages/EquationNotebook.tsx` | ✅ Opens |
| 4 | `/projects/spring-shot` | `src/pages/projects/SpringShot.tsx` | ✅ Opens |
| 5 | `/projects/candy-tower` | `src/pages/projects/CandyTower.tsx` | ✅ Opens |
| 6 | `/projects/beam-bridge` | `src/pages/projects/BeamBridge.tsx` | ✅ Opens |
| 7 | `/projects/suspension-bridge` | `src/pages/projects/SuspensionBridge.tsx` | ✅ Opens |
| 8 | `/projects/sailboat` | `src/pages/projects/Sailboat.tsx` | ✅ Opens |
| 9 | `/projects/submarine` | `src/pages/projects/Submarine.tsx` | ✅ Opens |
| 10 | `/projects/blimp` | `src/pages/projects/Blimp.tsx` | ✅ Opens |
| 11 | `/projects/airplane` | `src/pages/projects/Airplane.tsx` | ✅ Opens |
| 12 | `/projects/helicopter` | `src/pages/projects/Helicopter.tsx` | ✅ Opens |
| 13 | `/projects/quadcopter` | `src/pages/projects/Quadcopter.tsx` | ✅ Opens |
| 14 | `/projects/rocket` | `src/pages/projects/Rocket.tsx` | ✅ Opens |
| 15 | `/projects/launch-controller` | `src/pages/projects/LaunchController.tsx` | ✅ Opens |
| 16 | `/projects/catapults` | `src/pages/projects/Catapults.tsx` | ✅ Opens |
| 17 | `/projects/hydraulic-arm` | `src/pages/projects/HydraulicArm.tsx` | ✅ Opens |
| 18 | `/projects/water-turbine` | `src/pages/projects/WaterTurbine.tsx` | ✅ Opens |
| 19 | `/projects/gear-train` | `src/pages/projects/GearTrain.tsx` | ✅ Opens |
| 20 | `/projects/pendulum-clock` | `src/pages/projects/PendulumClock.tsx` | ✅ Opens |
| 21 | `/projects/crane` | `src/pages/projects/Crane.tsx` | ✅ Opens (see slug note in PROJECT_ROUTE_AUDIT.md) |
| 22 | `/projects/rube-goldberg` | `src/pages/projects/RubeGoldberg.tsx` | ✅ Opens |

All 22 routes smoke-tested by `src/lib/__tests__/routes.smoke.test.ts` (22 passing fetch tests).

---

## 3. Per-Project × Tab Status Grid

**Legend:**
- ✅ **Working** — real simulation, physics, or interactive editor with meaningful output
- 🔶 **Partially working** — sliders + formula + SVG preview, no drag-and-drop or member graph
- 📄 **Static placeholder** — hardcoded one-liner text, no interactivity
- ❌ **Missing** — tab slot exists in ProjectShell but content is absent or trivially empty

| Project | Build | Test | Math | Worked Example | Calculus | Optimize |
|---------|-------|------|------|----------------|----------|----------|
| **Candy Tower** | ✅ | 📄 | ✅ | ✅ | 📄 | 📄 |
| **Spring Shot** | 🔶 | 🔶 | 🔶 | 🔶 | 🔶 | 🔶 |
| Beam Bridge | 🔶 | 📄 | 📄 | 📄 | 📄 | 📄 |
| Suspension Bridge | 🔶 | 📄 | 📄 | 📄 | 📄 | 📄 |
| Sailboat | 🔶 | 📄 | 📄 | 📄 | 📄 | 📄 |
| Submarine | 🔶 | 📄 | 📄 | 📄 | 📄 | 📄 |
| Blimp | 🔶 | 📄 | 📄 | 📄 | 📄 | 📄 |
| Airplane | 🔶 | 📄 | 📄 | 📄 | 📄 | 📄 |
| Helicopter | 🔶 | 📄 | 📄 | 📄 | 📄 | 📄 |
| Quadcopter | 🔶 | 📄 | 📄 | 📄 | 📄 | 📄 |
| Rocket | 🔶 | 📄 | 📄 | 📄 | 📄 | 📄 |
| Launch Controller | 🔶 | 📄 | 📄 | 📄 | 📄 | 📄 |
| Catapults | 🔶 | 📄 | 📄 | 📄 | 📄 | 📄 |
| Hydraulic Arm | 🔶 | 📄 | 📄 | 📄 | 📄 | 📄 |
| Water Turbine | 🔶 | 📄 | 📄 | 📄 | 📄 | 📄 |
| Gear Train | 🔶 | 📄 | 📄 | 📄 | 📄 | 📄 |
| Pendulum Clock | 🔶 | 📄 | 📄 | 📄 | 📄 | 📄 |
| Crane | 🔶 | 📄 | 📄 | 📄 | 📄 | 📄 |
| Rube Goldberg | 🔶 | 📄 | 📄 | 📄 | 📄 | 📄 |

**Notes on Candy Tower specifically:**
- Build tab: full SVG drag-and-drop canvas (`TrussCanvas.tsx`), 7×7 snap grid, 6 part types, 100-entry undo/redo, real 2D stiffness-method truss solver, utilization-based member colouring, wind force slider.
- Math tab: live per-member force table (axial force, stress, utilization, SF) driven by solver.
- Worked Example tab: step-by-step σ = F/A substitution for the worst member, driven by solver.
- Test tab: placeholder ("Build your tower first, then test it!") — animated load actors not yet implemented.
- Calculus tab: stub formulas (dSF/dA, ∫q dy, ∂M_o/∂H) — no live computation.
- Optimize tab: stub text — no optimizer implemented.

---

## 4. Gap Findings

### 4.1 Constructability

**Current state:** All 18 non-Candy projects use slider-only build tabs.  
- No drag-and-drop part placement for any project other than Candy Tower.
- No member graph (node/member topology) — sliders map directly to a scalar formula.
- No member selection, inspection, or modification UI.
- No ghost/delete/restore workflow.
- No snap grid.

**Candy Tower exception:** `TrussCanvas.tsx` + `trussHelpers.ts` implement a full drag-and-drop SVG editor with a node-member graph and 100-entry undo/redo history.

### 4.2 Physics Solver

**Current state (all projects except Candy Tower):**
- Physics is computed by a single inline `calculate()` function returning an `AnalysisResult`.
- No stiffness matrix assembly.
- No degree-of-freedom tracking.
- No mechanism detection (singular matrix).
- No member-by-member force extraction.
- Safety factor is a heuristic ratio, not a structural check.

**Candy Tower:** `trussEngine.ts` implements a proper 2D stiffness method — global K assembly, Gaussian elimination with partial pivoting, singularity detection (pivot < 1 × 10⁻⁸), per-member axial force/stress/utilization, Euler buckling check (Pcr = π²EI/L²), support reactions, overturning/resisting moments.

**Remaining engines (stub files in `src/lib/engines/`):**
- `animationEngine.ts` — RAF loop class; no structural animation.
- `calculusEngine.ts` — numerical `derivative()` and `integral()` helpers; used by Spring Shot only.
- `costEngine.ts` — `CostBreakdown` interface; no real breakdown logic connected to UI.
- `failureEngine.ts` — `MemberResult` interface (demand/capacity/utilization); stub, not wired to any project.
- `loadEngine.ts` — `LoadActor` class with add/update/remove; not wired to any project.

### 4.3 Animations

**Current state:** None.
- `animationEngine.ts` provides a RAF loop but is not used by any project page.
- Spring Shot has a manual `requestAnimationFrame` loop for projectile trajectory (not using `animationEngine`).
- No load-actor entry animations (monkey walk-on, wolf huff, elephant stomp).
- No failure animation (progressive member failure, collapse sequence).
- No doll reaction animations triggered by simulation outcome.
- No celebration/defeat screen animations.

### 4.4 Doll Reactions

**Current state:** Header-only.
- `DollAvatar.tsx` renders a static circle/emoji representation in `ProjectShell` header.
- Doll is selected globally in `stateStore`; the selection persists across projects.
- No pose changes in response to simulation results (safe/unsafe, pass/fail).
- No project-specific doll scenes or backdrops.
- `DollStudio.tsx` has a pre-existing TypeScript error unrelated to project work.

### 4.5 Worked Examples

**Current state:** Static text for 18 projects, solver-driven for Candy Tower.
- 18 projects: `workedExampleTab` props are one-liner strings (e.g. `"Example: 8m beam, 10kN load..."`).
- No variable substitution.
- No step-numbered derivations.
- No connection between slider values and example numbers.

**Candy Tower:** Worked Example tab generates a 5-step σ = F/A walkthrough from the live solver result, naming the worst member and substituting actual values.

### 4.6 Calculus

**Current state:** Stubs for all 19 projects.
- `calculusEngine.ts` exports `derivative()` and `integral()` (numerical; working).
- Spring Shot references `derivative` and `integral` in its component but only to compute and display a number — not to render a proper calculus tab.
- All other projects: one-liner placeholder text.
- No symbolic expressions, no rendered LaTeX, no interactive sensitivity sliders.

### 4.7 Optimization

**Current state:** Stubs for all 19 projects.
- `optimizeTab` props are one-liner strings for all 19 projects.
- No optimizer algorithm is connected to any project.
- No cost vs. performance Pareto plots.
- No "computer's optimal solution" comparison.

### 4.8 Tests

**Current state (at time of this audit):**
- 6 test files, 101 tests — all passing.
- Coverage is entirely for the Candy Tower subsystem:
  - `trussEngine.test.ts` — 27 tests for the 2D truss solver.
  - `trussCanvasHelpers.test.ts` — 25 tests for geometry/cost helpers.
  - `TrussCanvas.solverPropagation.test.tsx` — 3 regression tests for null-propagation.
  - `towerModel.test.ts` — 8 tests for data model factories.
  - `useTowerState.test.ts` — 16 tests for undo/redo hook.
  - `routes.smoke.test.ts` — 22 fetch-based route smoke tests (all 22 routes).
- Zero tests exist for the other 18 project simulations.
- Zero Playwright or browser-level interaction tests (Playwright 1.62 unusable in this monorepo; deferred to Task 5F).
- Zero tests for `animationEngine`, `costEngine`, `failureEngine`, or `loadEngine`.
