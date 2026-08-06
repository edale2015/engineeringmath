# ENGINEERING KINGDOM — MASTER DESIGN DOCUMENT

> **Last updated:** Sprint 42 (2026-08-06)  
> **Branch:** `replit/candy-tower-vertical-slice`  
> **Status:** Candy Tower vertical slice — active development

---

## 1. VISION

Engineering Kingdom is a children's engineering game where players build, test, and understand structures through hands-on simulation and storytelling.

**Core promise:** A six-year-old picks it up, builds something, watches it get tested, sees equations that match what just happened, and asks to play again.

**Design principle:** Every visual, every animation, every equation must serve one child's "aha" moment.

---

## 2. WORLDS & PROJECTS

### Structures World
| Project | Status | Tagline |
|---------|--------|---------|
| 🍬 Candy Tower | **Active — vertical slice** | Build a tower that survives the monkey and the wolf |
| 🌉 Beam Bridge | Planned | Design bridges that hold walking elephants |
| 🌁 Suspension Bridge | Planned | Cable bridges for animal parades and earthquakes |
| 🎯 Spring Shot | Stub | Candy projectile catapult |

### Water World (Planned)
| Project | Status |
|---------|--------|
| 🚢 Boat | Planned |
| 💧 Hydraulic Arm | Planned |

### Air World (Planned)
| Project | Status |
|---------|--------|
| ✈️ Airplane | Planned |

---

## 3. CANDY TOWER — DETAILED DESIGN

### 3.1 Tabs

| Tab | Purpose | Key Features |
|-----|---------|-------------|
| **Build** | Drag-and-drop tower construction | LEGO-style candy pieces, SVG canvas, solver feedback |
| **Test** | Animate load actors against the tower | Monkey, wolf, elephant, bananas, lightning, earthquake |
| **Math** | Show the equations behind the forces | 7 animated equation cards with live values |
| **Example** | Step-by-step worked example | Pythagorean demo with a real tower |
| **Calculus** | Partial derivatives of safety factor | ∂SF/∂A, ∂SF/∂L etc. |
| **Optimize** | Find lightest design that passes | Cost minimization challenge |

### 3.2 Materials

| Material | Emoji | Color | Use |
|----------|-------|-------|-----|
| Candy Cane | 🍬 | `#FF6B9D` | Columns, braces |
| Chocolate Bar | 🍫 | `#7B4F2A` | Beams, floors |
| Marshmallow | 🍡 | `#FFF5E4` | Joints (node-only) |
| Gummy Bear | 🐻 | `#FF9F1C` | Premium material |
| Wafer Stick | 🧇 | `#F5DEB3` | Lightweight |
| Licorice | 🖤 | `#2D1B4E` | Heavy-duty |

### 3.3 Load Actors

| Actor | Kind | What it does |
|-------|------|-------------|
| 🐒 Monkey | Horizontal push | Walks in, pushes the tower sideways |
| 🐺 Wolf | Wind/horizontal | Inhales, puffs cheeks, blows gust |
| 🐘 Elephant | Vertical load | Walks on, stomps the roof |
| 🍌 Bananas | Vertical load | Drops bunches on the floor |
| ⚡ Lightning | Point impulse | Strikes the tallest node |
| 🌊 Earthquake | Horizontal oscillation | Ground shakes the whole structure |

### 3.4 Engineer Doll — Companion System

**11 canonical poses:**
1. `standing` — upright at rest
2. `carrying-beam` — arms out, holding a bar (during drag)
3. `placing-member` — lean forward, right hand extended (on drop)
4. `inspecting` — chin-scratch, thought bubble (empty/idle canvas)
5. `calculating` — left arm raised, chalk squiggle (SF 1–1.5)
6. `warning` — both arms raised, !! above head (SF < 1 or unstable)
7. `surprised` — arms wide, shock lines (mechanism detected)
8. `celebrating` — arms high, stars (SF ≥ 1.5)
9. `laughing-collapse` — bent forward, tears (full collapse)
10. `sheltering-lightning` — arms tented, crouched
11. `balancing-earthquake` — arms horizontal, ground waves

**Walk system (Build tab):**
- CSS `right%` transition (0.8s cubic-bezier) drives horizontal walk
- 8 distinct positions mapped to poses
- `doll-walk-bob` CSS animation while carrying/placing
- `doll-idle-sway` while standing/inspecting

