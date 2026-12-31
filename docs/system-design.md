# Perch — MVP, Architecture & System Design

The frontend uses a Vue 3 + Vite SPA; its static build is served directly by NestJS. There is only one application container.

## 1. Overview

Perch is a self-hosted app for monitoring the uptime of HTTP/HTTPS endpoints. Single admin, single application container, single node, deployed via Docker Compose.

**Design limits:** single admin, single instance, max ~50 monitors at a 60-second interval. Anything beyond that is an upgrade path, not MVP.

## 2. MVP scope

| Feature | Behavior | Acceptance criteria |
|---|---|---|
| Auth | Single admin login/logout from env | HttpOnly cookie; every endpoint except login & health requires a session |
| Monitors | CRUD HTTP/HTTPS monitors (name, URL, enabled) | URL validation; deleting a monitor deletes its checks |
| Checks | Every 60 seconds, 10-second timeout, persist results | Stored result: ok, status code, latency, error |
| Status | DOWN after 3 consecutive failures, UP after 1 success | Transitions never produce repeated alerts |
| Alerts | One JSON webhook on entering DOWN, one on recovery | Delivery failure does not change monitor status |
| Dashboard | Monitor list + status, last latency, 24h & 7d uptime | Auto-refresh via 30-second polling |
| Detail | Monitor info + last 100 checks + uptime | Shows the last error when failing |
| Retention | Keep checks 7 days, prune daily | Old data is deleted automatically |

**Non-goals v1:** host/agent metrics, TCP/DNS/ping/ICMP, multi-location, multi-user/RBAC, public status page, SSL expiry, Slack/Discord/Telegram/email adapters, repeated notifications, HA, multi-replica.

## 3. Architecture

```
Browser ──HTTPS──▶ Reverse proxy (existing/optional) ──▶ app (NestJS :3000)
                                                          ├─ REST /api/* + auth
                                                          ├─ static SPA (Vue dist)
                                                          ├─ Scheduler + Checker (in-process)
                                                          ├─ Alert dispatcher
                                                          └─ SQLite /data/perch.db
                                                                 │
                                                      ┌──────────┴──────────┐
                                                      ▼                     ▼
                                                Target URLs           Webhook URL
```

One NestJS process runs everything: API, Vue static files, scheduler/checker, alerts, retention. There is a single service in Compose, plus a data volume.

**Project structure:**

```
perch/
  api/        NestJS: API, auth, checker, serves static web
  web/        Vue 3 + Vite + TypeScript (SPA)
  shared/     @perch/shared: Zod request/response schemas + inferred API types
  package.json, pnpm-workspace.yaml   pnpm workspace root: shared dev/build scripts
  Dockerfile  multi-stage: build shared -> web -> api -> runtime
  docker-compose.yml
```

A pnpm workspace at the root links `api/`, `web/`, and `shared/`; each package still has its own `package.json`, and one `pnpm-lock.yaml` covers all three. Running `pnpm dev` at the root builds `shared` once and then starts everything together. `shared` is compiled to `shared/dist` (ESM + declarations); the API consumes `dist`, while Vite resolves the `source` export condition to `shared/src` during development for instant HMR (production builds use `dist`). `shared` holds only API contracts (auth and monitor schemas/types), never server config, cookies, or DB rows.

**Dev vs production:**
- Dev: API on `:3001`, Vite on `:5173` with an `/api` proxy to `localhost:3001`.
- Production: NestJS serves `web/dist` and falls back to `index.html` for non-`/api` routes, so refreshing `/monitors/1` does not 404.
- Same origin, so auth cookies work directly; no CORS or rewrite needed.

## 4. System design

### 4.1 Check cycle

1. The scheduler triggers a tick every 60 seconds. If the previous tick is still running, the new tick is skipped (guard flag).
2. Load all `enabled` monitors, check them in parallel with concurrency 10.
3. One check: `GET` the URL, follow redirects, 10-second timeout, body not read. Success = final status 2xx. Latency = time until response headers are received.
4. Persist `Check`, update monitor state in one transaction.
5. If the status transitioned, send the webhook after commit.

