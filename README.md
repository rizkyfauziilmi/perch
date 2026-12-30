# Perch

Perch is a self-hosted uptime monitoring app for HTTP/HTTPS endpoints: periodic checks, UP/DOWN status, 24-hour and 7-day uptime, and webhook alerts. Built for a single admin on a single server who wants to deploy quickly with Docker Compose.

## Status

SQLite schema and migrations, health endpoint, single-admin JWT auth (login/logout/session cookie), and the minimal login/logout UI are implemented. Monitor CRUD, scheduler, checker, and alerts are not implemented yet; architecture decisions live in the design doc.

## Documentation

- [MVP, Architecture & System Design](docs/design.md)

## Development

Requires pnpm. Run from the repo root:

```bash
pnpm install
pnpm dev    # API http://localhost:3000 + web http://localhost:5173 (proxies /api)
```

Set the required env vars (`ADMIN_EMAIL`, `ADMIN_PASSWORD`, `SESSION_SECRET`, `APP_URL`); see `.env.example`. For local dev through Vite, use `APP_URL=http://localhost:5173` so the login origin check matches the browser origin. Required: `ADMIN_PASSWORD` at least 12 chars and `SESSION_SECRET` at least 32 chars.

Other root scripts: `pnpm build`, `pnpm lint`, `pnpm test` (run recursively per package).

## Stack summary

- Backend: NestJS + SQLite (Drizzle), in-process scheduler and checker
- Frontend: Vue 3 + Vite SPA, static build served by NestJS
- Deploy: one app container and one data volume via Docker Compose

## MVP summary

- CRUD for HTTP/HTTPS monitors, check every 60 seconds
- DOWN after 3 consecutive failures, UP after 1 success
- Single-admin login, webhook once on DOWN and once on recovery
- 24-hour & 7-day uptime; detail view shows the last 100 checks
- 7-day check retention