**Story narrative:**
- Mission banner switches from mission text → doll speech when she has something to say
- Doll names the specific failing member kind: *"That column is cracking!"*
- Speech uses the doll's saved name from Doll Studio

**Doll cosmetics (Doll Studio):**
- Skin tone, hair style + color, shirt, pants, shoes, hat, glasses, facial hair, skirt/dress, backpack, pet, tool

### 3.5 Solver

- **Method:** Direct stiffness method (finite element, pin-jointed truss)
- **Failure modes:** Tensile yielding, Euler buckling (compressive)
- **Outputs:** Per-member force, utilization, safety factor; global SF = min(per-member SF)
- **Wind load:** Distributed to nodes proportional to height
- **Key file:** `src/lib/engines/trussEngine.ts`

### 3.6 Stress Visualization System (Sprint 42)

| Utilization | Color overlay | Animation | Crack overlay |
|------------|---------------|-----------|---------------|
| < 0.5 | None | None | None |
| 0.5–0.8 | Yellow `#FFBE0B` @ 16% | `member-sway` (2.8s gentle skew) | None |
| 0.8–1.0 | Orange `#FF6B35` @ 32% | `stress-pulse` (0.9s breathe) | None |
| ≥ 1.0 | Red `#E63946` @ 48% | `member-crack-shake` (0.38s vibrate) | White zigzag |

CSS transitions: `fill 0.5s ease, opacity 0.5s ease` on the overlay rect.

---

## 4. ANIMATIONS CATALOGUE

### CSS Keyframes (index.css)

| Class | Duration | Purpose |
|-------|----------|---------|
| `candy-member-pop` | 0.28s | Pop-in when a piece is placed |
| `candy-shine` | 0.4s | Shine sweep after placement |
| `candy-snap-glow` | 0.7s ∞ | Pulsing snap-target ring during drag |
| `doll-idle-sway` | 3s ∞ | Doll sways gently at rest |
| `doll-walk-bob` | 0.42s ∞ | Doll bobs while walking/carrying |
| `banana-drop-in` | 0.42s | Banana bunch drops with bounce |
| `banana-wobble` | 1.9s ∞ | Continuous gentle wobble after landing |
| `banana-drop-wobble` | combo | Drop-in → wobble chained |
| `stomp-shake` | 0.22s | Ground shake when new elephant lands |
| `wolf-cheek-puff` | 0.9s ∞ | Wolf cheeks inflate while blowing |
| `monkey-celebrate` | 0.72s ∞ | Monkey bounces when tower falls |
| `member-sway` | 2.8s ∞ | Yellow-zone member sways |
| `stress-pulse` | 0.9s ∞ | Orange-zone member breathes |
| `member-crack-shake` | 0.38s ∞ | Red-zone member vibrates |
| `force-pulse` | 1.1s ∞ | Force arrows pulse to draw the eye |
| `marshmallow-squish` | 1.3s ∞ | Joints squish under load |
| `eq-fade-in` | 0.45s | Equation cards stagger-fade in |
| `load-path-travel` | 1.2s ∞ | Load path dashed line travels |

---

## 5. EQUATIONS TAUGHT

| Card | Formula | What children learn |
|------|---------|-------------------|
| 📐 Pythagorean Theorem | c² = x² + y² | Why diagonals are longer than horizontals |
| ↗️ Force Components | Fx = Fd·x/c | How force splits into directions |
| 💪 Stress | σ = F/A | More area = less stress |
| 🏛️ Euler Buckling | Pcr = π²EI/L² | Long columns buckle before they yield |
| ⚖️ Equilibrium X | ΣFx = 0 | Forces must balance horizontally |
| ⚖️ Equilibrium Y | ΣFy = 0 | Forces must balance vertically |
| 🌀 Overturning Moment | M_o = F·H | Tall towers tip more easily |

---

## 6. UNLOCKABLES (Planned)

- Materials: unlock Gummy Bear, Wafer Stick, Licorice by building designs that pass SF thresholds
- Doll cosmetics: earned by completing challenges
- Challenge badges: e.g. "Survived 6 elephants on $50 budget"
- Instant Replay: scrub through failure sequence, click member to see governing equation

---

## 7. PLANNED FEATURES (Backlog)

