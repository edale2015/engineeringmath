# Engineering Kingdom Version 2.0
## Developer-Ready Implementation Specification

**Document version:** 2.0-draft-1  
**Baseline application:** `engineering-kingdom-structural-sandbox-v1.1.zip`  
**Primary implementation environment:** Replit Agent in the imported Replit App  
**Optional secondary implementation/review environment:** OpenAI Codex connected to the same GitHub repository on a separate branch  
**Audience:** Replit Agent, software engineers, coding agents, QA reviewers, educational-content reviewers

---

## 1. Executive decision: who writes what

### Product and engineering specification
The specification is authored outside the coding environment by the product owner and ChatGPT Pro. It defines:

- educational goals;
- project scope;
- physics and mathematics models;
- child-safe animation requirements;
- user flows;
- data contracts;
- acceptance criteria;
- testing requirements;
- milestone order.

Replit Agent should **not invent or silently rewrite the product specification**. It may propose implementation details or identify conflicts, but it must record those questions before changing requirements.

### Code implementation
Replit Agent is the recommended **primary code-writing executor** because the application is already intended to run and be tested in Replit. Agent should:

- inspect the imported repository;
- implement one approved milestone at a time;
- run unit and browser tests;
- create a checkpoint after each passing milestone;
- present a concise change report and remaining risks.

### Codex
Codex is optional. It is best used for:

- a complex isolated refactor;
- test generation;
- a separate feature branch;
- code review and bug hunting;
- performance or security review;
- parallel work on files that Replit Agent is not modifying.

**Do not let Replit Agent and Codex edit the same branch or the same files concurrently.** Use GitHub branches and pull requests if both are used.

---

## 2. Current baseline

The current application is a dependency-light browser application with:

- vanilla HTML, CSS, and JavaScript ES modules;
- a small Node static server;
- hash-based navigation;
- browser `localStorage` for dolls, progress, learned equations, and selected equations;
- dedicated custom modules for Spring Shot, Candy Tower, and Suspension Bridge;
- a generic Project Lab driven by project configurations for most remaining projects;
- a project catalog covering all 17 guidebook projects plus Submarine and Quadcopter extensions;
- a Living Equation Notebook;
- three saved dressable SVG dolls;
- an Extreme Structures Lab;
- Node-based calculation/content tests.

### Preserve the working baseline

Version 2 must be an **incremental refactor**, not a full rewrite. Do not migrate to React, a game framework, or a different backend in the first Version 2 milestones. The current architecture is small enough to evolve safely, and a framework rewrite would delay the educational features.

### Baseline engineering loop already present

The structural modules already follow this loop:

1. requirements are imposed;
2. the child creates a load path;
3. the simulator calculates reactions, forces, stress, deflection, overturning, and stability;
4. the design is tested;
5. the child redesigns;
6. the safe design is optimized for material and cost.

Version 2 generalizes this loop to **every project**.

---

## 3. Version 2 product goal

Create a coherent animated engineering world in which every project allows the learner to:

1. **Build** by adding, deleting, moving, resizing, or changing parts.
2. **Load** the design with visible animated external forces or payloads.
3. **Test** until a measurable failure threshold is reached.
4. **Understand** the live equations and force/energy paths.
5. **Redesign** to survive a harder requirement.
6. **Optimize** for cost, mass, material, energy, or efficiency.
7. **Compete** against a computer reference design without making the reference unbeatable.
8. **Learn calculus** by seeing tiny changes, accumulated quantities, and one-variable-at-a-time sensitivity.
9. **Use a dressable engineer doll** inside the world, not only in the wardrobe screen.

---

## 4. Non-negotiable product rules

1. Every numeric control must visibly change at least one graphic, equation substitution, and result.
2. No placeholder ZIPs, empty audio files, “coming soon” canvases, or fake modules.
3. All 19 projects must remain accessible from the Kingdom map.
4. Physics models must be deterministic, unit-tested, and explicitly labeled as simplified educational models.
5. Failure must identify the first failing part or requirement whenever the model can determine it.
6. External loads must be animated and numerically represented.
7. Projectiles and hazards must be child-safe fantasy objects. Do not depict harm to real animals. Use plush animals, candy creatures, foam toys, banana bundles, or fantasy characters.
8. The app must work on a Chromebook and tablet without requiring local installation.
9. Core play must work without a cloud database or API key.
10. No personally identifying child data. Doll and progress data remain local unless a later, separately approved account system is added.
11. Use three learning lenses:
    - **Picture Play** for age approximately 3;
    - **Builder Math** for ages approximately 6–7;
    - **Engineer Math** for formulas, units, calculus, and optimization.
