# Perch

Perch is a self-hosted uptime monitoring app for HTTP/HTTPS endpoints: periodic checks, UP/DOWN status, 24-hour and 7-day uptime, and webhook alerts. Built for a single admin on a single server who wants to deploy quickly with Docker Compose.

## Status

SQLite schema and migrations, health endpoint, single-admin JWT auth (login/logout/session cookie), monitor CRUD, and global webhook configuration plus delivery history endpoints are implemented. An in-process scheduler checks enabled monitors every 60 seconds, stores checks, updates status through a pending/up/down state machine, sends one best-effort webhook per down/recovery transition, records the latest 200 delivery attempts, and prunes checks older than 7 days. The frontend uses Nuxt UI, TanStack Vue Query, and Pinia and covers login, monitor list/form, detail, Webhook, and Settings pages. Configure the webhook URL on the Webhook page and the browser-local theme in Settings; architecture decisions live in the design doc.

## Documentation

- [MVP, Architecture & System Design](docs/system-design.md)

## Development

Requires pnpm. Run from the repo root:

```bash
pnpm install
pnpm dev    # API http://localhost:3000 + web http://localhost:5173 (proxies /api)
```

Set the required env vars (`ADMIN_EMAIL`, `ADMIN_PASSWORD`, `SESSION_SECRET`, `APP_URL`); see `.env.example`. For local dev through Vite, use `APP_URL=http://localhost:5173` so the login origin check matches the browser origin. Required: `ADMIN_PASSWORD` at least 12 chars and `SESSION_SECRET` at least 32 chars. Configure the webhook URL on the Webhook page and the theme in Settings after signing in; the webhook URL is stored in SQLite, not in env.

Other root scripts: `pnpm build`, `pnpm lint`, `pnpm test` (run recursively per package).

Database commands from the repo root: `pnpm db:generate`, `pnpm db:migrate`, `pnpm db:push`, and `pnpm db:studio`. The Drizzle CLI reads `DATA_DIR` from `.env` / `api/.env` (or the process environment) and creates that directory when needed. The API applies committed migrations on startup. `db:push` is only for local prototyping and does not apply migration data or record migration history; use either `db:migrate` or `db:push` for a database, not both. Recreate the local database file when switching.

## Stack summary

- Backend: NestJS + SQLite (Drizzle), in-process scheduler and checker
- Frontend: Vue 3 + Vite SPA with Nuxt UI, TanStack Vue Query, and Pinia; static build served by NestJS
- Shared: `@perch/shared` workspace package with Zod API contracts and TypeScript types used by both API and web
- Deploy: one app container and one data volume via Docker Compose

## MVP summary

- CRUD for HTTP/HTTPS monitors, check every 60 seconds
- DOWN after 3 consecutive failures, UP after 1 success
- Single-admin login, global webhook once on DOWN and once on recovery, plus recent delivery history
- 24-hour & 7-day uptime; detail view shows the last 100 checks
- 7-day check retention
