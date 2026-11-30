# BezBarier

Aplikacja do zgłaszania i weryfikacji barier dostępności (mapa, lokalizacja PostGIS, auth).

| | |
| --- | --- |
| Frontend (prod) | https://bezbarier.kacpercichorski.tech |
| Backend (prod) | https://bezbarier-backend.kacpercichorski.tech |
| Schemat DB | [DBML / dbdiagram](https://dbdiagram.io/d/BazaBezBarier-6ae9d2cac7dad92865fff38d) |

## Stack

| Część | Tech |
| --- | --- |
| `frontend/` | Next.js 16, React 19, Tailwind, pnpm |
| `backend/` | NestJS 12 (ESM), `pg` Pool + Drizzle, pnpm |
| Baza | PostgreSQL + PostGIS (`192.168.2.205`, dostęp przez Twingate) |
| Auth | Better Auth (Nest + front) |
| ORM | Drizzle (`backend/drizzle/`) |

## Struktura repo

```text
BezBarier/
├── frontend/          # Next.js
├── backend/           # NestJS
├── .github/workflows/ # build + deploy (GHCR → self-hosted)
├── docker-compose.dev.yml
├── AGENTS.md          # handoff dla agentów / szczegółowy kontekst
└── README.md
```

## Wymagania

- Node.js + **pnpm**
- Dostęp do bazy przez **Twingate** (resource TCP `192.168.2.205:5432`)
- Lokalnego PostGIS w Dockerze **nie wymagamy** na co dzień (problemy WSL); opcjonalnie jest `docker-compose.dev.yml`

## Setup — backend

```bash
cd backend
cp .env.example .env   # uzupełnij DATABASE_PASSWORD i BETTER_AUTH_SECRET
pnpm install
```

`backend/.env` (wzór — prawdziwe hasła tylko lokalnie, nie commituj):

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
```

**Twingate musi być włączony** przed startem Nesta.

### Migracja + seed (kolejność)

Konto `bezbarier_app` musi mieć `CREATE` na bazie oraz prawa do tabel (`SELECT/INSERT/UPDATE/DELETE`).

```bash
cd backend
pnpm db:migrate
pnpm db:seed
pnpm run start:dev
```

### Happy path e2e (opcjonalnie)

Backend musi działać lokalnie:

```bash
# terminal 1
pnpm start

# terminal 2 (PowerShell)
$env:E2E_LIVE="1"
pnpm test:e2e -- test/happy-path.e2e-spec.ts
```

Health check: `GET http://localhost:4000/health/db` → `{ ok, postgis }`

## Setup — frontend

```bash
cd frontend
pnpm install
pnpm dev
```

`frontend/.env.local`:

```env
NEXT_PUBLIC_API_URL=http://localhost:4000
```

> Landing woła `GET /health/db` przez `lib/api.ts`. Na produkcji: bake `NEXT_PUBLIC_API_URL` + CORS w Nest pod domenę frontu.

### Trasowanie piesze

Mapa korzysta z własnej instancji OSRM. W katalogu z wyciągiem OpenStreetMap
`region.osm.pbf` przygotuj graf profilem pieszym, a potem uruchom usługę.

```powershell
$image = "ghcr.io/project-osrm/osrm-backend:v6.0.0"
$data = "${PWD}:/data"
docker run --rm -v $data $image osrm-extract -p /opt/foot.lua /data/region.osm.pbf
docker run --rm -v $data $image osrm-partition /data/region.osrm
docker run --rm -v $data $image osrm-customize /data/region.osrm
docker run --rm -p 127.0.0.1:5000:5000 -v $data $image osrm-routed --algorithm mld /data/region.osrm
```

Frontend uruchomiony na hoście łączy się z OSRM pod `127.0.0.1:5000`.
We wspólnej sieci Dockera nazwij usługę `walking-router` i ustaw
`WALKING_ROUTER_IN_DOCKER=true` w środowisku kontenera frontendu.
Profil pieszy wyznacza przebieg po sieci OpenStreetMap. Omijanie zgłoszonych
barier i dopasowanie do profilu dostępności wymagają dodatkowej logiki.

## Stan projektu

**Działa**

- Nest + Drizzle + migracje/seed
- Better Auth (signup/login; maile reset/verify w logach Nest — bez SMTP)
- API barier / weryfikacji / uploadów / voice notes / ról
- Front: `/logowanie`, `/mapa` (Leaflet + lista), `/profil`, RequireAuth

**Do zrobienia**

- SMTP (prawdziwy mail reset/verify)
- E2E w CI (teraz tylko `E2E_LIVE=1` lokalnie)
- Nawigacja tras / bogatszy UX mapy

## Schemat bazy (skrót)

- Better Auth: `user`, `session`, `account`, `verification`
- Domena: `roles`, `user_roles`, `user_accessibility_profiles`, `barrier_categories`, `barrier_statuses`, `barriers`, `voice_notes`, `barrier_verifications`
- `barriers.location` / `voice_notes.location` = `GEOGRAPHY(POINT,4326)`
- Anty-duplikat ~10 m: `ST_DWithin`

## Deploy

- CI: merge/push do `master` → build obrazów GHCR → self-hosted pull (`.github/workflows/deploy.yml`)
- Na serwerze: `/opt/bezbarier` (compose **nie jest w git**)
- Kontener backendu musi dostać zmienne `DATABASE_*` (sam `DATABASE_URL` nie wystarczy przy obecnym kodzie)
- Restart bez pusha: `cd /opt/bezbarier && docker compose up -d --force-recreate backend`

Baza produkcyjna nie jest publiczna — tylko przez Twingate.

## Git

- Zmiany na `master` przez PR (admin może bypass)
- Commity (Conventional Commits, opis po angielsku, bez kropki):

```text
<type>(<scope>): <short description>
```

`type`: `feat` | `fix` | `chore` | `ci` | `docs` | `refactor` | `test`  
`scope` (opcjonalnie): `backend` | `frontend` | `docker` | `db` …

```text
feat(backend): add PostgreSQL connection pool and db health check
fix(frontend): correct API base URL for production
chore(backend): update .env.example database variables
ci: retrigger deploy after compose fix
```

Więcej kontekstu operacyjnego: [`AGENTS.md`](./AGENTS.md).
