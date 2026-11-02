# University Tutoring Course Project

This repository contains a small educational tutoring-platform demo.

## Assumptions

- The source checklist is `documentation/cheaklist.md` because no root `CHECKLIST.md` exists; this task maps PHASE 0/1 to checklist sections 0/1. Pilot research, business baselines, approvals, and operational evidence are outside this course-project scope.
- Phase 2 means section 2, Architecture and Environments, of `documentation/cheaklist.md`; section 2.1 deployment/operations and section 3 onward remain outside this implementation.
- This is a local university course project, not a production service; payments are mock-only and no real money, provider credentials, KYC, legal review, or staging deployment are in scope.
- Users self-confirm that they are at least 18 when registering; the confirmation is stored with the account.
- The project policy page is informational coursework, not legal advice or legally approved policy.
- Accounts created before age confirmation was added can sign in only to record the confirmation at `POST /api/users/confirm-age`; all other authenticated API routes remain unavailable until then.
- Newly created demo resource listings start with stock 1 because the current create form has no stock field.
- Coursework acceptance uses local tests, builds, and code review; CI, staging proof, external owner sign-offs, and production runbooks are outside scope.
- No pilot or external recruitment is planned; any local demo using seeded accounts is a software walkthrough, not research or demand validation.
- No real tutor/learner interviews are conducted for this coursework; seeded accounts and automated tests are not research evidence.
- Local Docker services are optional coursework conveniences. Redis queues, locks, rate limits, and cache are optional infrastructure with no correctness dependency; the S3-compatible private-storage service is wired, but marketplace upload/download flows are not exposed. CI, deployments, backups, alerts, and production operations are out of scope.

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
the queue, lock, rate-limit, and cache helpers.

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

Available checks and operations:

- `pnpm test` — API unit tests
- `pnpm typecheck` — TypeScript checks for shared, API, and web workspaces
- `pnpm lint` — ESLint checks for TypeScript source
- `pnpm format` — format TypeScript source with Prettier
- `pnpm build` — builds shared, API, and web workspaces
- `pnpm db:validate`, `pnpm db:migrate`, `pnpm db:seed` — Prisma validation and local database setup
- `pnpm start:api`, `pnpm start:web` — start built applications

The production CI/deployment checklist is intentionally not implemented for
this local demo.
