# BezBarier — handoff dla agentów / devów

## Stack

- `frontend/` — Next.js 16, React 19, Tailwind, pnpm
- `backend/` — NestJS 12 (ESM), pnpm
- DB — PostgreSQL + PostGIS na osobnym serwerze (`192.168.2.205`)
- Auth (plan) — Better Auth (tabele w schemacie DBML / Drizzle)
- ORM — Drizzle (`backend/src/database/schema*`, migracje w `backend/drizzle/`)

> Next.js 16: przed zmianami w `frontend/` przeczytaj lokalne guide’y w `frontend/node_modules/next/dist/docs/` oraz `frontend/AGENTS.md` (auto-generowane reguły Next).

## Domeny (prod)

| Warstwa | URL / dostęp |
| --- | --- |
| Frontend | https://bezbarier.kacpercichorski.tech |
| Backend | https://bezbarier-backend.kacpercichorski.tech |
| Baza | **NIE publiczna** — Twingate, TCP `192.168.2.205:5432` |

## Co już działa

- Backend → Postgres (`DATABASE_*`) + Drizzle + SSL self-signed
- Migracje: `backend/drizzle/` → `pnpm db:migrate` (Twingate ON; konto musi mieć `CREATE` na DB)
- Seed: `pnpm db:seed` → `roles`, `barrier_categories`, `barrier_statuses`
- Health: `GET /health/db`
- CORS: `CORS_ORIGINS` (domyślnie localhost:3000 + prod front)
- Better Auth: `/api/auth/*` (email/password; reset/verify → Resend gdy `RESEND_API_KEY`, inaczej logi Nest)
- Prod mail: Resend, domena `kacpercichorski.tech` Verified → `RESEND_FROM=BezBarier <noreply@kacpercichorski.tech>`
- API: bariery, weryfikacje, uploady, voice notes, `GET/PUT` role użytkownika
- Front: landing, `/logowanie`, `/mapa` (Leaflet + lista + trasa piesza OSRM), `/profil`, RequireAuth
- OSRM: `compose.routing.yml` → serwis `walking-router`; front z `WALKING_ROUTER_IN_DOCKER=true`

## Kolejność setupu DB

1. Twingate ON + auth do `192.168.2.205`
2. Granty (admin DB): `GRANT CREATE ON DATABASE bezbarier TO bezbarier_app;`
3. `cd backend && pnpm db:migrate`
4. `pnpm db:seed`
5. `pnpm start` + front `pnpm dev`

## Czego NIE ma / słabe miejsca

- Pełne e2e w CI (jest live happy path za `E2E_LIVE=1`)
- Omijanie zgłoszonych barier / nawigacja pod profil dostępności (OSRM daje surową trasę pieszą)
- Nominatim (`place-search` w `compose.routing.yml`, profil `search`) — opcjonalnie na prod

## Schemat bazy

- DBML: https://dbdiagram.io/d/BazaBezBarier-6ae9d2cac7dad92865fff38d
- Kluczowe:
  - Better Auth: `user`, `session`, `account`, `verification`
  - Domena: `roles`, `user_roles`, `user_accessibility_profiles`, `barrier_categories`, `barrier_statuses`, `barriers`, `voice_notes`, `barrier_verifications`
- `barriers.location` / `voice_notes.location` = PostGIS `GEOGRAPHY(POINT,4326)`
- Anty-duplikat ~10 m przez `ST_DWithin`

## Env — lokalny backend (`backend/.env`)

Skopiuj z `backend/.env.example`. **Twingate musi być ON**, zanim odpalisz Nest.

```env
PORT=4000
DATABASE_HOST=192.168.2.205
DATABASE_PORT=5432
DATABASE_USER=bezbarier_app
DATABASE_PASSWORD=
DATABASE_NAME=bezbarier
BETTER_AUTH_SECRET=
BETTER_AUTH_URL=http://localhost:4000
CORS_ORIGINS=http://localhost:3000,https://bezbarier.kacpercichorski.tech
STORAGE_DIR=./storage
RESEND_API_KEY=
RESEND_FROM=BezBarier <onboarding@resend.dev>

```

Lokalnie bez klucza Resend maile auth idą do logów Nest. Na prod: własny `noreply@…`.

Frontend (`frontend/.env.local`):

```env
NEXT_PUBLIC_API_URL=http://localhost:4000
```

## Prod (`/opt/bezbarier` na serwerze)

- Główny Compose app **nie jest w git** — żyje tylko na serwerze; `compose.routing.yml` **jest w git**
- Host `.env`: m.in. `DB_*`, `DATABASE_*`, `BETTER_AUTH_*`, `CORS_*`, `RESEND_API_KEY`, `RESEND_FROM`
- Kontener backendu musi dostać `DATABASE_*` (nie wystarczy sam `DATABASE_URL` przy obecnym kodzie)
- Frontend: `WALKING_ROUTER_IN_DOCKER=true` (host `walking-router`)
- `walking-router` musi być na `bezbarier_app-net` z aliasem `walking-router` (patrz `compose.routing.yml` → `networks.app-net`); inaczej front ma `bad address` / 503 tras
- Restart bez pusha: `cd /opt/bezbarier && docker compose up -d --force-recreate backend`
- Routing: `docker compose -f compose.routing.yml up -d walking-router`
- Deploy CI: push/merge do `master` → GHCR → self-hosted pull (`.github/workflows/deploy.yml`)
- Lokalny serwis `db` w compose prod jest zbędny, jeśli używacie zewnętrznego `192.168.2.205`

## Git workflow

- **Agenci / AI:** nie tworzą commitów samodzielnie — tylko na wyraźną prośbę użytkownika. Nie zmieniają `user.name` / `user.email` i nie ustawiają siebie (ani Cursor/AI) jako autora ani committera.
- Branch protection / ruleset na `master`: reszta tylko przez PR
- Repository admin może bypass (bezpośredni push)
- Konwencja commitów (Conventional Commits, opis po angielsku, bez kropki na końcu):

```text
<type>(<scope>): <krótki opis po angielsku / bez kropki na końcu>
```

- **type:** `feat` | `fix` | `chore` | `ci` | `docs` | `refactor` | `test`
- **scope:** `backend` | `frontend` | `docker` | `db` … (opcjonalny, np. czyste `ci:`)

Przykłady:

```text
feat(backend): add PostgreSQL connection pool and db health check
fix(frontend): correct API base URL for production
chore(backend): update .env.example database variables
ci: retrigger deploy after compose fix
```
