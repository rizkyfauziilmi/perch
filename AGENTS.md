# AGENTS.md

## Repo state
- Perch is a self-hosted HTTP/HTTPS uptime monitor. M0 is in place: health endpoint, static Vue SPA served by the API, Dockerfile, Compose, and SQLite via Drizzle (schema + migrations run on startup). Single-admin auth is implemented: stateless HS256 JWT in an HttpOnly cookie (`perch_session`), `@nestjs/config` with a Zod `validationSchema` plus request schemas via Nest's `StandardSchemaValidationPipe`, global auth guard (origin + JSON checks for mutating `/api` requests), login throttling (5/min), and `/api/auth/login|logout|me`. The frontend is reworked with Nuxt UI (Vue component library, not Nuxt/SSR), Tailwind CSS v4, TanStack Vue Query for server state, and Pinia for the auth store. Monitor pages (list with add modal, edit, detail) exist against the `docs/design.md` API contract, but monitor CRUD endpoints, scheduler, checker, and alerts are not implemented yet, so only login/logout works end to end.
- `docs/design.md` is the source of truth for MVP scope, API (`/api/*`), data model, auth, env vars, and milestones. It describes the target, not always current code: e.g. design targets dev API port 3001; current default is `:3000`, with Vite `:5173` proxying `/api` to `:3000`. In dev set `APP_URL=http://localhost:5173` to match the browser origin.
- Design constraints agents would otherwise miss: frontend uses Nuxt UI + Tailwind CSS v4 for all UI, TanStack Vue Query for server state (monitors, polling, mutations), and Pinia for auth/session state; keep `fetch` (no Axios), no chart library, no Nuxt/SSR, and no frontend/E2E tests. Backend stack is Drizzle + SQLite. Don't add other libraries without the user agreeing.

## Workspace & commands
- pnpm workspace (`api`, `web`), one root `pnpm-lock.yaml`. Use `pnpm`, not npm/yarn. `vue-router.skills: false` in `pnpm-workspace.yaml` is deliberate (pnpm 12 permission approval); don't revert it.
- From repo root:
  - `pnpm dev` — API (`:3000`) and web (`:5173`) in parallel
  - `pnpm build` / `pnpm lint` / `pnpm test` — recursive; `web` has no lint or test script yet
  - `pnpm --filter api test` (unit) / `pnpm test:e2e` or `pnpm --filter api test:e2e` (e2e; not part of root `test`)
  - `pnpm --filter api db:generate` (generate Drizzle migration into `api/drizzle`, commit it) / `pnpm --filter api db:migrate` (apply migrations to `DATA_DIR`) — migrations also run automatically on API startup
  - `pnpm --filter api exec vitest run src/app.controller.spec.ts` — single unit test file
  - `pnpm --filter web type-check` — `vue-tsc --build` (also runs as part of `web` build)

## Package notes
- `api/`: NestJS 12 + TypeScript in ESM (`"type": "module"`, NodeNext). Relative imports need `.js`; tests use Vitest (`vi.fn()`, not Jest); lint is oxlint (`no-floating-promises: error`), format is Prettier. Unit tests are `*.spec.ts` beside source; e2e is `test/*.e2e-spec.ts` with its own config. `api/AGENTS.md` has fuller NestJS guidance — its `@nestjs/observe` section does not apply here (`@nestjs/observe` is not installed or configured; design says stdout logs only).
- `web/`: Vue 3 + Vite 8 + TypeScript + vue-router 5 + Nuxt UI 4 + Tailwind CSS v4 + TanStack Vue Query 5 + Pinia 4 + Zod; `@` alias points to `web/src`; build emits `web/dist`. `web` build runs `vite build` before `vue-tsc --build` so Nuxt UI's generated `auto-imports.d.ts`/`components.d.ts` exist first; those files are gitignored and included by `tsconfig.app.json`. Nuxt UI components/composables are auto-imported via the Vite plugin; `app.use(ui)` and the root `<UApp>` are required.
