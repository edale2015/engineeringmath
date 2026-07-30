# Project Route Audit — Engineering Kingdom

**Audit date:** 2026-07-30  
**Source of truth:** `artifacts/engineering-kingdom/src/App.tsx`

---

## Route → Component Map

| Route path | Import name | Component file | World |
|-----------|-------------|----------------|-------|
| `/` | `KingdomMap` | `src/pages/KingdomMap.tsx` | Hub |
| `/doll-studio` | `DollStudio` | `src/pages/DollStudio.tsx` | Hub |
| `/equations` | `EquationNotebook` | `src/pages/EquationNotebook.tsx` | Hub |
| `/projects/spring-shot` | `SpringShot` | `src/pages/projects/SpringShot.tsx` | Structures |
| `/projects/candy-tower` | `CandyTower` | `src/pages/projects/CandyTower.tsx` | Structures |
| `/projects/beam-bridge` | `BeamBridge` | `src/pages/projects/BeamBridge.tsx` | Structures |
| `/projects/suspension-bridge` | `SuspensionBridge` | `src/pages/projects/SuspensionBridge.tsx` | Structures |
| `/projects/sailboat` | `Sailboat` | `src/pages/projects/Sailboat.tsx` | Water |
| `/projects/submarine` | `Submarine` | `src/pages/projects/Submarine.tsx` | Water |
| `/projects/blimp` | `Blimp` | `src/pages/projects/Blimp.tsx` | Air |
| `/projects/airplane` | `Airplane` | `src/pages/projects/Airplane.tsx` | Air |
| `/projects/helicopter` | `Helicopter` | `src/pages/projects/Helicopter.tsx` | Air |
| `/projects/quadcopter` | `Quadcopter` | `src/pages/projects/Quadcopter.tsx` | Air |
| `/projects/rocket` | `Rocket` | `src/pages/projects/Rocket.tsx` | Air |
| `/projects/launch-controller` | `LaunchController` | `src/pages/projects/LaunchController.tsx` | Power |
| `/projects/catapults` | `Catapults` | `src/pages/projects/Catapults.tsx` | Power |
| `/projects/hydraulic-arm` | `HydraulicArm` | `src/pages/projects/HydraulicArm.tsx` | Power |
| `/projects/water-turbine` | `WaterTurbine` | `src/pages/projects/WaterTurbine.tsx` | Power |
| `/projects/gear-train` | `GearTrain` | `src/pages/projects/GearTrain.tsx` | Power |
| `/projects/pendulum-clock` | `PendulumClock` | `src/pages/projects/PendulumClock.tsx` | Power |
| `/projects/crane` ⚠️ | `Crane` | `src/pages/projects/Crane.tsx` | Power |
| `/projects/rube-goldberg` | `RubeGoldberg` | `src/pages/projects/RubeGoldberg.tsx` | Power |

**Total:** 3 hub pages + 19 project pages = **22 routes**. All 22 open without errors.

---

## Slug Mismatch: `crane` vs `electric-crane`

| Location | Value |
|----------|-------|
| `App.tsx` route path | `/projects/crane` |
| `src/pages/projects/Crane.tsx` (component file) | `Crane.tsx` |
| `src/lib/data/projectDefinitions.ts` (`id` field) | `'crane'` |
| Original product spec | `electric-crane` |

**Impact:**
- The KingdomMap link uses `href={/projects/${project.id}}` — since `projectDefinitions.ts` registers the id as `'crane'`, the link resolves to `/projects/crane` and works correctly.
- `state.progress['crane']` and `state.learnedEquations` keys use `'crane'`, so any saved progress will be keyed under `'crane'`, not `'electric-crane'`.
- If the spec's feature work (e.g. "electric crane load hook simulation") is ever brought in and references `'electric-crane'` as the project ID, the key mismatch will cause a silent failure in progress tracking.

**Recommended resolution:** Rename the `id` in `projectDefinitions.ts` and the component/file to `electric-crane`, and update the App.tsx route to `/projects/electric-crane`. This is a one-file rename with no data-migration cost at this stage (no persisted user data yet).

---

## Router Configuration

- Router: **Wouter** (`wouter` package).
- Base path: `import.meta.env.BASE_URL.replace(/\/$/, '')` — strips trailing slash so paths nest correctly under the Replit proxy prefix (`/engineering-kingdom`).
- Switch order: hub routes first, project routes second, `NotFound` catch-all last.
- No nested routers; all routes are flat siblings inside the single `<Switch>`.

---

## Hub Pages Summary

| Page | File | Purpose |
|------|------|---------|
| Kingdom Map | `src/pages/KingdomMap.tsx` | Project grid, world sections, progress counters |
| Doll Studio | `src/pages/DollStudio.tsx` | Doll customisation UI (pre-existing TS error — unrelated) |
| Equation Notebook | `src/pages/EquationNotebook.tsx` | Browse/learn physics equations |
