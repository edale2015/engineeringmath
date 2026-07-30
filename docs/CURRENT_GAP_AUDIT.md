# Current Gap Audit — Engineering Kingdom v2
Generated: 2026-07-30

## Baseline determination

The current app is a **newly generated React/Vite replacement**, not an imported Engineering Kingdom v1.1 baseline. It was scaffolded from scratch inside the pnpm monorepo. No v1.1 source code was imported or preserved.

**Decision:** Preserve this scaffold as the working baseline. Replace placeholder project internals incrementally. Do not restart, re-import, or replace the frontend framework.

---

## Route inventory (22 routes)

All 19 required project modules are present and navigable:

| # | Route | Component | Navigable |
|---|-------|-----------|-----------|
| — | / | KingdomMap.tsx | ✅ |
| — | /doll-studio | DollStudio.tsx | ✅ |
| — | /equations | EquationNotebook.tsx | ✅ |
| 1 | /projects/spring-shot | SpringShot.tsx | ✅ |
| 2 | /projects/candy-tower | CandyTower.tsx | ✅ |
| 3 | /projects/beam-bridge | BeamBridge.tsx | ✅ |
| 4 | /projects/suspension-bridge | SuspensionBridge.tsx | ✅ |
| 5 | /projects/sailboat | Sailboat.tsx | ✅ |
| 6 | /projects/submarine | Submarine.tsx | ✅ |
| 7 | /projects/blimp | Blimp.tsx | ✅ |
| 8 | /projects/airplane | Airplane.tsx | ✅ |
| 9 | /projects/helicopter | Helicopter.tsx | ✅ |
| 10 | /projects/quadcopter | Quadcopter.tsx | ✅ |
| 11 | /projects/rocket | Rocket.tsx | ✅ |
| 12 | /projects/launch-controller | LaunchController.tsx | ✅ |
| 13 | /projects/catapults | Catapults.tsx | ✅ |
| 14 | /projects/hydraulic-arm | HydraulicArm.tsx | ✅ |
| 15 | /projects/water-turbine | WaterTurbine.tsx | ✅ |
| 16 | /projects/gear-train | GearTrain.tsx | ✅ |
| 17 | /projects/pendulum-clock | PendulumClock.tsx | ✅ |
| 18 | /projects/crane | Crane.tsx | ✅ |
| 19 | /projects/rube-goldberg | RubeGoldberg.tsx | ✅ |

**Slug mismatch:** Route uses `/projects/crane`; spec calls this project "electric-crane". Page opens correctly; slug rename is a future cosmetic fix.

---

## Per-project tab status (all 19 projects)

| Tab | Status | Notes |
|-----|--------|-------|
| **Build** | Partially working | Sliders exist; SVG updates; safety-factor badge live |
| **Test** | Static placeholder | "Run test to see…" — no animation loop, no load actors |
| **Math** | Partially working | 2–3 formula substitutions with live values; no FBD, no Pythagorean squares |
| **Worked Example** | Static placeholder | Hard-coded example text; not generated from current slider state |
| **Calculus** | Static placeholder | Descriptive text only; `calculusEngine.ts` is never called |
| **Optimize** | Static placeholder | Descriptive text only; no optimizer runs |

---

## Critical findings

### Is the Candy Tower constructable?
**No.** The Build tab is slider-only. There is no visible parts yard, no draggable members, no snap-node grid, no member graph. Brace angle is set by a slider, not derived from placed endpoints.

### Do physics values derive from placed members?
**No.** All physics values derive from sliders. There is no 2D pin-jointed truss solver. The global stiffness matrix K is never assembled. Mechanism detection does not exist.

### Animated load actors
**None.** No monkey push, wolf blow, elephant/banana loads, lightning, or earthquake animation. The `animationEngine.ts` and `loadEngine.ts` stubs exist but are not called from any project page.

### Active doll reactions
The doll icon appears in the project header via `ProjectShell` but does not change pose in response to safety factor state, test events, or failure. No measuring/cheering/ducking/pointing reactions.

### Worked equations with live substitution
Partially working in the Math tab (2–3 substitutions per project). The Worked Example tab is a static hard-coded string unrelated to current slider values.

### Calculus
Not implemented. `calculusEngine.ts` exists as a stub; no project calls it.

### Optimization
Not implemented.

### Tests
**Zero test files exist.** No `*.test.*` or `*.spec.*` files anywhere in the repo. No `test` script in `package.json`.

### Zero-byte or empty files
None detected. All source files have content.

### Placeholder strings found
- `EquationNotebook.tsx`: partial domain placeholders
- `DollStudio.tsx`: "coming soon" label in wardrobe section
- All 19 project Test/WorkedExample/Calculus/Optimize tabs: static placeholder strings

### Hard-coded physics constants
`CandyTower.tsx`: `allowableStress = 50_000_000` (Pa) hard-coded; column area modeled as `thickness²`; resisting moment factor `0.9` unexplained. These are cosmetic approximations, not member-graph analysis.

---

## Summary verdict

The app is **not an acceptable completed implementation** of Engineering Kingdom Version 2. It is a working Milestone 0 scaffold: all routes accessible, slider-driven physics, zero console errors, zero tests, no interactive construction, no animations, no calculus or optimization, no functional Test/WorkedExample tabs.
