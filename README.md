# University Tutoring Course Project

This repository contains a small educational tutoring-platform demo.

## Assumptions

- The source checklist is `documentation/cheaklist.md` because no root `CHECKLIST.md` exists; this task maps PHASE 0/1 to checklist sections 0/1. Pilot research, business baselines, approvals, and operational evidence are outside this course-project scope.
- Phase 2 means sections 2 and 2.1, Architecture and Environments and CI/deployment/operations, of `documentation/cheaklist.md`; section 3 onward remains outside this implementation.
- Phase 3 UX artifacts are course drafts; Persian is the default UI language, English strings are an optional locale, and Jalali date selection maps to UTC instants using Asia/Tehran.
- This is a local university course project, not a production service; payments are mock-only and no real money, provider credentials, KYC, legal review, or staging deployment are in scope.
- Section 4 uses RESTRICT for financial/audit/history links, SET NULL for optional actor links, CASCADE only for user-role links and university aliases, and soft-deletes users/listings rather than deleting history.
- State-machine endpoints map booking actors from participant IDs; learners start/refund payments, tutors release them, and moderator/finance/system-only transitions without endpoints remain specified and unit-tested only.
- Users self-confirm that they are at least 18 when registering; the confirmation is stored with the account.
- The project policy page is informational coursework, not legal advice or legally approved policy.
- Accounts created before age confirmation was added can sign in only to record the confirmation at `POST /api/users/confirm-age`; all other authenticated API routes remain unavailable until then.
- Verification links expire after 24 hours; resend requests are limited to 3 per normalized email and 10 per IP per 15 minutes, and login is limited to 5 attempts per identity and 20 per IP per 15 minutes. These course-project limits use process memory; development verification links are logged to the API console.
- Login cookies use `SameSite=Lax`, `HttpOnly`, and `Secure` in production, expire after 7 days absolute or 30 minutes idle, and state-changing cookie requests require the configured same-origin `Origin`.
- Password-reset links expire after 1 hour; development reset links and password-change notices are logged to the API console, with no external mail provider configured.
- Authorization uses `Role`/`UserRole` records and fixed role permissions; roles are seeded/backfilled by migration, and suspended accounts retain all data and evidence.
- Account deletion anonymizes current login/profile fields and hides listings/reviews, while retaining historical transaction snapshots and financial/dispute evidence.
- Newly created demo resource listings start with stock 1 because the current create form has no stock field.
- Coursework acceptance uses local tests, builds, and code review; the CI workflow is defined but not remotely run, and staging proof, external owner sign-offs, and production runbooks are outside scope.
- No pilot or external recruitment is planned; any local demo using seeded accounts is a software walkthrough, not research or demand validation.
- No real tutor/learner interviews are conducted for this coursework; seeded accounts and automated tests are not research evidence.
- Local Docker services are optional coursework conveniences. Redis queues, locks, rate limits, and cache are optional infrastructure with no correctness dependency; S3-compatible private storage is disabled unless enabled, and marketplace upload/download flows are not exposed. The CI workflow and deployment/backup examples are coursework artifacts only; no cloud deployment, backup drill, or external alerting is claimed.

## Local setup

Requires Node.js, pnpm, and Docker Compose for the local data services.

```powershell
pnpm install --frozen-lockfile
Copy-Item api\.env.example api\.env
Copy-Item web\.env.example web\.env.local
pnpm db:up
pnpm db:migrate
pnpm db:seed
```

Redis is disabled by default so the API can start without the optional Redis
service. Set `REDIS_ENABLED=true` in `api\.env` when Redis is running to enable
the queue, lock, rate-limit, and cache helpers. S3-compatible storage is also
disabled by default; set `S3_ENABLED=true` when MinIO is running.

Run the API and web app in separate terminals with `pnpm dev:api` and
`pnpm dev:web`. The web app is at `http://localhost:3000`; the API is at
`http://localhost:3001`. Interactive API documentation is at
`http://localhost:3001/api/v1/docs`, with the OpenAPI JSON at
`http://localhost:3001/api/v1/openapi.json`. Mailpit's inbox is at `http://localhost:8025`; MinIO's local console is at
`http://localhost:9001`. These containers are available for coursework
experiments; the current app logs email verification links and does not yet
upload files to MinIO.

The local database seed is repeatable and creates the sample university, course,
admin, tutor, and learner. Checkout always uses the fake payment provider.
Real credentials are never committed. The checked-in environment files contain
safe local defaults or placeholders; staging/production secrets must come from
the environment's secret store and are not provisioned by this project.

Available checks and operations:

- `pnpm test` — API unit tests
- `pnpm typecheck` — TypeScript checks for shared, API, and web workspaces
- `pnpm lint` — ESLint checks for TypeScript source
- `pnpm format` — format TypeScript source with Prettier
- `pnpm format:check` — check TypeScript source formatting without changing files
- `pnpm build` — builds shared, API, and web workspaces
- `pnpm db:validate`, `pnpm migrate`, `pnpm seed` — Prisma validation and local database setup (`db:migrate`/`db:seed` are aliases)
- `pnpm start`, `pnpm start:web` — start the built API and web applications (`start:api` is an API alias)

The pull-request workflow is defined in `.github/workflows/ci.yml`; it has not
been run by GitHub as part of this coursework task.

## Live smoke test

These optional local checks require Docker Desktop with Compose. The API tests
prove that Redis and S3 can be disabled; these commands check the actual local
services. In PowerShell, from the repository root:

```powershell
pnpm install --frozen-lockfile
Copy-Item api\.env.example api\.env
Copy-Item web\.env.example web\.env.local
pnpm db:up
pnpm migrate
pnpm seed
```

In the terminal used to start the API, enable both optional services:

```powershell
$env:REDIS_ENABLED = "true"
$env:S3_ENABLED = "true"
pnpm dev:api
```

In a second terminal, check the API and Redis, then MinIO:

```powershell
curl.exe --fail --silent --show-error -i http://localhost:3001/health
pnpm --filter api exec node -e "const Redis = require('ioredis'); const redis = new Redis('redis://localhost:6379'); redis.ping().then(console.log).finally(() => redis.quit())"
$env:S3_ENDPOINT = "http://localhost:9000"
$env:S3_ACCESS_KEY_ID = "course-local"
$env:S3_SECRET_ACCESS_KEY = "course-project-only"
pnpm --filter api exec node -e "const { S3Client, ListBucketsCommand } = require('@aws-sdk/client-s3'); const client = new S3Client({ endpoint: process.env.S3_ENDPOINT, region: 'us-east-1', forcePathStyle: true, credentials: { accessKeyId: process.env.S3_ACCESS_KEY_ID, secretAccessKey: process.env.S3_SECRET_ACCESS_KEY } }); client.send(new ListBucketsCommand({})).then(({ Buckets }) => console.log(Buckets)).finally(() => client.destroy())"
```

Local Docker services and database migrations/seeding have not been run or
verified in the current environment.

See [docs/deployment.md](docs/deployment.md) for the course-sized deployment,
rollback, and database-backup examples.
