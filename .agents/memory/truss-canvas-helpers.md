---
name: TrussCanvas helper separation
description: Why pure truss helper functions must live in a separate file from the React component.
---

React Fast Refresh (via vite-plugin-react / Babel) requires that any file with a default React component export contains ONLY React components and their hooks — not bare exported functions. Mixing exported pure helpers (e.g. `braceAngleDeg`, `detectUnstableStories`) into `TrussCanvas.tsx` causes Vite to log "Could not Fast Refresh (export is incompatible)" and fail HMR with "Duplicate declaration" errors during the transition.

**Rule:** All pure geometry/physics/state helpers for TrussCanvas live in `src/lib/engines/trussHelpers.ts`. `TrussCanvas.tsx` imports from there and re-exports only `totalCost` (needed by CandyTower.tsx for the cost badge).

**Why:** Vite Fast Refresh only works cleanly when a file exports exclusively React components or exclusively non-component code.

**How to apply:** Any time a new helper is added to TrussCanvas functionality, add it to `trussHelpers.ts` and import it into `TrussCanvas.tsx`. Never define exported non-component functions directly in `TrussCanvas.tsx`.
