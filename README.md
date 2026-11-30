# University Tutoring Course Project ("Hamclass")

This repository contains a small educational tutoring-platform demo:

- `api/` - NestJS + Prisma REST API
- `web/` - Next.js web app
- `packages/shared/` - shared TypeScript contracts and utilities
- `docker-compose.yml` - **PostgreSQL only** (plus an optional Mailpit profile)

The API and web app run on the host with `pnpm dev:api` and `pnpm dev:web`.
They are deliberately **not** containerized.

## Assumptions

- This is a local university course project, not a production service. Payments
  are mock-only; there are no real payment, email, SMS, storage, or analytics
  providers, and no production-readiness, legal, or compliance claim is made.
- PostgreSQL is the only required Docker service. Redis and S3/MinIO are not
  needed: both are disabled by default (`REDIS_ENABLED=false`,
  `S3_ENABLED=false`) and the API falls back gracefully. No Redis or MinIO
  containers are defined.
- The Docker database publishes host port **5434** because this machine already
  uses 5432 and 5433 for local PostgreSQL installations.
- Database credentials (`postgres` / `tutoring123` / database `tutoring`) are
  development-only. The database is disposable and can be rebuilt at any time.
- The default image is `postgres:17-alpine`. `POSTGRES_IMAGE` overrides it so a
  local cache or a Docker Hub mirror can be used.
- Mailpit is optional and lives behind the Compose profile `extras`. The
  application currently logs verification/reset links to the API console and
  does not send SMTP, so Mailpit is not required for the demo.
- Seeded passwords are demo-only. The `unverified_user` and `suspended_user`
  accounts intentionally cannot sign in: email verification and active status
  are required by the existing login contract (covered by unit tests).
- The repo's source checklist is `documentation/cheaklist.md`.
- Phase 14 assumes a single API instance with PostgreSQL only: email retries,
  funnel/operational analytics, and unsubscribe tokens run in-process, and
  there is no external queue, APM/alerting sink, support-desk, or real email
  provider integration.
- "Verified" in this README means observed on 2026-11-19 against the real
  `postgres:17-alpine` container. Anything not run is marked as such.

## Prerequisites

- Node.js 18+ and pnpm (Corepack is fine)
- Docker Desktop with Compose v2 (`docker compose`)
- PowerShell (commands below are PowerShell)

## Quick start (from scratch, PowerShell)

1. Start Docker Desktop and wait until `docker info` succeeds.
2. Install dependencies and create the local environment files:

```powershell
pnpm install --frozen-lockfile
Copy-Item api\.env.example api\.env
Copy-Item web\.env.example web\.env.local
```

3. Start PostgreSQL and apply migrations + seed data:

```powershell
pnpm db:up
pnpm demo:setup
```

4. Run the API and the web app in two terminals:

```powershell
# Terminal 1
pnpm dev:api
```

```powershell
# Terminal 2
pnpm dev:web
```

URLs:

| What | URL |
| --- | --- |
| Web app | http://localhost:3000 |
| API health | http://localhost:3001/health |
| Swagger UI (short alias) | http://localhost:3001/docs |
| Swagger UI (canonical) | http://localhost:3001/api/v1/docs |
| OpenAPI JSON | http://localhost:3001/api/v1/openapi.json |
| Public universities | http://localhost:3001/api/universities?search= |
| PostgreSQL | `127.0.0.1:5434`, database `tutoring`, user `postgres`, password `tutoring123` |

`pnpm db:up` waits for the container healthcheck (`pg_isready`) before
returning. `pnpm demo:setup` runs `db:up`, `prisma migrate deploy`, and the
idempotent seed.

## Demo accounts

All accounts are seeded by `pnpm demo:setup`.

| Role | Username | Password | Notes |
| --- | --- | --- | --- |
| Super admin | `admin` | `admin123` | Admin console, moderation, settings |
| Tutor | `tutor_math` | `tutor123` | Owns the 10 seeded ads |
| Learner | `learner_physics` | `learner123` | Can request classes |
| Moderator | `moderator` | `moderator123` | Moderation/report queues |
| Support | `support_agent` | `support123` | User search, profiles and internal notes |
| Finance admin | `finance_admin` | `finance123` | Payouts/reconciliation |
| Unverified | `unverified_user` | `unverified123` | Login is rejected by design |
| Suspended | `suspended_user` | `suspended123` | Login is rejected by design |