12. Avoid a framework rewrite during Milestones 0–4.

---

## 5. Target repository architecture

Add shared engines around the existing modules. Preserve existing imports until each module is migrated and tested.

```text
/
├── app.js
├── index.html
├── styles.css
├── server.mjs
├── package.json
├── replit.md
├── AGENTS.md
├── docs/
│   ├── IMPLEMENTATION_SPEC_V2.md
│   ├── ACCEPTANCE_TESTS_V2.md
│   ├── PROJECT_MODEL_BOUNDARIES.md
│   └── PROJECT_MIGRATION_STATUS.md
├── engines/
│   ├── animationEngine.js
│   ├── stateStore.js
│   ├── eventBus.js
│   ├── loadEngine.js
│   ├── environmentEngine.js
│   ├── memberGraph.js
│   ├── failureEngine.js
│   ├── costEngine.js
│   ├── optimizationEngine.js
│   ├── calculusEngine.js
│   ├── equationEngine.js
│   ├── audioSpeechEngine.js
│   └── avatarEngine.js
├── renderers/
│   ├── canvasPrimitives.js
│   ├── forceArrows.js
│   ├── weatherRenderer.js
│   ├── loadActorRenderer.js
│   ├── failureRenderer.js
│   ├── avatarRenderer.js
│   └── equationAnimationRenderer.js
├── components/
│   ├── projectShell.js
│   ├── buildPalette.js
│   ├── memberInspector.js
│   ├── loadPalette.js
│   ├── testTimeline.js
│   ├── formulaPanel.js
│   ├── workedExamplePanel.js
│   ├── calculusPanel.js
│   └── optimizationPanel.js
├── data/
│   ├── equationLibrary.js
│   ├── wardrobeCatalog.js
│   ├── loadActorCatalog.js
│   ├── environmentPresets.js
│   ├── materialCatalog.js
│   └── projectDefinitions/
│       ├── springShot.js
│       ├── candyTower.js
│       ├── beamBridge.js
│       ├── suspensionBridge.js
│       └── ...all remaining projects
├── modules/
│   ├── springShot.js
│   ├── candyTower.js
│   ├── suspensionBridge.js
│   ├── projectLab.js
│   └── ...existing modules during migration
├── workers/
│   └── optimizerWorker.js
├── views/
│   ├── coreViews.js
│   └── equationViews.js
└── scripts/
    ├── physics.test.mjs
    ├── engines.test.mjs
    ├── projectModels.test.mjs
    ├── invariants.test.mjs
    ├── content.test.mjs
    └── browser-smoke.mjs
```

### Architectural rule

All project-specific calculation logic must be pure functions. Rendering functions may read calculation results but must not contain hidden physics calculations.

---

## 6. Shared state model

Create a single versioned state store.

```js
/** @typedef {Object} AppState
 * @property {number} schemaVersion
 * @property {string} route
 * @property {string} activeProjectId
 * @property {number} activeDollIndex
 * @property {DollState[]} dolls
 * @property {Record<string, ProjectSessionState>} projectSessions
 * @property {Record<string, ProjectProgress>} progress
 * @property {Record<string, boolean>} learnedEquations
 * @property {UserPreferences} preferences
 */
```

Requirements:

- persist to `localStorage` through one `stateStore` module;
- support schema migration from the current storage keys;
- never write directly to `localStorage` from project modules;
- save project build state separately for each project;
- provide `resetProject`, `resetAll`, `exportProgress`, and `importProgress` functions;
- preserve existing user progress when Version 2 first loads.

---

## 7. Core data contracts

Use JSDoc typedefs so Replit Agent can retain plain JavaScript while gaining type-like structure.

### 7.1 Project definition

```js
/** @typedef {Object} ProjectDefinition
 * @property {string} id
 * @property {string} title
 * @property {string} world
 * @property {string} guideTitle
 * @property {string} modelBoundary
 * @property {BuildVariant[]} variants
 * @property {ControlDefinition[]} controls
 * @property {EditablePartDefinition[]} editableParts
 * @property {LoadDefinition[]} supportedLoads
 * @property {FailureModeDefinition[]} failureModes
 * @property {OptimizationGoal[]} optimizationGoals
 * @property {EquationRef[]} equations
 * @property {CalculusLensDefinition} calculus
 * @property {(state: ProjectModelState) => AnalysisResult} calculate
 */
```