Timeouts, network errors, and non-2xx statuses all count as failures. Errors are stored short and truncated (e.g. 200 chars).

### 4.2 Status state machine

```
pending ──ok──▶ up
pending ──fail──▶ pending (failures=1..2) ──3rd fail──▶ down
up      ──fail──▶ up (failures=1..2)      ──3rd fail──▶ down
down    ──fail──▶ down (no alert)
(any)   ──ok──▶ up (failures=0, down_since=null)
```

- The `down` alert is sent on transition into `down` (from `pending` or `up`).
- The `up` (recovery) alert is sent on transition `down → up`.
- `down_since` is set when entering `down`, used for incident duration in the UI.
- State is persisted in the DB, so an API restart does not reset the failure count or resend alerts.

### 4.3 Webhook alerts

- Global webhook URL from env `ALERT_WEBHOOK_URL` (optional); without it, alerts are only logged.
- One attempt, 5-second timeout, fire-and-forget; failures are logged.
- Payload:

```json
{
  "event": "down",
  "monitor": { "id": 1, "name": "Website", "url": "https://example.com" },
  "checkedAt": "2026-12-30T12:00:00.000Z",
  "statusCode": 503,
  "latencyMs": 420,
  "error": null,
  "consecutiveFailures": 3,
  "url": "https://perch.example.com/monitors/1"
}
```

`event` is `down` or `up`. For `up`, `statusCode`/`latencyMs` come from the successful check.

### 4.4 Uptime & retention

- Uptime = `ok checks / total checks × 100` over a 24-hour or 7-day window; if there are no checks yet, display `—`.
- Computed on the fly from the `Check` table with index `(monitor_id, checked_at)`; no rollup table yet.
- Retention = 7 days, matching the longest window. The prune job runs at startup and every 24 hours.

### 4.5 Auth & security

- Single admin from `ADMIN_EMAIL` + `ADMIN_PASSWORD` (required, min 12 chars, checked at startup). No user table or session table.
- Session = stateless HS256 JWT signed with `SESSION_SECRET`, 7-day lifetime, stored in an `HttpOnly` cookie (`perch_session`), `SameSite=Lax`, `Secure` when `APP_URL` is https. The token carries a credential fingerprint derived from the admin email/password and secret, so changing credentials invalidates existing tokens. Logout clears the cookie (tokens cannot be revoked before expiry).
- Mutating requests (POST/PUT/PATCH/DELETE) must be JSON and their origin must match `APP_URL`; enforced by the global auth guard.
- Login is rate-limited in memory (5 attempts/minute per IP), trusting a single proxy hop for the reverse proxy.
- Configuration env vars are validated at startup with Zod; request bodies, params and queries are validated with Zod schemas via Nest's `StandardSchemaValidationPipe`. Request schemas and API types shared with the frontend live in `@perch/shared`.
- URL validation: `http`/`https` only, max 2048 chars. SSRF is not prevented because the admin needs to monitor internal addresses; access is gated by auth.
- Errors are logged without secrets; target response bodies are not stored.

### 4.6 Frontend (Vue)

- Vue 3 Composition API (`<script setup>`) + TypeScript + Vite + `vue-router`.
- UI uses Nuxt UI (as a Vue component library, not Nuxt/SSR) + Tailwind CSS v4, with icons from Lucide. Dashboard pages use the Nuxt UI dashboard layout (`UDashboardGroup`, `UDashboardSidebar`, `UDashboardPanel`, `UDashboardNavbar`). Server state uses TanStack Vue Query (queries, polling, mutations and cache invalidation). Pinia holds auth/session state. Data fetching still uses native `fetch`; no Axios. Charts use `UChart` backed by `@tanstack/charts`; client-side table pagination uses `@tanstack/vue-table`. Action success/error feedback uses toasts; persistent page states (load failure, not found, monitor down) stay inline.
- Light/dark theme uses Nuxt UI color mode (follows system preference by default and persists the choice in localStorage); theme options live in the sidebar account dropdown, and the login page has a quick toggle.
- Routes:

