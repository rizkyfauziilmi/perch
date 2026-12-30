# web

Vue 3 + Vite SPA for Perch. UI is built with Nuxt UI (Vue component library, not Nuxt/SSR) and Tailwind CSS v4; server state uses TanStack Vue Query and auth state lives in a Pinia store.

Run commands from the repo root:

```bash
pnpm dev                         # API :3000 + web :5173 (proxies /api)
pnpm --filter web build          # vite build, then vue-tsc --build
pnpm --filter web type-check     # vue-tsc --build
```

`vite build` must run before type-checking on a fresh checkout so Nuxt UI generates `auto-imports.d.ts` and `components.d.ts` (gitignored; included via `tsconfig.app.json`).

Key folders:

- `src/api/` — native `fetch` wrapper and typed endpoint functions (request/response types come from `@perch/shared`)
- `src/queries/` — Vue Query client and monitor queries/mutations
- `src/stores/` — Pinia auth store
- `src/layouts/`, `src/views/`, `src/components/` — Nuxt UI pages and small shared components