### 7.2 Editable part

```js
/** @typedef {Object} EditablePart
 * @property {string} id
 * @property {string} type
 * @property {string} label
 * @property {'active'|'ghost'|'failed'} status
 * @property {{x:number,y:number}} start
 * @property {{x:number,y:number}} end
 * @property {number} layers
 * @property {string} materialId
 * @property {number} area
 * @property {number} length
 * @property {number} unitCost
 * @property {Record<string,number>} properties
 */
```

### 7.3 Animated external load

```js
/** @typedef {Object} LoadActor
 * @property {string} id
 * @property {'point'|'distributed'|'lateral'|'moving'|'gust'|'impact'|'oscillatory'|'fluid'|'thermal'|'electrical'} loadType
 * @property {string} skinId
 * @property {number} magnitude
 * @property {string} unit
 * @property {number} directionDeg
 * @property {{x:number,y:number}} position
 * @property {{x:number,y:number}|null} pathEnd
 * @property {number} frequencyHz
 * @property {number} durationSeconds
 * @property {boolean} enabled
 * @property {Record<string,number|string|boolean>} metadata
 */
```

### 7.4 Analysis result

```js
/** @typedef {Object} AnalysisResult
 * @property {boolean} safe
 * @property {number} safetyFactor
 * @property {number} cost
 * @property {number} materialUsed
 * @property {number} performance
 * @property {Record<string,string|number>} metrics
 * @property {MemberResult[]} members
 * @property {FailureEvent[]} failures
 * @property {EquationSubstitution[]} substitutions
 * @property {string[]} recommendations
 */
```

### 7.5 Failure event

```js
/** @typedef {Object} FailureEvent
 * @property {string} mode
 * @property {string|null} partId
 * @property {number} demand
 * @property {number} capacity
 * @property {number} utilization
 * @property {string} explanation
 * @property {string} suggestedRepair
 */
```

### 7.6 Doll state

```js
/** @typedef {Object} DollState
 * @property {string} id
 * @property {string} name
 * @property {'picture'|'builder'|'engineer'} learningLens
 * @property {string} skin
 * @property {string} hairStyle
 * @property {string} hairColor
 * @property {string} hat
 * @property {string} glasses
 * @property {string} shirt
 * @property {string} pants
 * @property {string} skirt
 * @property {string} dress
 * @property {string} shoes
 * @property {string} facialHair
 * @property {string} tool
 * @property {string} backpack
 * @property {string} pet
 * @property {string[]} unlockedItems
 */
```

---

## 8. Universal project page

Every project must use the same six-tab shell:

1. **Build**
2. **Test**
3. **Math**
4. **Worked Example**
5. **Calculus**
6. **Optimize**

### Desktop layout

```text
┌────────────────────────────────────────────────────────────┐
│ Project title, active doll, score, cost, safety            │
├───────────────┬──────────────────────────────┬─────────────┤
│ Build/load    │ Animated canvas              │ Selected    │
│ controls      │ + force/energy overlays      │ part/load   │
│               │                              │ inspector   │
├───────────────┴──────────────────────────────┴─────────────┤
│ Timeline, equations, result explanation, challenge status  │
└────────────────────────────────────────────────────────────┘
```

### Required behavior

- selecting a part highlights it in the canvas and opens the inspector;
- delete changes the part to a dotted ghost;
- restore reactivates the part;
- add mode shows valid snapping locations;
- every test has play, pause, reset, slow-motion, and step controls;
- equations update during animation, not only afterward;
- the active doll appears in the project scene and reacts to pass/failure;
- Picture Play hides advanced notation but preserves visual arrows and quantities;
- Builder Math displays arithmetic substitutions;
- Engineer Math displays the symbolic formula, units, and calculus lenses.

---

## 9. Animation engine

Create one `requestAnimationFrame` loop shared by the active project.

### Requirements

- time-based animation using `deltaTime`, not frame counts;
- clamp unusually large `deltaTime` values after tab switching;
- pause when the page is hidden;
- support reduced-motion mode;
- target 60 fps, remain usable at 30 fps on a Chromebook;
- project modules register actors and update callbacks;
- remove all listeners and animation handles when navigating away;
- no project may start a separate untracked interval loop.

### Standard animation phases

1. `idle`
2. `load-entry`
3. `load-ramp`
4. `equilibrium`
5. `warning`
6. `failure` or `success`
7. `celebration`

---

## 10. Animated Load Engine

### Load types

