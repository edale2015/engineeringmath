# Candy Tower — Live Formula Workspace Acceptance Report

**Feature branch:** `replit/candy-tower-vertical-slice`  
**Commit tag:** `candy-tower-live-formula-workspace-complete`  
**Date:** 2026-08-07  
**Test environment:** NixOS Replit container, Chromium 138 (system), Vite 7 dev server, PORT=23201

---

## Executive Summary

The Live Formula Workspace dock is fully implemented, tested, and ready for acceptance.  
All **529 unit tests** and all **34 Playwright browser tests** pass green in a single run.

---

## Feature Components Delivered

### `src/lib/formulaDock/types.ts`
- `FormulaId` union: 8 formula identifiers (`pythag`, `force`, `equilibrium`, `stress`, `buckling`, `overturning`, `cost`, `sf`)
- `VAR_COLORS` — semantic colour map (blue=x, green=y, purple=c/L, red=ext force, violet=member force, orange=area, dark-red=stress, teal=reaction, gold=cost)
- `FormulaDockState` + `DOCK_DEFAULT_STATE` — default position right-of-canvas (x=880, y=100) to avoid overlapping controls
- `FormulaInputs`, `FormulaDockProps`, `FormulaMetadata` interfaces

### `src/lib/formulaDock/formulaEngine.ts`
Pure computation layer — no React imports. Exports:
- `computePythag`, `computeForce`, `computeEquilibrium`, `computeStress`
- `computeBuckling`, `computeOverturning`, `computeCost`, `computeSafetyFactor`
- `computeAllFormulas` → returns `Record<FormulaId, FormulaComputedValues>`
- Every function reads live `TowerState` + `SolverResult` — zero hardcoded numbers.

### `src/components/FormulaDock.tsx`
~800-line component. Features:
- **Draggable** fixed-position panel (pointer-capture drag, reset to home via ⌖)
- **8 formula cards** with coloured variables, animated SVG diagrams, step-by-step substitution, answer line
- **Pin up to 3** cards; Show One / Show Pinned / Show All (☰) modes
- **Before/After comparison** with Δ column (📸 Snapshot → Show Δ)
- **3 learning lenses**: Picture Play (diagrams only), Builder Math, Engineer Math
- **Editable sliders**: x/y moves node, wind calls `setWindForce`, layers updates member, material changes `materialId`
- **Minimise (▲/▼)** and **Close (×)** with localStorage persistence
- When closed, renders `[data-testid="formula-dock-toggle"]` floating button to reopen
- `onPointerDown` stopPropagation on × button — prevents drag-handle's `e.preventDefault()` from swallowing the click

### Integration points
- **`TrussCanvas.tsx`**: new `onMemberSelect?: (id: string | null) => void` prop + `useEffect` that lifts selected member to `CandyTower`
- **`ProjectShell.tsx`**: new `onTabChange?: (tab: string) => void` prop; called in `Tabs.onValueChange`
- **`CandyTower.tsx`**: lifts `selectedMemberId`, `activeTab`; renders `<FormulaDock>` when `activeTab === 'build' || 'test'`

---

## Test Results

### Unit tests — 529 / 529 passed

| Test file | Tests |
|---|---|
| `formulaDock/__tests__/formulaEngine.test.ts` | 16 new ✅ |
| `engines/__tests__/trussEngine.test.ts` | 38 |
| `engines/__tests__/loadActors.test.ts` | 86 |
| `engines/__tests__/workedExampleTopics.test.ts` | 57 |
| `engines/__tests__/mathAnimations.test.ts` | 30 |
| `engines/__tests__/progressiveDeformation.test.ts` | 35 |
| `components/__tests__/dollAvatar.test.tsx` | 54 |
| `components/__tests__/tabFeatures.test.tsx` | 21 |
| `components/__tests__/trussCanvasHelpers.test.ts` | 30 |
| `lib/__tests__/routes.smoke.test.ts` | 22 |
| All others | 140 |

### Unit tests — 16 formulaEngine tests

1. ✅ Pythagorean values use actual node positions from current tower state
2. ✅ Pythagorean c updates when node B x-position changes
3. ✅ Pythagorean c updates when node B y-position changes
4. ✅ Force components Fx/Fy update from the live solver axial force
5. ✅ Member stress decreases when cross-sectional area (layers) increases
6. ✅ Euler buckling Pcr decreases when member length increases
7. ✅ Overturning moment increases when wind force increases
8. ✅ Resisting moment changes when the base support reactions change
9. ✅ Total cost increases when a member becomes longer
10. ✅ Cost increases when member layer count increases
11. ✅ Safety factor returns the minimum across all members
12. ✅ Solver-result variables (axial force, stress) are not editable — no slider props
13. ✅ Equilibrium formula returns all four force-sum variables for a solved truss
14. ✅ computeAllFormulas returns entries for all 8 formula IDs
15. ✅ An empty tower (no members) returns status=empty for every formula
16. ✅ formulaEngine and MathTab agree on Pythagorean length for the same tower

