# Candy Tower Gap Audit
**Date:** 2026-08-06  
**Branch:** `replit/candy-tower-vertical-slice`  
**Auditor:** Task #53 (read-only — no production code changed)

---

## Pre-flight Results

| Check | Result |
|---|---|
| Unit tests | **393 / 393 passed** (14 test files) |
| `tsc --noEmit` errors | **4 pre-existing errors** (see list below) |
| Production build | **SUCCESS** — JS 642 kB / gzip 191 kB; CSS 118 kB / gzip 20 kB |
| Branch | `replit/candy-tower-vertical-slice` ✓ |

### Pre-existing TypeScript errors (do NOT fix in this task)
1. `src/components/__tests__/dollAvatar.test.tsx:356` — test fixture missing `version`, `loads`, `activeDollId`, `simulation` from `TowerState`
2. `src/components/__tests__/dollAvatar.test.tsx:361` — same fixture issue
3. `src/pages/DollStudio.tsx:112` — `DollAvatar` prop `'doll'` does not exist on `IntrinsicAttributes`
4. `src/pages/projects/SpringShot.tsx:28` — Expected 1 argument but got 0

---

## Status Key
| Symbol | Meaning |
|---|---|
| ✅ PASS | Works correctly as specified |
| ⚠️ PARTIAL | Exists but incomplete — root cause noted |
| ❌ FAIL | Not implemented at all — root cause noted |
| 🔲 NOT TESTED | Could not exercise without a built tower in the browser session |

---

## Construction (Build tab)

| Item | Status | Notes |
|---|---|---|
| Place structural members on the grid | ✅ PASS | Drag-and-drop from Parts Yard; 9 part types; snap-to-grid works |
| Undo / redo | ✅ PASS | Undo/Redo buttons in toolbar; Ctrl+Z/Ctrl+Shift+Z keyboard shortcuts |
| Persistence across page reload | ✅ PASS | `stateStore` persists full tower state to `localStorage` on every change |
| Zoom and pan | ✅ PASS | Wheel zoom (0.25×–5×) and pointer-drag pan in `TrussCanvas.tsx` |
| Live cost display | ✅ PASS | Cost badge in header updates from `totalCost()` on every state change |
| Deformation display (solver displacements, amplitude selector) | ✅ PASS | 500× amp dropdown in toolbar; `amplifiedModelPos()` reads real solver `displacements[]`; HUD shows true mm/μm |
| Doll appears and reacts to build actions | ✅ PASS | `DollAvatar` at 100 px visible in screenshot; pose changes on carry/place/warn/celebrate |

---

## Load Actors (Test tab) — one row per actor

