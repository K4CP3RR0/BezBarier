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

Mapa korzysta z własnej instancji OSRM. Miastem pilotażowym i domyślnym
środkiem mapy jest Bydgoszcz. Wyciąg OpenStreetMap obejmuje całe
województwo kujawsko-pomorskie, także okolice miasta. W katalogu repozytorium
uruchom poniższe polecenia z włączonym Dockerem i pluginem Compose.

```powershell
New-Item -ItemType Directory -Force .routing-data
curl.exe --fail --location https://download.geofabrik.de/europe/poland/kujawsko-pomorskie/kujawsko-pomorskie-latest.osm.pbf -o .routing-data/region.osm.pbf
docker compose -f compose.routing.yml run --rm routing-prepare
docker compose -f compose.routing.yml up -d walking-router
curl.exe --fail "http://127.0.0.1:5000/route/v1/foot/18.0000,53.1217;18.0084,53.1235?overview=false"
```

Frontend uruchomiony na hoście łączy się z OSRM pod `127.0.0.1:5000` (pieszy)
oraz `127.0.0.1:5001` (wózek, gdy przygotujesz graf wheelchair).
Jeśli zmieniasz region lub odświeżasz wyciąg OSM, zatrzymaj `walking-router`
(i `walking-router-wheelchair`) przed ponownym przygotowaniem grafu.
We wspólnej sieci Dockera ustaw `WALKING_ROUTER_IN_DOCKER=true` w środowisku
kontenera frontendu (hosty `walking-router` / `walking-router-wheelchair`).

Profil dostępności `WHEELCHAIR` woła graf wheelchair (omija `highway=steps` w OSM).
Przygotowanie (ten sam mały PBF, osobny katalog danych):

```powershell
New-Item -ItemType Directory -Force .routing-data-wheelchair
docker compose -f compose.routing.yml --profile prepare-wheelchair run --rm routing-prepare-wheelchair
docker compose -f compose.routing.yml up -d walking-router-wheelchair
```

Omijanie **zgłoszonych** barier w aplikacji to osobna warstwa (ostrzeżenia przy trasie);
sam OSRM nie zna statusów z Postgresa.

### Wyszukiwanie adresów i miejsc

Po pobraniu tego samego wyciągu OSM uruchom import do Nominatim
(`IMPORT_STYLE=address` — ulice/numery, szybciej niż `full`).
```powershell
docker compose -f compose.routing.yml --profile search up -d place-search
docker compose -f compose.routing.yml logs -f place-search
```
Pierwszy import może potrwać (czekaj na „ready to accept requests”).
Wolumen `nominatim-data` zachowuje bazę. Test:
`curl "http://127.0.0.1:8080/search?q=Bydgoszcz&format=jsonv2&limit=1"`.
Frontend na hoście → `127.0.0.1:8080`. W Dockerze (prod): ta sama sieć
`bezbarier_app-net` + `PLACE_SEARCH_IN_DOCKER=true` na kontenerze frontu.

## Stan projektu

**Działa**

- Nest + Drizzle + migracje/seed
- Better Auth (signup/login; maile reset/verify → Resend / fallback logi Nest)
- API barier / weryfikacji / uploadów / voice notes / ról
- Front: `/logowanie`, `/mapa` (Leaflet + lista), `/profil`, RequireAuth

**Do zrobienia**

- Własna domena nadawcy w Resend (prod)
- E2E w CI — workflow `.github/workflows/e2e.yml` (self-hosted; lokalnie nadal można `E2E_LIVE=1`)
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
