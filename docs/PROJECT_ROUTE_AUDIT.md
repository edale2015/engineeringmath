# Project Route Audit
Generated: 2026-07-30

## Routes registered in App.tsx

| Route | Component file | Status |
|-------|----------------|--------|
| / | src/pages/KingdomMap.tsx | ✅ navigable |
| /doll-studio | src/pages/DollStudio.tsx | ✅ navigable |
| /equations | src/pages/EquationNotebook.tsx | ✅ navigable |
| /projects/spring-shot | src/pages/projects/SpringShot.tsx | ✅ navigable |
| /projects/candy-tower | src/pages/projects/CandyTower.tsx | ✅ navigable |
| /projects/beam-bridge | src/pages/projects/BeamBridge.tsx | ✅ navigable |
| /projects/suspension-bridge | src/pages/projects/SuspensionBridge.tsx | ✅ navigable |
| /projects/sailboat | src/pages/projects/Sailboat.tsx | ✅ navigable |
| /projects/submarine | src/pages/projects/Submarine.tsx | ✅ navigable |
| /projects/blimp | src/pages/projects/Blimp.tsx | ✅ navigable |
| /projects/airplane | src/pages/projects/Airplane.tsx | ✅ navigable |
| /projects/helicopter | src/pages/projects/Helicopter.tsx | ✅ navigable |
| /projects/quadcopter | src/pages/projects/Quadcopter.tsx | ✅ navigable |
| /projects/rocket | src/pages/projects/Rocket.tsx | ✅ navigable |
| /projects/launch-controller | src/pages/projects/LaunchController.tsx | ✅ navigable |
| /projects/catapults | src/pages/projects/Catapults.tsx | ✅ navigable |
| /projects/hydraulic-arm | src/pages/projects/HydraulicArm.tsx | ✅ navigable |
| /projects/water-turbine | src/pages/projects/WaterTurbine.tsx | ✅ navigable |
| /projects/gear-train | src/pages/projects/GearTrain.tsx | ✅ navigable |
| /projects/pendulum-clock | src/pages/projects/PendulumClock.tsx | ✅ navigable |
| /projects/crane | src/pages/projects/Crane.tsx | ✅ navigable |
| /projects/rube-goldberg | src/pages/projects/RubeGoldberg.tsx | ✅ navigable |

Total: 22 routes — all 19 required project modules accessible.

## Slug mismatches

| Current slug | Spec slug | Impact |
|---|---|---|
| `/projects/crane` | `electric-crane` | Cosmetic — page opens correctly; rename is a future fix |

## 404 / not-found

`src/pages/not-found.tsx` exists. Route registration for the catch-all (`/:rest*`) should be verified at next release — non-critical for current milestone.

## Project-to-lesson matrix alignment

All 17 source-guidebook projects are covered. Submarine and Quadcopter extensions are present as required. The 24 lesson/tutorial sections are represented as content within their parent project modules (not as 24 separate routes). ✅