| Route | Contents |
|---|---|
| `/login` | Login form (`UAuthForm`), outside the dashboard layout |
| `/` | Overview: KPI cards, enabled-monitor status donut chart, needs-attention list, recently checked table |
| `/monitors` | Monitor list with search/status filters, paginated table (10 rows/page), add/edit (dialog)/delete actions |
| `/monitors/:id` | Detail: status, uptime, recent latency chart, paginated last 100 checks table, edit (dialog)/delete |

- On load, the Pinia auth store checks the session via `GET /api/auth/me`; the router guard redirects to `/login` when there is no session. A 401 from any Vue Query request clears the auth store and query cache, then redirects to `/login`.
- Polling: Overview and Monitors every 30 seconds; Monitor detail every 5 seconds so the latency chart updates shortly after each 60-second check. No WebSocket/SSE.

## 5. Data model

**Monitor**

| Column | Type | Notes |
|---|---|---|
| id | integer PK | autoincrement |
| name | text | 1–100 chars |
| url | text | http/https, ≤2048 |
| enabled | boolean | default true |
| status | text | `pending` / `up` / `down`, default `pending` |
| consecutive_failures | integer | default 0 |
| last_checked_at | datetime | nullable |
| down_since | datetime | nullable |
| created_at, updated_at | datetime | UTC |

**Check**

| Column | Type | Notes |
|---|---|---|
| id | integer PK | autoincrement |
| monitor_id | integer FK | cascade delete |
| ok | boolean | |
| status_code | integer | nullable |
| latency_ms | integer | nullable |
| error | text | nullable, truncated |
| checked_at | datetime | index `(monitor_id, checked_at)` |

SQLite runs with WAL and `busy_timeout`; the API process is the only writer. There is no incident, session, or settings table. Drizzle migrations live in `api/drizzle/` (committed) and are applied automatically on API startup.

## 6. API

All under `/api`, JSON. Errors use the standard NestJS format (`statusCode`, `message`).

| Method | Path | Purpose |
|---|---|---|
| POST | `/auth/login` | Set session cookie |
| POST | `/auth/logout` | Clear session cookie |
| GET | `/auth/me` | Check session |
| GET | `/monitors` | List monitors + status, last latency, 24h/7d uptime |
| POST | `/monitors` | Create monitor |
| GET | `/monitors/:id` | Detail + last 100 checks + uptime |
| PATCH | `/monitors/:id` | Update name/URL/enabled |
| DELETE | `/monitors/:id` | Delete monitor and its checks |
| GET | `/health` | Public healthcheck (tests DB access) |

No pagination in v1; monitor and check lists are bounded by MVP size.

Monitor JSON shape (camelCase, dates as ISO 8601 UTC strings):
`{ id, name, url, enabled, status, consecutiveFailures, lastCheckedAt, downSince, lastLatencyMs, uptime24h, uptime7d, createdAt, updatedAt }`. `lastLatencyMs`, `uptime24h`, and `uptime7d` are nullable (percentage `0–100` for uptime). `GET /monitors/:id` returns the same fields plus `checks: [{ id, ok, statusCode, latencyMs, error, checkedAt }]`, newest first.

## 7. Deployment & configuration

The multi-stage Dockerfile builds `web` then `api`; the final image only contains the API build + `web/dist`. Compose runs one `app` service, publishes port 3000, and mounts the `perch-data` volume at `/data`.

