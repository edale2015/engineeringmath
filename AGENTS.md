# AGENTS.md — Engineering Kingdom

This file is for AI coding agents (Replit Agent, Codex, etc.) working on this repository.

## Project overview

Engineering Kingdom is a browser-based educational engineering simulation app for children ages 3–12. It uses React + Vite (TypeScript) in a pnpm monorepo. All game state lives in browser localStorage — no cloud database or API key is required for core gameplay.

## Repository map

```
artifacts/engineering-kingdom/   React + Vite frontend (the main app)
artifacts/api-server/            Express API server (health check only for now)
lib/api-spec/                    OpenAPI spec + codegen config
lib/api-client-react/            Generated React Query hooks
lib/api-zod/                     Generated Zod validation schemas
lib/db/                          Drizzle ORM schema (not used for core game)
docs/                            Spec and design documents
attached_assets/                 Source spec documents uploaded by product owner
```

## Key source files

```
artifacts/engineering-kingdom/src/
  App.tsx                        — wouter router, all 19 project routes
  index.css                      — Tailwind theme tokens
  lib/
    stateStore.ts                — localStorage singleton (sole persistence layer)
    engines/
      animationEngine.ts         — shared rAF loop (only one active at a time)
      loadEngine.ts              — animated external load management
      failureEngine.ts           — demand/capacity failure analysis
      costEngine.ts              — cost breakdown
      calculusEngine.ts          — derivative/integral/partial derivative helpers
    data/
      equationLibrary.ts         — 30+ equations with worked problems
      wardrobeCatalog.ts         — wardrobe item catalog
      projectDefinitions.ts      — project metadata
  components/
    ProjectShell.tsx             — universal 6-tab project wrapper
    DollAvatar.tsx               — SVG doll renderer
    Navbar.tsx                   — top navigation
  pages/
    KingdomMap.tsx               — home page
    DollStudio.tsx               — doll customization
    EquationNotebook.tsx         — equation catalog
    projects/                    — one file per project (19 total)
```

## Non-negotiable rules (from spec)

1. Never write directly to localStorage from project pages — always go through `stateStore`.
2. Only one animation loop may run at a time. Call `animationEngine.stopLoop()` in useEffect cleanup when navigating away.
3. All project calculation logic must be pure functions — `calculate(state) → AnalysisResult`.
4. No placeholder "coming soon" content. Every route must render real, functional content.
5. Do not rewrite in a different framework during Milestones 0–4.
6. Do not silently mix SI and US customary units — convert at input/output boundaries.
7. Physics models must be labeled as simplified educational models in the UI.
8. Projectiles and hazards must be child-safe fantasy objects (plush animals, candy, foam toys).
9. No personally identifying child data.

## Milestone status

See `docs/PROJECT_MIGRATION_STATUS.md`.

## Running the app

```bash
# Install dependencies
pnpm install

# Start the frontend (managed by Replit workflow)
pnpm --filter @workspace/engineering-kingdom run dev

# Regenerate API hooks after OpenAPI spec change
pnpm --filter @workspace/api-spec run codegen

# Typecheck
pnpm --filter @workspace/engineering-kingdom run typecheck
```

## LocalStorage keys (v2 schema)

The stateStore writes a single key:

| Key | Type | Description |
|-----|------|-------------|
| `engineeringKingdom_v2` | JSON (AppState) | Full app state including dolls, progress, preferences |

## Migration from v1

If `engineeringKingdom_v2` is absent, the stateStore checks for legacy v1 keys:

| Legacy key | Maps to |
|------------|---------|
| `doll_0`, `doll_1`, `doll_2` | `appState.dolls[0..2]` |
| `learnedEquations` | `appState.learnedEquations` |
| `selectedEquations` | Merged into `learnedEquations` |
| `progress_*` | `appState.progress[projectId]` |

## Questions requiring product-owner decision before implementation

- (none open at Milestone 0)

## Test commands

```bash
npm test              # unit tests (when added)
npm run check         # syntax/content checks (when added)
npm run test:browser  # browser smoke tests (when added)
```
