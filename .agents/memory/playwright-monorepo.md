---
name: Playwright monorepo incompatibility
description: Playwright 1.62 crashes on workspace tsconfig project-references; use Vitest fetch tests instead.
---

Playwright 1.62's TypeScript resolver scans the entire directory tree for tsconfig.json files and crashes when it encounters tsconfig `references` entries pointing to workspace packages (e.g. `./lib/db`, `./lib/api-client-react`, `./lib/api-zod`) that have no compiled `dist/`. This affects any Playwright config inside the pnpm monorepo root.

**Rule:** Use `@vitest-environment node` Vitest tests with plain `fetch()` calls against the live dev server for route smoke tests. These live in `src/lib/__tests__/routes.smoke.test.ts` and gracefully skip if the dev server is unreachable.

**Why:** The monorepo workspace tsconfig references can't easily be hidden from Playwright's resolver without either (a) building all lib packages first or (b) placing Playwright outside the workspace tree.

**How to apply:** Full browser-driven Playwright tests (drag-and-drop, tab interactions) are scoped to Task 5F. Until then, all test:browser targets run via Vitest node environment.