| Type | Mathematical meaning | Example animation |
|---|---|---|
| point | concentrated force | elephant, banana crate, plush animal |
| distributed | force per unit length/area | many animals, snow, bananas across deck |
| lateral | horizontal force | giant monkey push, wolf blow |
| moving | point force with changing position | elephant walking across bridge |
| gust | short transient lateral load | hurricane blast |
| impact | impulse over short time | foam candy comet hits target |
| oscillatory | periodic force | earthquake, bouncing monkeys |
| fluid | pressure/buoyancy/flow | waves, ballast, waterfall |
| thermal | heat input/loss | sunlight, oven, lightning heating |
| electrical | current/voltage demand | motor, igniter, battery load |

### Child-safe skins

- giant monkey pushing;
- wolf blowing;
- candy hurricane;
- banana stack;
- candy crates;
- plush kitten or plush monkey projectile;
- foam rubber chicken;
- animal passengers;
- animated waves;
- rain and lightning;
- rescue basket;
- candy-ring wind course.

Every skin must map to a numerical load. For example, a giant monkey push is not merely decorative; its force value must be visible and used by the model.

### Multiple simultaneous loads

The engine must allow multiple active loads:

```js
const resultant = activeLoads.reduce((sum, load) => vectorAdd(sum, loadVector(load)), {x:0,y:0});
```

The UI must show both individual vectors and the resultant vector.

---

## 11. Build and part-editing engine

### Structural projects

Use a graph of nodes and members.

- Nodes may be fixed, pinned, rolling, or free.
- Members may be tension-only, compression-only, cable, beam, column, brace, deck, or rigid link.
- A deleted member becomes a non-load-carrying ghost.
- A failed member remains visible with a crack, bend, snap, or slack animation.
- Cost recalculates immediately.
- A load-path overlay colors members by utilization:
  - green under 60%;
  - yellow 60–85%;
  - orange 85–100%;
  - red over 100%.

### Nonstructural projects

Use the same editing metaphor for functional parts:

- airplane wings, tail, propeller, landing gear;
- helicopter rotors, tail rotor, frame, rescue basket;
- quadcopter arms, motors, propellers, guards, battery;
- boat hull sections, outriggers, ballast, sail, rudder;
- rocket fins, stages, body, nozzle, payload;
- hydraulic links, cylinders, pivots, claw;
- gears, axles, shafts;
- water-turbine blades and nozzles.

Deleting a required functional part must create a visible and mathematical consequence.

---

## 12. Failure Engine

### Universal behavior

The failure engine receives demand/capacity results from the project model and returns ordered failures.

```js
failures.sort((a,b) => b.utilization - a.utilization);
```

The first event above utilization 1.0 is the primary failure.

### Required failure states

- warning at 85% utilization;
- critical at 100%;
- progressive visual deformation where appropriate;
- primary failed part identification;
- plain-language cause;
- mathematical demand-versus-capacity comparison;
- one or more repair suggestions;
- “find failure point” mode that increases a selected load until first failure.

### Find Failure Point algorithm

1. Confirm current design is safe at the starting load.
2. Increase the selected load coarsely until unsafe.
3. Binary-search between the last safe and first unsafe load.
4. Report maximum safe load within the project’s tolerance.
5. Animate the final safe test and the first failed test.

---

## 13. Cost and Optimization Engine

### Cost model

Each project supplies part costs and operating costs.

```text
Total cost = material cost + connection cost + foundation/support cost
           + motor/energy cost + optional complexity penalty
```

Every cost component must be visible in an expandable breakdown.

### Optimization goals

- minimize cost subject to safety factor ≥ target;
- minimize material subject to mission success;
- maximize payload subject to power/strength constraints;
- maximize range or endurance subject to energy limit;
- maximize efficiency = useful output / total input;
- maximize failure load for a fixed budget.

### Computer solution

- run search in `optimizerWorker.js` so the UI remains responsive;
- support cancel;
- return a safe reference design plus its assumptions;
- never claim global optimality unless exhaustive search over the declared finite search space was completed;
- otherwise label the result “computer reference design” or “best design found.”

### Score

Recommended normalized score:

```text
Mission score = 100 × safetyPass
              + efficiencyBonus
              + costBonus
              + challengeBonus
              - excessiveMaterialPenalty
```

A child may beat the computer reference.

---

## 14. Environment and extreme-load engine

### Wind

Support:

- steady wind;
- left and right wind simultaneously;
- gusts;
- changing direction;
- vertical updraft/downdraft;
- hurricane presets;
- wind pressure derived from speed where used by the existing model.