All four operational roles are seeded. Support can read user profiles and add
internal notes but cannot suspend, moderate content, view finance, or change
settings. Finance settings require a second finance-admin or super-admin
approval. MFA for production administrators is out of scope for this course
project; sensitive actions instead require recent password confirmation.

Seed contents (idempotent, safe to run repeatedly):

- 15 active universities, including the required 11: University of Tehran,
  Semnan, Sharif, Amirkabir, Iran University of Science and Technology, Shahid
  Beheshti, Tarbiat Modares, K. N. Toosi, Allameh Tabataba'i, Kharazmi, Alzahra
  (Persian names + English aliases)
- 7 courses for University of Tehran
- 8 demo accounts and fixed roles
- 10 ads: 8 published, 1 paused, 1 hidden

## Database commands

| Command | What it does |
| --- | --- |
| `pnpm db:up` | `docker compose up -d db`, then waits for healthy |
| `pnpm db:down` | Stops the container, **keeps** the named volume/data |
| `pnpm db:reset` | `down -v`, fresh `up`, `migrate deploy`, seed (destroys data) |
| `pnpm db:logs` | Follows PostgreSQL container logs |
| `pnpm db:psql` | Opens `psql` inside the container |
| `pnpm db:migrate` | `prisma migrate deploy` against `api/.env` |
| `pnpm db:seed` | Runs the idempotent Prisma seed |
| `pnpm db:validate` | `prisma validate` |
| `pnpm db:check` | PASS/FAIL checks for extensions, migrations, seed data, triggers |
| `pnpm demo:setup` | `db:up` + migrate + seed |
| `pnpm smoke:api` | HTTP PASS/FAIL smoke test (API must be running) |

`docker compose down` (without `-v`) followed by `pnpm db:up` proves data
persistence. Use `pnpm db:reset` when you want a clean database.

### Connect with psql

```powershell
pnpm db:psql
```

Inside `psql` (quoted identifiers matter because Prisma table names are
CamelCase):

```sql
\dt
SELECT count(*) FROM "University";
SELECT status, count(*) FROM "Ad" GROUP BY status;
\q
```

You can also run a one-off query:

```powershell
docker compose exec db psql -U postgres -d tutoring -c '\dt'
```

## Environment files

Both the NestJS API and the Prisma CLI read **`api/.env`**:

- NestJS: `api/src/config/config.module.ts` calls `dotenv.config()` while the
  process runs with `api/` as its working directory (`pnpm --filter api ...`).
- Prisma CLI: `schema.prisma` lives in `api/prisma`, so Prisma loads `api/.env`.

The documented default is:

```dotenv
DATABASE_URL="postgresql://postgres:tutoring123@127.0.0.1:5434/tutoring"
```

There is intentionally no root `.env`. `api/.env` is git-ignored; only
`api/.env.example` is committed.

### Stale `DATABASE_URL` in Windows

`dotenv` and Prisma do **not** override an environment variable that is already
set in the shell or Windows environment. A stale value silently wins over
`api/.env`. Check and clear it before running migrations or the API:

```powershell
$env:DATABASE_URL
Remove-Item Env:DATABASE_URL -ErrorAction SilentlyContinue
```

Also check the machine/user environment if it keeps coming back:

```powershell
[Environment]::GetEnvironmentVariable('DATABASE_URL', 'User')
[Environment]::GetEnvironmentVariable('DATABASE_URL', 'Machine')
```

Restart the terminal after clearing it. The API log should show the URL
`127.0.0.1:5434`; Prisma prints the database it connects to.

## Switching the PostgreSQL image / Docker Hub mirror

The default image is `postgres:17-alpine`. Override it for this shell:

```powershell
$env:POSTGRES_IMAGE = "registry.example.com/library/postgres:17-alpine"
pnpm db:up
```