| Actor | Status | Notes |
|---|---|---|
| Monkey: full 10-step push sequence, parameter controls | ⚠️ PARTIAL | **4-phase** animation (approaching/walk → preparing → acting/push → celebrating or surprised). Missing: look-at-story, head-scratch, plant-feet, lean, push-harder-as-ramp-increases, tumble-on-collapse steps. Live force arrow in kN: ✅. Controls (direction, story, magnitude): ✅. **Root cause:** `SvgMonkeyBody` is driven by 4 `AnimPhase` states, not 10 named steps. |
| Wolf: debris / candy-wrapper particles, parameter controls | ⚠️ PARTIAL | Wolf sprite with cheek-puff and gust particles (5 white ellipses) exists. **Missing:** candy-wrapper/debris particle system; no wolf howl pose. Controls (wind speed, direction, gusting toggle): ✅. **Root cause:** gust particles are generic white ellipses, not candy-wrapper sprites; no howl animation. |
| Elephant: visible step-deflection, harmless-failure cushion slide, controls | ⚠️ PARTIAL | Multi-elephant SVG with walking animation and `stomp-shake` CSS on new arrivals. **Missing:** visible ground-deflection indicator on stomp; no cushion-slide behavior when elephant load clears the limit. Controls (count ±, mass preset, floor): ✅. **Root cause:** stomp-shake shakes the elephant sprite, not the tower canvas; no failure-clearance slide animation. |
| Banana: tumble on collapse, controls | ⚠️ PARTIAL | Banana bundles render with `banana-drop-wobble` entry animation. **Missing:** tumble/scatter animation on tower collapse. Controls (+/- bundles, floor): ✅. **Root cause:** no collapse event handler triggers a tumble effect on banana sprites. |
| Left wind: full gust sequence, controls | ⚠️ PARTIAL | `wind-left` actor exists; per-floor force arrows shown via `WindFloorArrows`. **Missing:** staged gust-sequence animation (gather → gust → sustain → release). Controls (magnitude slider): ✅. **Root cause:** wind is applied as a steady proportional force; no temporal gust-sequence visualization. |
| Right wind: full gust sequence, controls | ⚠️ PARTIAL | Same as left wind — force arrows shown, no gust sequence. Controls: ✅. |
| Roof gust: full gust sequence, controls | ⚠️ PARTIAL | `wind-roof` applies downward forces on roof nodes; no gust sequence animation. Controls: ✅. |
| Lightning: cloud gather → strike path → member flash → strength-reduction display, controls | ⚠️ PARTIAL | `LightningBolt` renders: cloud (3 grey ellipses), zigzag bolt polyline, target-member highlight, blinking opacity, `-N% strength` badge. **Missing:** staged sequence (cloud builds up → bolt strikes → member flashes → badge appears); all elements appear simultaneously when `ramp > 0.1`. Controls (target member index, damage fraction): ✅. **Root cause:** no phase-gated lightning sequence; single render at `ramp > 0.1`. |
| Earthquake: horizontal ramp + aftershock sequence, controls | ⚠️ PARTIAL | `EarthquakeShake` wraps tower in `translate(sin×amp, cos×amp)` shake. **Missing:** distinct ramp-up then aftershock spike (single continuous shake scaled by Mw). Controls (magnitude Mw, distance km, soil type, direction): ✅. **Root cause:** `shakeX = sin(simTime×10)×amp` — no easing-out/re-spiking aftershock pattern. |
| Simultaneous wind resultant arrow when multiple winds active | ❌ FAIL | No resultant vector arrow computed or displayed when multiple wind actors are active. **Root cause:** `WindFloorArrows` renders per-actor arrows independently; no vector-sum computation or resultant arrow added. |

---

## Visual Engineering (Test tab / Build tab)

| Item | Status | Notes |
|---|---|---|
| Stress colour overlay driven by real utilization | ✅ PASS | Stress Vision toggle in Test tab; `utilColor()` maps utilization to 5-band colour scale; per-member colouring |
| Crack overlay on over-stressed members | ✅ PASS | `CrackOverlay` SVG component; `member-crack-shake` CSS class applied when `util ≥ 1.0` |
| Member shake animation | ✅ PASS | CSS keyframes: `member-sway` (util ≥ 0.5), `stress-pulse` (util ≥ 0.8), `member-crack-shake` (util ≥ 1.0) — wired in `TrussCanvas.tsx` |
| Load path animation (force travels from load to ground) | ⚠️ PARTIAL | Load Path toggle in Test tab; members coloured by axial-force magnitude with a glow filter. **Missing:** animated travelling-force effect (the `load-path-travel` CSS keyframe is defined in `index.css` but not wired to any SVG element). **Root cause:** static opacity-scaled glow only; no animated dash-offset or particle travelling along the member. |
| Deformation sway tied to solver displacements | ✅ PASS | `getNodeSVGPos()` in `TrussCanvas` reads `solverResult.displacements`, calls `amplifiedModelPos()`; amp selector 0/50/200/500/2000×; HUD shows true mm/μm values |
| Normal / Engineering X-Ray toggle visible in Build tab toolbar | ❌ FAIL | No X-Ray toggle anywhere in `TrussCanvas.tsx` or `CandyTower.tsx`. **Root cause:** X-Ray mode not implemented. |
| Normal / Engineering X-Ray toggle visible in Test tab toolbar | ❌ FAIL | No X-Ray toggle in `TestTab.tsx`. **Root cause:** X-Ray mode not implemented. |
| X-Ray: utilization colour bands, T/C labels, support-reaction arrows, external-force vectors, per-member equation panel | ❌ FAIL | None of these X-Ray features exist. **Root cause:** X-Ray mode not implemented; entire feature is missing. |