### Storms

Support:

- animated rain;
- lightning flashes and strikes;
- storm uplift;
- wet-material modifier only when the project model explicitly supports it;
- thunder audio under the user’s sound setting.

### Earthquakes

- input uses moment magnitude `Mw` through 9.0;
- magnitude, distance, duration, and ground type remain separate;
- produce a clearly labeled educational local-shaking index;
- shake the scene base rather than simply translating individual loads;
- structural projects convert the shaking index into inertial lateral load;
- nonstructural projects may use vibration or control-disturbance effects.

### Gravity environments

Where relevant, support Earth, Moon, Mars, and a custom educational gravity setting.

---

## 15. Doll and avatar system

### Wardrobe requirements

At minimum:

- 12 hairstyles;
- 12 hats/helmets;
- 12 shirts/jackets;
- 10 pants;
- 10 skirts;
- 10 dresses;
- 12 shoes/boots;
- 10 glasses/goggles;
- 8 mustache/beard options;
- 8 tools;
- 8 backpacks;
- 10 pets;
- configurable skin, hair, shirt, pants, skirt, dress, and shoe colors.

### Magnified mode

- full-screen or large modal;
- zoom 100–250%;
- category navigation that remains visible;
- outfit randomizer;
- save up to six dolls;
- clone and rename doll;
- reset one category or entire doll;
- preview animation poses.

### Project integration

The active doll must appear in every project and use at least these poses:

- idle;
- point at equation;
- carry load;
- cheer;
- concerned warning;
- duck during storm;
- ride/operate vehicle where appropriate;
- inspect failed part.

The doll’s clothing is cosmetic and must not change physics unless the project explicitly introduces a separately labeled payload item.

---

## 16. Equation Notebook and worked problems

Retain the current Living Equation Notebook and expand it into a persistent running catalog.

### Required domains

- music and waves;
- Fourier transforms and synthesis;
- note frequency, octave, chord ratios, equal temperament, and circle of fifths;
- force, acceleration, momentum, impulse, work, power, and energy;
- structures and materials;
- fluids, hydraulics, buoyancy, continuity, pressure, Bernoulli behavior, and drag;
- flight and propulsion;
- electricity and magnetism;
- heat and thermodynamics;
- weather and climate;
- trade winds, jet streams, polar vortex, ocean wind stress, onshore/sea-breeze circulation, mountain/valley winds, storms, lightning, and rainfall;
- calculus and optimization.

### Equation schema

```js
/** @typedef {Object} EquationEntry
 * @property {string} id
 * @property {string} domain
 * @property {string} title
 * @property {string} formula
 * @property {VariableDefinition[]} variables
 * @property {string} assumptions
 * @property {WorkedProblem[]} workedProblems
 * @property {string[]} projectIds
 * @property {string[]} relatedEquationIds
 * @property {string|null} sourceNote
 */
```

### Worked problem requirements

Each worked problem must contain:

1. question;
2. known values with units;
3. formula;
4. symbolic rearrangement if needed;
5. numeric substitution;
6. unit calculation;
7. answer;
8. reasonableness explanation;
9. link to a project where the formula is used.

### Dynamic project example

Each project’s Math tab must include a “Use my current design” button that generates a worked substitution from the learner’s current values.

---

## 17. Calculus engine

Every project must show:

1. **Derivative:** effect of a tiny change.
2. **Integral:** accumulation of tiny pieces.
3. **Partial derivative:** change one variable while freezing the others.

### Derivative display

- symbolic formula when available;
- numeric slope using current values;
- side-by-side finite difference:

```text
slope ≈ [output(x + Δx) − output(x)] / Δx
```

- animated tangent or sensitivity arrow;
- plain-language interpretation.

### Integral display

- draw rectangles/slices/impulses/energy blocks;
- allow number of slices to increase;
- show the approximation converging;
- label units correctly.

### Partial derivative display

- freeze all other sliders visually;
- highlight the active variable;
- show `∂output/∂input`;
- provide a one-step numerical prediction and then test it.

---

## 18. Project-by-project implementation matrix

Every project receives animated loads, editable parts, failure modes, and an optimization challenge.