| Env | Required | Default | Purpose |
|---|---|---|---|
| `ADMIN_EMAIL` | yes | — | Login email |
| `ADMIN_PASSWORD` | yes | — | Login password (min 12 chars) |
| `SESSION_SECRET` | yes | — | JWT signing key (≥32 chars) |
| `APP_URL` | yes | — | Public URL, for webhook links, origin check, Secure cookie |
| `ALERT_WEBHOOK_URL` | no | — | Webhook target |
| `DATA_DIR` | no | `/data` | SQLite file location |

Constants in code (not env): 60-second interval, 10-second timeout, threshold 3 failures, concurrency 10, retention 7 days, limit 100 recent checks, session TTL 7 days.

- Healthcheck uses `/api/health`.
- Backup = copy the SQLite file from the volume (preferably with the container stopped or via sqlite backup).
- Logs to stdout (startup, tick errors, webhook failures); no metrics/tracing in MVP.

## 8. Testing

- **Backend unit:** check result classification (2xx, non-2xx, timeout, network error), state machine + alert dedup, uptime calculation, retention cutoff, URL validation.
- **Backend integration:** auth + CRUD endpoints with a temporary SQLite DB; one checker run against a local HTTP server and a fake webhook receiver.
- **Manual smoke:** `docker compose up` from scratch, log in, add a monitor, stop/start the target server, confirm exactly 1 `down` webhook then 1 `up`, restart the container and data persists, refresh at `/monitors/1` does not 404.
- No browser E2E (Playwright) and no frontend tests in MVP.

## 9. Milestones

| # | Deliverable | Done when |
|---|---|---|
| M0 | Scaffold `api/` + `web/`, multi-stage Dockerfile, Compose, `/health` | `docker compose up` serves the Vue page and healthcheck is OK |
| M1 | Schema + migrations, auth, monitor CRUD | Auth & CRUD tests pass |
| M2 | Scheduler, checker, state machine, uptime, retention | State/uptime unit tests pass; checks are stored |
| M3 | Vue UI: login, dashboard, form, detail, router guard | Flow from adding a monitor to seeing status works in the browser |
| M4 | Down/recovery webhook | Stopping/starting the target server triggers exactly 1 alert each |
| M5 | Production Compose, README, backup notes, smoke test | Compose from scratch passes the acceptance criteria |

Rough total estimate: ~5 working days.

## 10. Shortcuts & upgrade paths

| Shortcut | Ceiling | Upgrade path |
|---|---|---|
| In-process scheduler, fixed 60-second interval | Two API replicas = duplicate checks & alerts; tick can overrun with many monitors | Split worker + queue, per-monitor intervals |
| Single-file SQLite | Single node, limited concurrent writes | Postgres |
| Uptime from raw checks | Queries slow down as monitors/history grow | Hourly/daily rollups |
| Single best-effort webhook | Alert can be lost on a crash between commit and send, or when the webhook is down | Outbox table + retry/backoff |
| Admin via env, stateless cookie | Single user, password change = restart, logout does not revoke a stolen token before 7 days | User table + session revocation |
| Vue SPA without SSR | Pages are not SEO-friendly | Prerender/Nuxt if public pages are needed later |
| No Axios | Data fetching stays on the native `fetch` wrapper | Add an HTTP client if request features grow |
| Client-side pagination/charts | Recent checks are capped at 100 (~100 minutes), so the latency chart is not a 7-day view; large lists are handled in the browser | Server-side summary/history endpoints, cursor pagination |
| No browser E2E | UI regressions caught manually | Playwright |

## 11. Assumptions & open decisions

- "Monitoring" = HTTP/HTTPS uptime. If host metrics (CPU/RAM/disk) are needed, the architecture differs (agent + time-series DB).
- A generic webhook is enough for alerts; dedicated Slack/Discord/Telegram formats come later.
- Single admin is enough; public status page and multi-user go on the post-MVP roadmap.
- Latest versions and APIs of NestJS, Vue, Vite, and Drizzle will be verified during implementation.
