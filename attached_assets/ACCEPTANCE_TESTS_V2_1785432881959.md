# Engineering Kingdom Version 2 Acceptance Tests

This file is a condensed executable checklist. The complete requirements are in `IMPLEMENTATION_SPEC_V2.md`.

## Global

- [ ] All 19 project routes open without console errors.
- [ ] Existing v1.1 progress and dolls migrate.
- [ ] Route changes stop the previous animation loop and listeners.
- [ ] Reduced-motion and mute settings work.
- [ ] Every numeric control changes a graphic, calculation, and numeric substitution.
- [ ] All simplified-model notices are visible.

## Universal project shell

For every project:

- [ ] Build, Test, Math, Worked Example, Calculus, and Optimize tabs exist.
- [ ] Active doll appears.
- [ ] At least three external-load animations exist.
- [ ] At least one part can be removed and restored; structural projects expose individual members.
- [ ] Safe and failing scenarios can be reproduced.
- [ ] Primary failure and repair suggestion appear.
- [ ] Failure Point mode reports maximum safe load within declared tolerance.
- [ ] Cost/resource use updates live.
- [ ] Computer reference design can run and be canceled.
- [ ] Current design can generate a worked problem.
- [ ] Derivative, integral, and partial-derivative views work.

## Structural trilogy

### Candy Tower
- [ ] One to six stories.
- [ ] Individual columns, beams, and braces add/delete/ghost/restore.
- [ ] Monkey push, wolf blow, elephants/bananas, multiple winds, lightning, and Mw 9.0 scenario.
- [ ] Story shear, diagonal components, stress, overturning, resistance, and cost visible.
- [ ] First failed story/member identified.

### Beam Bridge
- [ ] Two to seven supports.
- [ ] Beam variants and triangle panels change section/load calculations.
- [ ] Moving elephant, distributed animals/bananas, wind, lightning, earthquake.
- [ ] Stress, deflection, support reaction, cost, and first failure visible.

### Suspension Bridge
- [ ] Individual cable, anchors, towers, hangers, and deck panels add/delete/restore.
- [ ] Moving animal load changes asymmetric reactions.
- [ ] Side winds, uplift, lightning, earthquake.
- [ ] Cable tension, anchor/tower demand, hanger-gap demand, deck bending, and cost visible.

## Doll studio

- [ ] Six saved dolls.
- [ ] Hair, hats, shirts, pants, dresses, shoes, glasses, skirts, mustaches, and beards.
- [ ] Tools, backpacks, and pets.
- [ ] Magnified 100–250% mode.
- [ ] Doll poses animate in projects.
- [ ] Cosmetic items do not change physics.

## Equation notebook

- [ ] Search and domain filters.
- [ ] Music: sine waves, Fourier transform/synthesis, octave, chords, circle of fifths.
- [ ] Physics: force, impulse, momentum, energy.
- [ ] Fluids and hydraulics.
- [ ] Weather: five-wind families requested, jet stream, polar vortex, ocean/onshore/mountain winds, storms, lightning.
- [ ] Every equation has variables, units, assumptions, worked problem, answer, and project link.
- [ ] Dynamic current-design worked examples.

## Automated tests

- [ ] `npm test` passes.
- [ ] `npm run check` passes.
- [ ] `npm run test:browser` passes.
- [ ] Calculation invariants pass.
- [ ] No placeholder assets or empty files.