| Project | Animated external loads | Editable/add-delete parts | Primary failure checks | Optimization example |
|---|---|---|---|---|
| Spring Shot | moving candy target, wind, plush/candy projectiles, paint/tummy-tickler zones | spring, barrel, angle support, base, projectile | undershoot, overshoot, spring limit, base tip | hit target with lowest spring energy |
| Candy Tower | giant monkey push, wolf blow, opposing winds, gust, elephants, floor bananas, lightning, earthquake | every column, beam, diagonal, story, joint, foundation | missing load path, brace/column stress, buckling proxy, overturning | survive maximum load with least candy |
| Beam Bridge | walking elephant, bouncing monkeys, banana cart, distributed animals, wind, lightning, earthquake | supports, beam section, deck, truss panels, cross-braces | flexure stress, deflection, support overload, missing deck | lowest-cost safe span |
| Suspension Bridge | moving animal parade, bananas, side wind, uplift, earthquake, lightning | cable, towers, anchors, every hanger, deck panels, bracing | cable/tower/anchor stress, hanger gap, deck bending, missing system | fewest hangers and cable layers that pass |
| Sailboat | bananas added one-by-one, animal passengers, waves, rainwater, side wind, shifting cargo | hull style/sections, outriggers, ballast, deck zones, sail, rudder | sinking, heel/tip, low freeboard, sail overturning | maximum cargo per hull material |
| Submarine | ballast filling, current, cargo, depth pressure, control disturbance | ballast tanks, hull layers, fins, thruster, cargo position | nonneutral buoyancy, pressure limit, insufficient thrust | hover at depth with least ballast/energy |
| Blimp | payload animals, gusts, headwind, ballast, motor demand | balloon cells, envelope, fins, propeller, ballast | insufficient/too much lift, drag exceeds thrust, instability | maximum payload per helium volume |
| Airplane | banana cargo, animal passengers, gusts, turbulence, rain drag, crosswind | wings, wing panels, tail, fuselage, propeller, landing gear, cargo position | insufficient lift, stall, excessive drag, poor balance, structural proxy | longest safe glide for least wing/material |
| Helicopter | rescue basket, swinging cargo, gusts, downdraft, battery weight | rotor blades, rotor count, tail rotor, frame, basket, battery | insufficient lift, torque imbalance, power limit, blade stress proxy | lift mission with least energy |
| Quadcopter | packages, crosswind, ring impacts, uneven cargo, weakened motor | arms, motors, props, guards, battery, payload mount | thrust deficit, torque imbalance, battery depletion, arm/motor failure | complete course with maximum payload and minimum energy |
| Rocket | payload, crosswind, drag, fuel changes, stage separation | fins, stages, body diameter, nozzle, payload, fuel tank | thrust deficit, excessive acceleration, drag/stability proxy, energy shortfall | altitude or payload for least fuel/cost |
| Launch Controller | igniter load, wire resistance, battery sag, switch states | switches, lamps, resistors, wire length/gauge, battery cells | overcurrent, insufficient igniter energy, unsafe circuit state | reliable ignition with minimum battery energy |
| Catapults | projectile mass, wind, moving targets, counterweight | arm, pivot, sling, spring/counterweight, frame braces | range/accuracy miss, frame stress proxy, energy shortfall | hit target with least stored energy/material |
| Hydraulic Arm | boxes, swinging load, side push, bucket fill | links, pivots, cylinders, piston areas, claw, braces | pressure limit, torque deficit, link stress, reach instability | lift heaviest object with lowest pressure/cost |
| Water Turbine | variable flow, waterfall height, debris, generator resistance | blade count, wheel diameter, blade shape, nozzle, axle, generator | insufficient torque, overspeed, blade/axle stress proxy | maximum useful power per material/flow |
| Gear Train | output load, jams, friction, speed demand | gears, teeth counts, shafts, stages, idlers | tooth/shaft torque proxy, impossible mesh, insufficient output torque | meet speed/torque target with fewest gears |
| Pendulum Clock | added bob mass, air drag, escapement friction, vibration | pendulum length, bob, escapement, gear train | inaccurate period, insufficient energy, excessive damping | best timekeeping with lowest drive energy |
| Crane | swinging cargo, wind, moving trolley, earthquake | boom segments, mast braces, cables, pulley count, counterweight, foundation | tipping, cable/boom stress, motor torque limit | maximum safe reach/load per cost |
| Rube Goldberg | moving balls, falling weights, water, wind, timing disturbances | ramps, levers, gears, pulleys, dominoes, triggers | sequence failure, insufficient energy, timing mismatch | complete mission with fewest reliable steps |

---

## 19. Formula and model requirements by project