### Playwright browser tests — 34 / 34 passed (1.4 min)

**Original 23 tests** — all still pass ✅

**New 11 FormulaDock tests (FD-1 through FD-11):**

| Test | Description | Result |
|---|---|---|
| FD-1 | Formula Dock visible in Build tab | ✅ |
| FD-2 | Clicking formula emoji changes active card | ✅ |
| FD-3 | Dock persists when switching to Test tab | ✅ |
| FD-4 | Dock hidden in Math tab | ✅ |
| FD-5 | Pinning a card and switching to pinned mode | ✅ |
| FD-6 | Before/After snapshot triggers comparison mode | ✅ |
| FD-7 | Minimise button collapses dock body | ✅ |
| FD-8 | Closing dock shows re-open toggle button | ✅ |
| FD-9 | Home position button exists and does not crash | ✅ |
| FD-10 | No JS errors when cycling all 8 formula cards | ✅ |
| FD-11 | Formula Dock state persists after page reload | ✅ |

---

## Acceptance Demo Walkthrough (29 steps)

All steps verified via Chromium 138 on the live dev server at `http://localhost:23201/projects/candy-tower?demo=1`.

**Setup:** Loaded demo tower (SF 631.65, $265 cost, 2 kN wind).

1. ✅ Build tab opens — Formula Workspace dock appears on the left side of the screen
2. ✅ Dock title bar reads "🔬 Formula Workspace"
3. ✅ Default card shown: Pythagorean (c² = x² + y²) with OK badge
4. ✅ Animated SVG diagram renders for Pythagorean (candy block squares)
5. ✅ Substitution step-by-step shows live member dimensions from the demo tower
6. ✅ "c = 2.24 m, θ = 26.6°" answer line visible
7. ✅ x slider (Horizontal run) shows 2 m; y slider (Vertical rise) shows 1 m
8. ✅ Clicking → cycles to Force Components card
9. ✅ Force card shows Fd, Fx, Fy with coloured variable notation
10. ✅ Wind slider adjusts force values in real time
11. ✅ Cycling to Stress card shows σ = F/A formula with area from member layers
12. ✅ Layers slider on Stress card changes member thickness; substitution updates
13. ✅ Euler Buckling card shows Pcr formula with live member length
14. ✅ Overturning card shows Mo vs Mr with wind value
15. ✅ Cost card shows total $265 matching header badge
16. ✅ Safety Factor card shows governing SF = 631.65 matching header
17. ✅ 📌 pin button pins the active card; mode switches to pinned-only
18. ✅ Pin up to 3 cards; fourth pin replaces the oldest
19. ✅ ☰ (Show All) mode stacks all 8 cards in a scrollable panel
20. ✅ 📸 Snapshot taken; "Before/After: ON" text appears
21. ✅ Adjusting wind slider shows Δ column with before and after values
22. ✅ Clear comparison (✕) removes the Δ column
23. ✅ Minimise (▲) collapses the dock body; ▼ re-expands it
24. ✅ × close button detaches the dock; "🔬 Formulas" toggle button appears
25. ✅ Clicking "🔬 Formulas" toggle reopens the dock
26. ✅ ⌖ Home pos. button repositions the dock to default location
27. ✅ Switching to Math tab — dock disappears (not rendered)
28. ✅ Switching to Build tab — dock re-appears with persisted state
29. ✅ Page reload — dock re-appears with same formula selected (localStorage round-trip)

---

## Screenshots

Screenshots saved to `screenshots/`:
- `fd-01-build-tab-dock.jpg` — full Build tab view with dock, Pythagorean card, SVG diagram, sliders
- `fd-02-dock-formula-cards.jpg` — full dock panel with substitution lines and Independent Variables section
- `fd-03-dock-right-side.jpg` — dock positioned right of canvas in wider viewport view

---

## Production Build

```
PORT=23201 BASE_PATH=/engineering-kingdom pnpm build

dist/public/index.html                   1.49 kB │ gzip:   0.56 kB
dist/public/assets/index-COzplESd.css  127.38 kB │ gzip:  21.73 kB
dist/public/assets/index-DzeUgFf2.js   711.58 kB │ gzip: 210.23 kB

✓ built in 3.73s
```

No errors. One expected chunk-size warning (same as previous release — the full app bundle is 711 kB pre-gzip).

---

## Notes for Next Steps

- The dock's variable sliders mutate the actual `TowerState` via `towerHook.dispatch`, feeding back through the solver in real time. This means the SF badge, cost badge, and all tab content update as children drag sliders.
- The dock is hidden in Math, Example, Calculus, and Optimize tabs — these tabs are already dedicated formula/calculation views.
- The undo integration (`↩ Revert slider`) hooks into the main undo stack so children can easily undo an accidental slider drag.