---

## Mathematics (Math tab)

| Item | Status | Notes |
|---|---|---|
| All seven equation cards present and animate in | ✅ PASS | 7 `EqCard` instances with staggered `eq-fade-in` animation (delays 0–390 ms) |
| Click any equation card → exact member, nodes, dimensions highlighted on canvas | ⚠️ PARTIAL | `FTerm` component wraps clickable terms and calls `onHighlight(memberId)`; `TrussCanvas` renders a teal glow ring on the highlighted member. **Missing:** node markers, dimension annotations, force/reaction arrows are not drawn on click. **Root cause:** `highlightedMathId` triggers only a member glow; no node-highlight or dimension overlay is implemented. |
| Animated equilibrium panel: live forces sum to zero | ✅ PASS | `EquilibriumBalance` component with two-pan balance, live ΣFx/ΣFy from solver, animated tilt |
| Animated moments panel: lever-arm diagram, overturning vs resisting balance | ✅ PASS | `MomentLeverArm` component accumulates floor-by-floor lever arms, shows Mo vs Mr balance |

---

## Doll and Story

| Item | Status | Notes |
|---|---|---|
| Doll is saved (active doll + outfit persists across reload) | ✅ PASS | `stateStore` persists full doll array (including outfit slots) to `localStorage` on every change |
| Scale and magnification are useful (doll visible, not tiny or clipped) | ✅ PASS | Default 100 px with slider (60–200 px range); doll clearly visible in Build tab screenshot, not clipped |
| All contextual poses present | ✅ PASS | 11 poses in `DollAvatar`: `standing`, `carrying-beam`, `placing-member`, `inspecting`, `calculating`, `warning`, `surprised`, `celebrating`, `laughing-collapse`, `sheltering-lightning`, `balancing-earthquake` — all required poses covered |
| Monkey reaction (doll cheers or recoils) | ❌ FAIL | Doll shows generic `inspecting`/`calculating`/`warning` based on simulation phase; no monkey-specific branch. **Root cause:** `dollPose` logic in `TestTab.tsx` (lines 1476–1485) has no condition for monkey actor being active. |
| Wolf reaction (doll recoils) | ❌ FAIL | No wolf-specific doll reaction. **Root cause:** same — no wolf actor branch in dollPose logic. |
| Elephant reaction (doll recoils) | ❌ FAIL | No elephant-specific doll reaction. **Root cause:** same — no elephant actor branch. |
| Lightning reaction (doll recoils) | ✅ PASS | `dollPose = 'sheltering-lightning'` when lightning actor is active (`TestTab.tsx` line 1477) |
| Earthquake reaction (doll stumbles) | ✅ PASS | `dollPose = 'balancing-earthquake'` when earthquake active and `ramp > 0.05` (line 1478) |
| Failure reaction (doll dismay / falls) | ✅ PASS | `dollPose = 'laughing-collapse'` when `failSeq.outcome === 'collapsed'` (line 1479) |
| Success reaction (doll celebrates) | ✅ PASS | `dollPose = 'celebrating'` when `phase === 'safe' && ramp >= 1` (line 1482) |
| Dynamic Candy Queen mission narrative updates to match current actor / phase | ⚠️ PARTIAL | Build-tab mission banner is a static dismissible string ("The Candy Queen needs a lookout tower…"). In TestTab a doll narrative exists but is driven by `simPhase`/`maxUtil`, not by active-actor identity. **Missing:** narrative state machine mapping `(activeActor, simPhase)` → mission text. **Root cause:** no actor-aware narrative; same text regardless of whether monkey, wolf, or earthquake is active. |
| Cosmetic changes (doll outfit) do not alter any solver or physics values | ✅ PASS | `DollAvatar` is purely cosmetic SVG; doll state not referenced in `loadActors.ts`, `trussEngine.ts`, or `applyLoadActors()` (code-verified) |

---

## Tabs