1. Reuse current tested equations where already implemented.
2. Keep each project’s model in a pure `calculate(state)` function.
3. Expose intermediate values needed for animation and worked substitutions.
4. Add demand/capacity output for every editable part where a part-level failure model exists.
5. Add a `modelBoundary` string explaining simplifications.
6. Include units for all quantities.
7. Do not silently mix SI and US customary units. Convert at input/output boundaries.
8. Use validated source values for physical constants; keep educational coefficients in named configuration objects.
9. Add invariants, for example:
   - spring energy and kinetic energy agree within modeled efficiency;
   - bridge reactions sum to total vertical load;
   - buoyant and weight forces balance at neutral flotation;
   - gear speed ratio and torque ratio are reciprocal apart from efficiency;
   - hydraulic work input is not less than output after efficiency is applied;
   - electrical power identities agree within rounding.

---

## 20. Audio, narration, and feedback

- Use Web Audio API tones or valid bundled assets; never empty sound files.
- Provide master mute and separate narration toggle.
- Use browser speech synthesis only after user interaction and only when enabled.
- Narration examples:
  - “The diagonal brace is carrying most of the sideways force.”
  - “The boat needs more displaced water or less cargo.”
  - “The left cable is more heavily loaded because the elephant is closer to the left tower.”
- Avoid repetitive or startling sounds.
- Lightning must respect reduced-motion and sound settings.

---

## 21. Accessibility and age adaptation

- keyboard-operable controls and tabs;
- visible focus states;
- canvas information mirrored in accessible text;
- high-contrast force arrows with labels, not color alone;
- reduced-motion mode;
- narration captions;
- minimum touch target 44 × 44 CSS pixels;
- no timed challenge in Picture Play unless a parent enables it;
- larger number steps and fewer simultaneous variables in Picture Play;
- formula vocabulary tooltips in Builder/Engineer modes.

---

## 22. Performance targets

- initial JavaScript payload under 1.5 MB uncompressed, excluding optional audio/images;
- active simulation target 60 fps and minimum acceptable 30 fps on a typical Chromebook;
- only the current project’s animation loop may run;
- optimization work over 50 ms must run in a Web Worker or yield periodically;
- no accumulating event listeners after route changes;
- no uncaught console errors;
- avoid large raster assets when SVG/Canvas primitives suffice.

---

## 23. Testing strategy

### Unit tests

- each pure project calculation;
- all shared engines;
- cost calculations;
- state migrations;
- derivative/finite-difference helpers;
- integral approximations;
- unit conversion.

### Property and invariant tests

Examples:

- increasing spring compression with other variables fixed must not reduce ideal range;
- increasing wing area with other variables fixed must not reduce ideal lift;
- increasing hull volume with mass fixed must not reduce buoyancy;
- removing a load-carrying part may not improve structural capacity unless it also reduces a modeled load more than capacity;
- adding an ideal hydraulic output area increases force but reduces travel;
- cable horizontal force decreases as sag increases for fixed span/load.

### Browser tests

At minimum for every project:

1. open route;
2. change every control once;
3. verify a graphic or result changes;
4. add/delete a part where supported;
5. add an animated external load;
6. run a passing test;
7. run a failing test;
8. open a worked example;
9. open derivative, integral, and partial-derivative views;
10. run optimization and receive a reference result;
11. verify no console errors.

### Doll tests

- save six dolls;
- magnify and zoom;
- change every wardrobe category;
- verify selected doll appears in a project;
- verify no physics value changes from purely cosmetic clothing.

### Required commands

```bash
npm test
npm run test:browser
npm run check
```

Add scripts if they do not yet exist.

---

## 24. Milestone plan and gates

### Milestone 0: freeze and baseline

Tasks:

- import current v1.1 application;
- run existing tests;
- create a Replit checkpoint;
- copy this specification into `docs/`;
- add `replit.md` and `AGENTS.md`;
- document current routes and storage keys;
- add missing `npm run check` script for syntax/content checks.

Gate:

- all existing routes still open;
- all current tests pass;
- no feature behavior changed.

### Milestone 1: shared engines and project shell

Tasks:

- state store migration;
- event bus;
- animation engine;
- load engine;
- environment engine;
- universal six-tab project shell;
- force arrows, load palette, timeline, equation animation primitives.

Gate:

- Spring Shot uses the shared animation/load shell;
- route cleanup works;
- reduced-motion mode works;
- tests pass.

### Milestone 2: structural trilogy

Migrate and expand:

- Candy Tower;
- Beam Bridge;
- Suspension Bridge.

Add:

- monkey/wolf/animal loads;
- multiple simultaneous winds;
- lightning and earthquake animation;
- member add/delete/ghost/restore;
- progressive failure;
- failure-point search;
- cost optimization;
- computer reference design.

