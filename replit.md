# Engineering Kingdom

A browser-based educational engineering simulation app where children ages 3–12 build structures, run physics experiments, learn equations, and optimize designs across 19 interactive projects.

## Run & Operate

- `pnpm --filter @workspace/engineering-kingdom run dev` — run the frontend (Replit workflow manages this)
- `pnpm --filter @workspace/api-server run dev` — run the API server (health check only)
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- Frontend: React 18 + Vite + Tailwind CSS + shadcn/ui + wouter routing
- State: browser `localStorage` via `stateStore.ts` (no cloud DB for core gameplay)
- API: Express 5 (health check only; no game data stored server-side)
- DB: PostgreSQL + Drizzle ORM (available but not used for core game state)
- Animation: shared `requestAnimationFrame` loop via `animationEngine.ts`
- Codegen: Orval (from OpenAPI spec in `lib/api-spec/openapi.yaml`)

## Where things live

- **Frontend app**: `artifacts/engineering-kingdom/src/`
- **State store**: `artifacts/engineering-kingdom/src/lib/stateStore.ts`
- **Shared engines**: `artifacts/engineering-kingdom/src/lib/engines/`
- **Equation library**: `artifacts/engineering-kingdom/src/lib/data/equationLibrary.ts`
- **Project pages**: `artifacts/engineering-kingdom/src/pages/projects/`
- **API spec**: `lib/api-spec/openapi.yaml`
- **Spec docs**: `docs/`

## Architecture decisions

- **localStorage-first**: All game progress, doll customization, and project state live in `localStorage` under a single versioned key (`engineeringKingdom_v2`). This allows offline play on Chromebooks and tablets with no account required.
- **Single rAF loop**: Only one animation loop runs at a time. Projects register/deregister via `animationEngine`. This avoids memory leaks when navigating between projects.
- **Pure calculation functions**: Each project's physics model is a pure `calculate(state) → AnalysisResult` function. Rendering reads results but contains no hidden physics.
- **React + Vite (no framework rewrite)**: The spec explicitly prohibits migrating to React during Milestones 0–4, but since this is a new Replit workspace we built it in React from the start as the monorepo's native stack.
- **JSDoc typedefs for all data contracts**: No TypeScript generics needed for educational physics types; JSDoc interfaces keep the code readable for contributors at all experience levels.

## Product

19 interactive engineering projects organized into 4 worlds:
- **Structures**: Spring Shot, Candy Tower, Beam Bridge, Suspension Bridge
- **Water**: Sailboat, Submarine, Blimp
- **Air**: Airplane, Helicopter, Quadcopter, Rocket
- **Power**: Launch Controller, Catapults, Hydraulic Arm, Water Turbine, Gear Train, Pendulum Clock, Crane, Rube Goldberg

Plus: Doll Studio (3 customizable engineer avatars), Equation Notebook (30+ equations with worked problems), and a Kingdom Map home screen.

## User preferences

_Populate as you build — explicit user instructions worth remembering across sessions._

## Gotchas

- Never write directly to `localStorage` from project pages — always use `stateStore.ts`.
- Only one animation loop may run at a time. Always call `animationEngine.stopLoop()` in `useEffect` cleanup.
- The API server is not used for game state — do not add game routes there without confirming with the product owner.
- All physics models must display a "simplified model" disclaimer label to the user.

## Milestone plan

See `docs/PROJECT_MIGRATION_STATUS.md` for full milestone tracker.  
See `docs/IMPLEMENTATION_SPEC_V2.md` for the complete specification.  
See `docs/ACCEPTANCE_TESTS_V2.md` for acceptance criteria.  
See `AGENTS.md` for coding agent instructions.