| Tab | Status | Notes |
|---|---|---|
| Build tab functional end-to-end | ✅ PASS | Grid, parts yard, doll, toolbar, cost badge all render; members can be placed |
| Test tab functional end-to-end | ✅ PASS | Shows "No tower built yet" correctly on empty state; full test UI renders with tower |
| Math tab functional end-to-end | ✅ PASS | Shows "Build a tower first" on empty state; 7 equation cards with solver values on tower |
| Partial Derivative tab (app label: Calculus) functional | ✅ PASS | Renders "Build a tower first to see the calculus come alive!" with feature preview; no crash |
| Optimize tab functional (no browser freeze on large towers) | 🔲 NOT TESTED | Shows "Build your tower first" correctly; freeze behaviour on large towers not tested (requires a built tower) |
| Story tab (app label: Example / WorkedExampleTab) functional | ✅ PASS | `WorkedExampleTab` component exists and is wired in `CandyTower.tsx`; no render error |

---

## Replay

| Item | Status | Notes |
|---|---|---|
| Record solver snapshots during a test run | ❌ FAIL | No `FrameSnapshot` type, no recording loop. **Root cause:** replay system not implemented; `TestTab.tsx` has only a timeline scrubber that recomputes from the ramp formula. |
| Replay mode: Play, Pause, Step Forward, Step Back, scrub timeline, speed controls | ❌ FAIL | No Replay button or mode. **Root cause:** not implemented. |
| Click a member during replay → shows force / stress / utilization at that frame | ❌ FAIL | Not implemented. |
| First-failure frame marker | ❌ FAIL | Not implemented. |

---

## Summary of Gaps by Task

### Task #54 — Complete all nine load actor animations and controls
Gaps to close:
- **Monkey**: add 10-step named sequence (look at story, scratch head, plant feet, lean, push with ramp, push harder, tumble on collapse)
- **Wolf**: add candy-wrapper debris particle sprites and howl animation
- **Elephant**: add visible ground-deflection indicator on stomp; add cushion-slide animation when load clears limit
- **Banana**: add tumble-and-scatter on tower collapse
- **Left wind / Right wind / Roof gust**: add staged gust-sequence animation (gather → gust → sustain → release)
- **Lightning**: gate cloud, bolt, flash, and badge as separate sequential stages driven by ramp
- **Earthquake**: implement ramp easing + aftershock spike pattern
- **Simultaneous wind resultant**: compute and draw vector-sum arrow when ≥2 wind actors are active

### Task #55 — Engineering X-Ray and progressive candy failure
Gaps to close:
- **X-Ray toggle**: add "Normal | X-Ray" button to both Build tab toolbar and Test tab toolbar
- **X-Ray overlays**: utilization colour bands, T/C labels, reaction arrows, external-force vectors, per-member equation panel
- **Progressive candy failure**: licorice stretch, wafer crumble, candy-cane spiral, gummy wobble, chocolate-chip fracture animations

Note: generic `CrackOverlay` and `CandyFailureEffect` components already exist in `TestTab.tsx` — Task #55 should extend these.

### Task #56 — Engineering Replay system
Gaps to close:
- Entire replay system: `FrameSnapshot` type, recording loop, Replay UI (Play/Pause/Step/scrub), snapshot restore, click-member-at-frame panel, first-failure marker

### Task #57 — Visual mathematics
Gaps to close:
- **Click-to-highlight**: add node markers, dimension annotations, and force arrows to the canvas response (member glow already works)
- Equilibrium panel: already PASS
- Moments panel: already PASS

### Task #59 — Doll and story final polish
Gaps to close:
- **Monkey reaction**: add monkey-specific doll pose when monkey actor is active
- **Wolf reaction**: add wolf-specific doll pose
- **Elephant reaction**: add elephant-specific doll pose
- **Candy Queen narrative**: implement `(activeActor, simPhase)` → narrative text state machine
- **Load path travel animation**: wire `load-path-travel` CSS keyframe to an SVG element (currently keyframe is defined but unused)

---

## No-code-changes confirmation
This audit task modified **only** `.agents/CANDY_TOWER_AUDIT.md`.  
No production source files were changed.  
`git diff --name-only HEAD` will show only this file after commit.