Gate:

- all three satisfy the complete structural acceptance tests;
- child can increase loads, redesign, and lower cost;
- no regressions in existing formulas.

### Milestone 3: avatar world

Tasks:

- six saved dolls;
- expanded wardrobe;
- magnified mode;
- avatar poses;
- active doll in every project shell;
- reward unlocks.

Gate:

- doll state persists;
- project scenes display the selected doll;
- accessibility tests pass.

### Milestone 4: water and buoyancy

Expand:

- Sailboat;
- Submarine;
- Blimp.

Gate:

- animated payloads, fluid/current/wave loads, editable parts, failure thresholds, optimization, equations, and calculus all work.

### Milestone 5: flight and space

Expand:

- Airplane;
- Helicopter;
- Quadcopter;
- Rocket.

Gate:

- loads and deletable functional parts visibly alter lift/thrust/stability;
- flight animations remain responsive;
- safe/failure tests are reproducible.

### Milestone 6: mechanics and power

Expand:

- Launch Controller;
- Catapults;
- Hydraulic Arm;
- Water Turbine;
- Gear Train;
- Pendulum Clock;
- Crane;
- Rube Goldberg.

Gate:

- every project has animated loads, editable parts, failure finder, and optimization.

### Milestone 7: equation and calculus expansion

Tasks:

- dynamic worked examples from current project values;
- complete requested music, physics, fluid, weather, and calculus catalog;
- equation deep links;
- Riemann-sum and sensitivity animations;
- notebook progress and search.

Gate:

- every project links to at least three equations;
- every project has derivative, integral, and partial-derivative examples;
- every equation has at least one worked problem.

### Milestone 8: polish and release

Tasks:

- browser-test all routes;
- performance audit;
- responsive audit;
- accessibility audit;
- content audit;
- model-boundary audit;
- final README and changelog;
- release ZIP and GitHub tag.

Gate:

- all acceptance tests pass;
- no placeholders;
- no broken routes;
- no uncaught console errors;
- current progress migrates successfully.

---

## 25. Definition of done for each project

A project is not complete until all are true:

- [ ] at least four meaningful build variants;
- [ ] at least five adjustable variables;
- [ ] at least three animated external-load options;
- [ ] build parts can be added/deleted or functionally enabled/disabled;
- [ ] the graphic changes with every model variable;
- [ ] live equations show symbolic form and numeric substitution;
- [ ] safe and failing configurations are reproducible;
- [ ] primary failure and failed part are identified;
- [ ] maximum safe load can be estimated;
- [ ] cost/material updates live;
- [ ] optimization mode returns a reference design;
- [ ] doll appears and reacts;
- [ ] one static worked example exists;
- [ ] one worked example can use the current design;
- [ ] derivative, integral, and partial-derivative views exist;
- [ ] Picture Play, Builder Math, and Engineer Math are supported;
- [ ] project calculation tests and browser smoke tests pass;
- [ ] model limitations are visible.

---

## 26. Replit Agent execution protocol

1. Read this entire specification, `replit.md`, and current repository documentation.
2. Inspect existing files and tests before proposing changes.
3. Produce a Milestone 0 task plan with file-level changes.
4. Do not implement Milestone 1 until Milestone 0 passes and the user approves.
5. Implement one milestone at a time.
6. Create a Replit checkpoint after each passing milestone.
7. Run all required tests and browser interaction tests.
8. Report:
   - files changed;
   - features completed;
   - tests run and results;
   - known limitations;
   - screenshots/routes for review;
   - questions requiring product-owner decisions.
9. Never replace working features with placeholders.
10. Never claim a milestone is complete if acceptance criteria have not passed.

---

## 27. Release acceptance criteria

Version 2.0 is release-ready when:

- all 19 project routes are functional;
- all projects have animated external loads;
- every project has meaningful editable/add-delete parts;
- every project can find a failure threshold;
- every project has a cost or resource optimization mode;
- all requested dress-up categories work in magnified mode;
- the active doll appears in every project;
- the equation notebook includes worked examples across all requested domains;
- derivative, integral, and partial-derivative applications exist for every project;
- storm, lightning, multiple-wind, hurricane, and Mw 9.0 educational scenarios work where appropriate;
- automated unit, invariant, content, and browser tests pass;
- the app remains usable on Chromebook/tablet;
- progress from v1.1 migrates without loss;
- all simplified-model limitations are disclosed.
