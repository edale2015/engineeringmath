# Master prompt for Replit Agent

Import/open the existing Engineering Kingdom v1.1 project. Do not create a new unrelated app.

The authoritative requirements are in:

- `docs/IMPLEMENTATION_SPEC_V2.md`
- `docs/ACCEPTANCE_TESTS_V2.md`
- `replit.md`

Start with **Milestone 0 only**.

Tasks for this run:

1. Inspect the repository structure, routes, storage keys, calculation modules, renderers, and existing tests.
2. Run the existing test suite before changing code and report the baseline result.
3. Add the specification files to the repository if they are not already present.
4. Add a versioned migration note documenting all current `localStorage` keys.
5. Add or repair `npm run check` so it validates JavaScript syntax, imports, required content, and absence of zero-byte placeholder assets.
6. Add a `test:browser` script only if a minimal browser smoke test can be introduced without altering current project behavior.
7. Do not implement shared engines or new gameplay yet.
8. Run all tests after the changes.
9. Use Replit App Testing to open the Kingdom map, doll studio, equation notebook, Spring Shot, Candy Tower, Beam Bridge, Suspension Bridge, and Extreme Lab.
10. Create a checkpoint after all Milestone 0 acceptance criteria pass.
11. Stop and provide a report containing files changed, tests/results, routes tested, screenshots, remaining risks, and the proposed file-level plan for Milestone 1.

Do not rewrite the app in React. Do not delete current features. Do not create placeholders. Ask before changing a product requirement.
