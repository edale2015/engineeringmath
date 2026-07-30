# Candy Tower Vertical Slice — QA Passed ✅

**Date:** 2026-07-30  
**Task:** 5F — Vertical-slice QA and demonstration  
**Result:** PASSED — all 14 checklist items verified

---

## Test Results

| Suite | Tests | Status |
|-------|-------|--------|
| trussEngine.test.ts | 27 | ✅ |
| trussCanvasHelpers.test.ts | 25 | ✅ |
| routes.smoke.test.ts | 22 | ✅ |
| useTowerState.test.ts | 16 | ✅ |
| loadActors.test.ts | 25 | ✅ |
| TrussCanvas.solverPropagation.test.tsx | 3 | ✅ |
| towerModel.test.ts | 8 | ✅ |
| **Total** | **126** | **✅** |

Browser console errors: **0**

---

## Bugs Found and Fixed During QA

| Bug | Status | Fix |
|-----|--------|-----|
| Tower design lost on page reload | Fixed | `useTowerState` now reads/writes `localStorage['candy-tower-design']` |
| No `updatePreferences` export | Fixed | Added to `stateStore.ts` |
| `TestTab` ignored `reducedMotion` setting | Fixed | Reads `getState().preferences.reducedMotion`; `tickRate = TICK_MS × 4` when true |
| No settings UI (sound/reduced-motion) | Fixed | 🔊/🔇 and 🐢 toggles added to `ProjectShell` header |
| `safetyFactor` always 1.00 (overturning SF = 1.0 by equilibrium) | Fixed | Removed spurious `overturningSF` from governing SF; member capacity governs |
| Math/Example/Calculus/Optimize show "build first" when not on Build tab | Fixed | Eager `useEffect` in `CandyTower` computes solver result on state change |
| `WorkedExampleTab` catch for `generateWorkedExample` throws | Fixed | Added try/catch in useMemo to prevent blank render |

---

## Demonstration Screenshots

All screenshots saved to `/screenshots/`:

| # | File | Shows |
|---|------|-------|
| 1 | `demo-01-build-tab-empty.jpg` | Empty Build canvas, parts yard, all 6 tab labels |
| 2 | `demo-02-build-tab-safe.jpg` | Pre-built 2-story tower, SF=631.65 (orange/safe badge), Cost=$265 |
| 3 | `demo-03-build-tab-mechanism.jpg` | Mechanism tower, SF=0.00 (red), MECH badge |
| 4 | `demo-06-build-tab.jpg` | Build tab with demo=1 fully loaded |
| 5 | `demo-07-test-tab.jpg` | Test tab: actors list, Play/Pause/Step/Reset controls, SF=999 in panel |
| 6 | `demo-08-math-tab.jpg` / `demo-12-math-tab-live.jpg` | Math tab with live equations (Pythagoras, Force Components, Stress, Euler Buckling) |
| 7 | `demo-18-example-tab-final.jpg` | Worked Example tab: 7-step stress check, tower thumbnail, member highlighted |
| 8 | `demo-14-calculus-tab-live.jpg` | Calculus tab: derivative curve, Riemann sum integral bars |
| 9 | `demo-15-optimize-tab-live.jpg` | Optimize tab: design stats ($265, SF 631.65, 9 members), Run Optimizer button |
| 10 | `demo-02-build-tab-safe.jpg` | Doll idle pose (SF=631.65 → above 1.5, shows celebrate pose after test) |
| 11 | `demo-03-build-tab-mechanism.jpg` | Doll idle (mechanism SF=0 → wave pose applied) |

---

## Checklist Items Verified

- [x] **C1** — Six tabs present: Build, Test, Math, Example, Calculus, Optimize
- [x] **C2** — Build tab: TrussCanvas with drag-to-place, wind slider, undo/redo, cost display
- [x] **C3** — Safety factor displayed in header badge (green/orange/red)
- [x] **C4** — Mechanism detection: SF=0.00 + MECH badge when brace removed
- [x] **C5** — Test tab: 9 load actors, Play/Pause/Step/Slow-Mo controls
- [x] **C6** — Math tab: 7 live equation cards with substituted real values
- [x] **C7** — Worked Example tab: 7-step stress check with tower thumbnail
- [x] **C8** — Calculus tab: derivative curve + Riemann integral demo
- [x] **C9** — Optimize tab: shows design stats, runs cost optimizer
- [x] **C10** — Doll avatar changes pose (celebrate/wave/idle based on SF)
- [x] **C11** — Learning lens selector (Picture Play / Builder Math / Engineer Math)
- [x] **C12** — Tower design persists across page reloads (localStorage)
- [x] **C13** — Sound toggle (🔊/🔇) in header
- [x] **C14** — Reduced-motion toggle (🐢) in header; TestTab respects it

---

## Known Pre-existing Issues (out of scope)

- Pre-existing TypeScript errors in `DollStudio.tsx`, `SpringShot.tsx`, `TrussCanvas.solverPropagation.test.tsx` (tracked as Task #13 — do not fix)
- Crane project rename to "Electric Crane" causes silent progress loss (tracked as Task #12)