Use the exact image name your mirror provides. To make it permanent for the
current PowerShell profile, add the `$env:POSTGRES_IMAGE = ...` line to
`$PROFILE`.

If a pull fails, Docker prints the exact registry error once. This environment
observed Docker Hub returning:

```text
403 Forbidden
unexpected status from HEAD request to https://registry-1.docker.io/v2/library/postgres/manifests/17-alpine
```

The local image cache already contained `postgres:17-alpine`, so Compose used it
without pulling. The scripts do not retry pulls in a loop.

## Database layer notes

- The baseline migration `202610301000_init` is a generated snapshot of
  `schema.prisma`. It creates `Ad.courseTitle`, `Ad.normalizedCourseTitle`, and
  the other current columns. The historical
  `column "courseTitle" does not exist` failure came from an older baseline and
  is not reproducible from the current migration history.
- `20261102000100_trigram_indexes` enables `pg_trgm` before creating the GIN
  indexes. `docker/db-init/01-extensions.sql` also enables `pg_trgm`,
  `pgcrypto`, and `citext` when the volume is first initialized.
- Hand-written SQL is kept: CHECK constraints, immutable-ID triggers, append-only
  ledger triggers, balanced-ledger triggers, normalized email/username unique
  indexes, idempotency uniqueness, and trigram indexes.
- `prisma migrate diff --from-migrations ... --to-schema-datamodel ...` returns
  an empty migration, so migrations and `schema.prisma` are in sync.

## Checks

```powershell
pnpm db:validate
pnpm db:check
pnpm typecheck
pnpm lint
pnpm test
pnpm smoke:api   # requires pnpm dev:api in another terminal
```

`pnpm smoke:api` checks `/docs`, the public university list (including the short
`/api/universities?search=` alias), registration + email verification + login,
every seeded demo account, and a broad GET sweep for 500s.

## Troubleshooting

| Problem | Fix |
| --- | --- |
| `Cannot connect to the Docker daemon` | Start Docker Desktop and wait for it to finish starting |
| Port 5434 already in use | `Get-NetTCPConnection -LocalPort 5434`; stop the other process or change the port mapping **and** `DATABASE_URL` |
| Migration connects to 5433 or the wrong database | A stale `DATABASE_URL` is exported. Run `Remove-Item Env:DATABASE_URL`, then restart the terminal |
| `password authentication failed` | The volume was created with another password. `pnpm db:reset` recreates it from the Compose environment |
| `database "tutoring" does not exist` | The volume was initialized with different `POSTGRES_*` values. `pnpm db:reset` |
| Image pull fails | Use `POSTGRES_IMAGE` with a reachable mirror, or pre-pull/cache the image; do not loop the pull |
| Container is unhealthy | `pnpm db:logs`; check that no local PostgreSQL is bound to 5434 |
| Migration checksum/missing migration after editing SQL | The database is disposable: `pnpm db:reset` |
| Seed reports duplicates | Seed uses upserts; if it still fails, reset with `pnpm db:reset` |
| API cannot read the DB | Confirm `api/.env` exists, `$env:DATABASE_URL` is empty, and `pnpm db:check` passes |
| `pnpm db:psql` cannot find the container | `pnpm db:up` first; the container is `hamclass-db` |
| Mailpit not receiving mail | Not wired: the API logs links to its console. Mailpit is optional: `docker compose --profile extras up -d mailpit` |
| Swagger at `/docs` redirects | Expected: `/docs` redirects to `/api/v1/docs` |

## Scope notes

Redis, S3/MinIO, and SMTP are optional and not exercised by this Docker setup.
The API is started and tested with them disabled. Mailpit is defined but its
image was not pulled/verified in this environment. No real provider keys or
secrets are committed, nothing is pushed to a remote, and no production
deployment is claimed.

See [docs/deployment.md](docs/deployment.md) for course-sized deployment and
database-backup examples, [docs/STABILIZATION.md](docs/STABILIZATION.md) for the
fix history, and [DEMO.md](DEMO.md) for a walkthrough.