| Feature | Priority | Notes |
|---------|----------|-------|
| Structural deformation sway | High | Exaggerated node displacement in Build tab |
| Progressive failure stages | High | Green→Yellow→Orange→Red→Crack→Buckle→Snap→Collapse |
| Load path visualization | High | Animated glow travels from load to foundation |
| Engineering X-Ray mode | High | Toggle showing force flow, member labels, equations |
| Pythagorean animation | Medium | Unit blocks fill squares, flow into hypotenuse |
| Vector animation | Medium | Fd splits into Fx, Fy with moving arrows |
| Weather environment | Medium | Rain, dark clouds, wind categories, snow |
| Instant replay | High | After test: scrub timeline, click failed member |
| Cost optimization game | Medium | "Save 12 beams while holding 6 elephants" |
| Sound effects | Medium | Snap on place, crack on failure, celebration |
| Story narrative | Medium | Candy Queen storyline across challenges |
| Animated monkey full sequence | Medium | Walk→look→scratch→lean→push→celebrate/shocked |
| Animated wolf full sequence | Medium | Walk→inhale→puff→gust→debris flying |
| Doll walking legs animation | Low | Leg alternation CSS (see Task backlog) |

---

## 8. TECHNICAL ARCHITECTURE

```
artifacts/engineering-kingdom/
├── src/
│   ├── pages/
│   │   ├── projects/
│   │   │   └── CandyTower.tsx      # Main page: state lifting, tab wiring
│   ├── components/
│   │   ├── TrussCanvas.tsx          # Build tab: SVG canvas, member rendering, doll
│   │   ├── TestTab.tsx              # Test tab: actors, simulation, stress vision
│   │   ├── MathTab.tsx              # Math tab: 7 animated equation cards
│   │   ├── WorkedExampleTab.tsx     # Worked example tab
│   │   ├── CalculusTab.tsx          # Partial derivative tab
│   │   ├── OptimizeTab.tsx          # Optimization challenge tab
│   │   ├── DollAvatar.tsx           # SVG doll renderer: 11 poses, cosmetics
│   │   ├── ForceArrow.tsx           # Reusable SVG force arrow with pulse
│   │   ├── ProjectShell.tsx         # Tab shell, header, safety-factor badge
│   ├── lib/
│   │   ├── engines/
│   │   │   ├── trussEngine.ts       # FEM solver (direct stiffness)
│   │   │   ├── trussHelpers.ts      # Geometry, cost, snap helpers
│   │   │   ├── towerModel.ts        # TypeScript types
│   │   │   └── loadActors.ts        # Actor load computation
│   │   ├── hooks/
│   │   │   └── useTowerState.ts     # Tower state management + undo/redo
│   │   └── stateStore.ts            # App-wide state (dolls, preferences)
│   └── index.css                    # All CSS animations + Tailwind
```

### State flow
```
CandyTower.tsx
  ├── windForce (lifted to parent)
  ├── solverResult (computed eagerly on every state/wind change)
  │   └── passed to: MathTab, WorkedExampleTab, CalculusTab, OptimizeTab
  └── towerHook (useTowerState)
      └── passed to: TrussCanvas (owns the SVG canvas + Build tab doll)
```

---

## 9. ACCEPTANCE TESTS (Definition of Done per Sprint)

### Candy Tower must:
- [ ] A 6-year-old picks it up and builds something without being told how
- [ ] A tower that fails is visibly different from one that is safe (colors, animation, doll reaction)
- [ ] The force arrows and equations update in real time as the design changes
- [ ] The doll reacts to every meaningful event with a pose + speech bubble
- [ ] All 383 unit tests pass
- [ ] No TypeScript errors (beyond pre-existing stubs in DollStudio, SpringShot, dollAvatar.test)
- [ ] Production build succeeds
- [ ] After every test, a six-year-old wants to keep playing for another 20 minutes

---

## 10. SPRINT LOG

| Sprint | Focus | Key Deliverables |
|--------|-------|-----------------|
| 27 | DollAvatar | 11 canonical poses, full cosmetic-slot coverage |
| 40 | Animated actors | MonkeySprite, WolfSprite, ElephantEntry, BananaStack with CSS animations |
| 41 | Engineer doll companion | Walk system, 11-pose cascade, story narrative, magnify slider |
| 42 | Make tower alive | Stress overlays, crack indicators, member-shake animations, banana wobble, force pulse, marshmallow squish, equation fade-in |

---

*This document is the single source of truth for Engineering Kingdom design decisions. Update it every sprint before closing.*
