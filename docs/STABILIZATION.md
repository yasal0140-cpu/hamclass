# Hamclass Stabilization

This document records the stabilization passes on the Hamclass codebase (a peer
tutoring marketplace, university course project). Sections 1-7 describe the
earlier host-only pass (local PostgreSQL on `127.0.0.1:5433`, no Docker, no
Redis/MinIO/mail). **Section 8 supersedes the database status** with the
Docker-only PostgreSQL re-verification on 2026-11-19.

Everything below separates **[verified]** (actually executed and observed) from
**[written only]**.

## 1. Timeline of the history (from `git log --stat --reverse`)

| Phase | Commits (approx.) | What it did | Agent-style conventions observed |
| --- | --- | --- | --- |
| Setup | `723d057`, `12aaa81`, `6f2244e` | Initial MVP: NestJS API skeleton, Prisma schema, first migration, Session/PasswordReset models, unit tests. | Single flat module layout, checklist started. |
| Phase 0/1 (docs/analytics) | `a102fc0` … `13737bd` | University directory foundation, privacy metrics contract, JWT secret enforcement, planning docs. | Contract-first naming (`packages/shared`), doc-heavy commits. |
| Phase 2 (shared API/local) | `d054975` … `112236e` | Seed command wiring, Redis/S3/tooling "foundations", CI workflow, env templates. | Optional services introduced but assumed present; `.env.development/.staging/.production` example split. |
| Phase 3 (design) | `877f65e` … `8958638` | Wireframes, Persian RTL screens, Jalali dates, filter tests. | Design tokens in `design/hamclass-ui`, shared "states" module. |
| Phase 4 (ledger) | `bc894fe` … `b46d0ec` | Double-entry ledger, CHECK constraints, append-only triggers, transactional state machines. | Hand-written SQL in `migrations/20261103xxxx_phase4_*`. |
| Phase 5 (auth) | `cbc1dcc` … `503bf8f` | Signup, consent, argon2 hashing, throttled login, cookie sessions, reset, RBAC, export/deletion. | Guards per role (`admin.guard`, `finance-admin.guard`), session cookie helpers. |
| Phase 6/7 (profile/ads) | `5cd4015` … `243d98d` | Avatar upload, university merge queue, ad CRUD + state machine, SSR ad detail. | `university` free-text field still on `User` (legacy) next to `universityId`. |
| Demo/frontend | `0db155f` … `da0c3e2` | Demo seed + DEMO.md, UI kit, pages (ads list/detail, register, auth, create ad, dashboard), university list fixes. | Web fetches API directly; base URL/port drift appears here. |
| Docs + fixes | `a44f9c3`, `0ea0b3a`, `1ecf3d6`, `50fa37d`, `91254ad`, `621f766` | API endpoint list doc, ad/booking validation fixes, Phase 8 discovery/search, Phase 9 requests/scheduling, Phase 10 payments/ledger/payouts, Phase 11 reviews/reports/moderation. | Larger modules (payments, reviews, reports) added quickly; only tested with mocks. |
| UI redesign | `853070f`, `b02f78a`, `da36e10` | Design tokens, shared UI kit (Button/Card/Select/…), redesign. | Kept in `design/hamclass-ui` + `web/src` components. |
| Phase 12 (resources) | `97b849b` … `112a44c` | Digital resource marketplace: schema + migration, quarantine scanner, private storage, checkout, downloads, dashboards. | Local-disk storage adapter added (`api/private-storage`). |
| Migration repair (pre-stabilization) | `803ef29` … `cf5f966` | Rebuilt `202610301000_init` as a generated baseline, fixed trigram indexes migration, removed superseded data migrations, repaired seed import. | Left the DB layer in a state where `migrate deploy` could succeed — this pass verified it. |

### Conflicting agent conventions

- **Two university fields on `User`**: legacy free-text `university` column plus
  the normalized `universityId` relation. Kept both (schema is the intended
  design); the free-text field is only a display snapshot now.
- **Two password hashers**: `bcrypt` (seed) and `argon2` (new users).
  `user.service.validateUser` accepts both; seeded bcrypt hashes verified.
- **Trigram indexes both in schema.prisma (`map:`) and hand-written SQL** —
  reconciled by keeping the hand-written `20261102000100` migration and making
  the baseline not duplicate them.
- **Web ↔ API transport**: direct browser → API calls with configurable base
  URL; dev proxy also exists. See §5.

## 2. Suspicious spots found while reading history

1. `Ad.courseTitle` referenced by the trigram migration but (historically) not
   created by the init migration — fixed pre-stabilization by regenerating the
   baseline; **verified on a clean DB** in this pass.
2. Seed did not include the required universities (Tarbiat Modares, K.N. Toosi,
   Alzahra) and had no moderator/finance-admin demo accounts — fixed.
3. API boot errors through `InstanceLoader` — investigated in §3.
4. Web "Failed to fetch" in university pickers — investigated in §5.
5. Checklist `cheaklist.md` items ticked without real runs — §6.

## 3. Database layer — findings and fixes

| # | Finding | Fix | Status |
| --- | --- | --- | --- |
| 1 | Fresh DB + `prisma migrate deploy` | Ran on `tutoring` recreated from scratch: all 5 migrations applied. | [verified] 2026-11-16 |
| 2 | `prisma migrate diff --from-migrations --to-schema-datamodel` | Empty diff — migrations exactly match schema. | [verified] 2026-11-16 |
| 3 | Seed idempotency | Ran `pnpm db:seed` twice; no errors, upserts. | [verified] 2026-11-16 |
| 4 | Seed missing universities | Added Tarbiat Modares, K.N. Toosi, Alzahra (15 universities total, all approved+active, Persian names + English aliases). | [verified] |
| 5 | Seed demo roles | `Role` rows come from `20261103000400_phase4_constraints` (`user`, `moderator`, `finance-admin`, `super-admin`); no `support` role exists, so no support account was added. Added `moderator/moderator123` and `finance_admin/finance123`. | [verified] |
| 6 | Seeded passwords | All 7 demo passwords verify against their bcrypt hashes (`bcrypt.compare`). Login behavior itself is proven in the smoke test (§4). | [verified] |

## 4. API layer — findings and fixes

(to be filled in as fixes land)

## 5. Web layer — findings and fixes

(to be filled in)

## 6. Checklist honesty

(to be filled in after the smoke test)

## 7. Remaining known issues

See the Docker re-verification section below for the current open items. The
earlier "no Docker / PostgreSQL unavailable" statements in this document are
historical context, not current status.

## 8. Docker-only PostgreSQL re-verification (2026-11-19)

### Environment

- Windows + PowerShell, Docker Desktop 29.9.2, Compose v5.6.1
- One Compose project, `hamclass`, one required service `db`
- Image `postgres:17-alpine`, host port `5434 -> 5432`
- Named volume `hamclass_postgres-data`
- PostgreSQL 17.12, UTF8 database `tutoring`
- API and web run on the host (`pnpm dev:api`, `pnpm dev:web`)

Docker Hub was blocked while pulling. The exact observed error was:

```text
Error response from daemon: unknown: failed to resolve reference "docker.io/library/postgres:17-alpine": unexpected status from HEAD request to https://registry-1.docker.io/v2/library/postgres/manifests/17-alpine: 403 Forbidden
```

The image was already present locally (`docker images` showed
`postgres:17-alpine`), so Compose used the cached image and no pull loop was
performed. `POSTGRES_IMAGE` was added so a mirror can be selected.

### Root causes and fixes in this pass

| # | Problem | Root cause | Fix / result |
| --- | --- | --- | --- |
| 1 | Compose started unrelated Redis/MinIO services and published PostgreSQL on 5432 | Old `docker-compose.yml` was a full stack for a different database/user (`course` / `tutoring_platform`) | Replaced with a single `db` service, project `hamclass`, database `tutoring`, port 5434, named volume, `pg_isready` healthcheck, `restart: unless-stopped`; Mailpit is optional under the `extras` profile |
| 2 | Known trigram failure `column "courseTitle" does not exist` | Historical baseline predated `Ad.courseTitle`; the repository already contains the repaired generated baseline (`202610301000_init`) | Re-ran from an empty volume: baseline creates `courseTitle` / `normalizedCourseTitle`; trigram migration then succeeds. No further SQL edit was required. Documented instead of inventing a change |
| 3 | Extension/order risk for trigram indexes | Trigram indexes need `pg_trgm` before `gin_trgm_ops` indexes exist | `20261102000100_trigram_indexes` already runs `CREATE EXTENSION IF NOT EXISTS pg_trgm` first; `docker/db-init/01-extensions.sql` also creates `pg_trgm`, `pgcrypto`, `citext` on first volume initialization |
| 4 | API and Prisma could connect to different databases | `api/.env` contained two `DATABASE_URL` lines pointing at port 5433; exported Windows variables override `.env` | Replaced `api/.env` from the rewritten `api/.env.example` with the 5434 default. Documented that both API (`dotenv.config()` with cwd `api/`) and Prisma (schema in `api/prisma`) read `api/.env`, and that `dotenv`/Prisma do not override an exported `DATABASE_URL` |
| 5 | `/docs` returned 404 | Swagger was mounted only at `/api/v1/docs` | Added a `/docs` -> `/api/v1/docs` redirect and a `/api/<route>` -> `/api/v1/<route>` rewrite, preserving the canonical routes |
| 6 | `/api/universities?search=` returned 404 | Only `/api/v1/universities` existed; the demo docs use the shorter URL | Covered by the same additive alias rewrite; canonical API contract unchanged |
| 7 | Root scripts were not PowerShell-safe and `db:up` started every service | `docker compose up -d` and no health wait; `db:reset` was missing | Added `scripts/db.mjs` and root scripts `db:up`, `db:down`, `db:reset`, `db:logs`, `db:psql`, `demo:setup`; `db:up` polls the healthcheck |
| 8 | No machine-readable acceptance check for the DB layer | Checks were ad hoc | Added `scripts/check-db.mjs` (`pnpm db:check`) and extended `scripts/smoke-api.mjs` for `/docs`, `/api/universities?search=`, and the account cases |
| 9 | `pnpm db:check` reported a false FAIL after a successful smoke run (`published: 10` instead of `8`) | `smoke:api` intentionally creates and publishes an extra ad, and `db:check` counted every ad in the table | Scoped the ad assertion to the ten deterministic seeded IDs (`...0100`–`...0109`) and their statuses; extra smoke-test rows no longer mask the seed result |

No migration file content was changed in this pass: the generated baseline and
hand-written migrations already matched `schema.prisma`. The hand-written CHECK
constraints, immutable-ID triggers, append-only/balanced ledger triggers,
idempotency uniques, and trigram indexes remain in place.

### Verification actually run (empty volume)

| Check | Observed result |
| --- | --- |
| `docker compose down -v`, `pnpm db:up` | Volume/network/container recreated; `docker compose ps` showed `Up (healthy)` |
| `pnpm demo:setup` | 5 migrations applied; seed created 15 universities, 7 courses, 7 accounts, 10 ads (8/1/1) |
| `pnpm demo:setup` a second time | `No pending migrations`; seed completed again without duplicates/errors |
| `docker compose down` then `docker compose up -d db` (no `-v`) | Container healthy; seeded data still present (`pnpm db:check` 11/11 after restart) |
| `prisma migrate status` | `Database schema is up to date!` |
| `prisma migrate diff --from-migrations ... --to-schema-datamodel ... --shadow-database-url ...` | `-- This is an empty migration.` |
| `prisma validate` | `The schema at prisma\schema.prisma is valid` |
| `pnpm db:check` | 11/11 PASS (PostgreSQL 17.12, pg_trgm, 5 migrations, 11 required universities, Persian names, 7 courses, 7 accounts, 10 seeded ads at 8/1/1, 5 trigram indexes, 5 ledger guards). Re-run after `smoke:api` and after a `down`/`up` persistence cycle; still 11/11 |
| API boot on host (`pnpm dev:api`) | Started on 3001 against `127.0.0.1:5434`; no missing providers/circular dependencies/optional-service crashes |
| `GET /health` | 200 |
| `GET /docs` | 302 to `/api/v1/docs`; canonical page 200 |
| `GET /api/universities?search=` | 200, 15 universities |
| `GET /api/v1/universities?search=` | 200, 15 universities |
| Registration + verification + login | PASS |
| Active demo accounts login | `admin`, `tutor_math`, `learner_physics`, `moderator`, `finance_admin` all 201 with session cookie |
| Unverified/suspended accounts | 401, matching the existing unit-test contract |
| `pnpm smoke:api` | 283/283 PASS |
| `pnpm test` | API 55 suites / 598 tests PASS; web 3 suites / 17 tests PASS |
| `pnpm typecheck` | PASS (shared, api, web) |
| `pnpm lint` | PASS |

### Assumptions / limits of this verification

- Redis, S3/MinIO, and SMTP were not started or tested; the API ran with
  `REDIS_ENABLED=false` and `S3_ENABLED=false`. The optional service modules
  degrade gracefully, which is what the boot test exercised.
- Mailpit is defined under the Compose `extras` profile but its image was not
  pulled (Docker Hub was blocked), so Mailpit itself is **not verified**.
- The web UI was not re-driven in a browser in this pass; API behavior, shared
  code typecheck, web typecheck, lint, and web unit tests were run.
- The database and credentials are development-only. The volume is disposable;
  editing migration SQL requires `pnpm db:reset` because Prisma checksums
  applied migrations.
- `pnpm db:psql` is interactive; non-interactive automation uses
  `docker compose exec -T ...` or `pnpm db:check`.


## 9. Phase 14 - email, notifications, analytics (complete)

### Item 1 - transactional sender and Persian templates

- One sender configuration (`MAIL_FROM`, `MAIL_FROM_NAME`, `MAIL_REPLY_TO`,
  `MAIL_SENDER_DOMAIN`, `MAIL_TRANSPORT=console|smtp`) with 14 shared RTL
  HTML+text templates, Jalali/Tehran dates, toman money formatting, escaped
  variables, safe action URLs, a preview command, and `docs/email-setup.md`.
- The local console transport appends JSON lines to `api/.dev-outbox.log`
  (git-ignored). Real DNS/SPF/DKIM/DMARC and provider SMTP checks remain an
  operator step because this environment has no domain or provider account.

### Item 2 - transactional outbox, retries, suppression, admin views

- `OutboxMessage` and `EmailSuppression` are applied by migration
  `20261124082631_phase14_email_outbox`; schema validation/status/diff are
  re-run at the end of the phase.
- Domain email is enqueued in the same transaction as booking, payment,
  resource, report, payout, verification, reset, and security changes. Unique
  dedupe keys make enqueue replay-safe.
- The in-process worker claims due rows with `FOR UPDATE SKIP LOCKED`, reclaims
  stale `sending` rows, retries with capped exponential backoff plus jitter,
  dead-letters after `maxAttempts`, and stores `messageId`/`transport`/status.
  Deterministic `Message-ID` headers make a crash-after-SMTP retry
  deduplicable by the provider.
- `POST /api/v1/email-events/bounce|complaint` uses a constant-time shared
  secret, upserts suppression, and suppresses pending rows. Dead letters log a
  sanitized error and optionally call `OPS_ALERT_WEBHOOK_URL`.
- Admin endpoints use the new `email:manage` permission. They expose masked
  recipients and safe status fields only, never the payload/token/action URL.
  `/admin/outbox` shows stats, filtered messages, retry/process-now,
  suppressions, and sandboxed RTL previews.
- Verification actually run: outbox unit tests (12) pass; `pnpm smoke:api`
  566/566 PASS, including outbox delivery, admin RBAC/redaction, webhook
  secret failures, bounce and complaint suppression, and a suppressed
  password-reset row that never reached the transport.

LIMITATION: real provider bounce/complaint callbacks and the optional alert
webhook require operator credentials. Local verification calls the webhook
directly and uses the console transport.

### Item 3 - optional preferences and one-click unsubscribe

- `EmailPreference.disabledCategories` stores only optional categories. The
  catalog marks a category optional only when every template in it is
  non-essential, so only `review-reminder` can be disabled; account, security,
  booking, payment, dispute, resource, report, and payout notices stay
  mandatory and PATCHing them returns 400.
- `GET/PATCH /api/v1/email-preferences` and `/dashboard/settings` expose the
  controls. Optional mail carries a Persian RTL footer link plus RFC 8058
  `List-Unsubscribe`/`List-Unsubscribe-Post` headers backed by a 30-day HMAC
  token (`EMAIL_UNSUBSCRIBE_SECRET`, falling back to `JWT_SECRET`). The public
  `POST /api/v1/email-preferences/unsubscribe` endpoint and `/unsubscribe` page
  reject tampered/expired tokens and essential categories.
- The outbox re-checks preferences at enqueue and send time, records `skipped`
  rows, and allows retry after re-enabling. Unit tests cover classification,
  updates, token tamper/expiry, skipped delivery, and headers;
  `pnpm smoke:api` 583/583 PASS covers preference persistence, essential
  rejection, signed one-click unsubscribe, tamper rejection, and an opted-out
  reminder recorded as `skipped`.

### Item 4 - privacy-reviewed funnel analytics

- `AnalyticsEvent` (migration `20261130100205_phase14_analytics_events`) stores
  a strict, shared event schema with an allow-listed name and small dimensions;
  no email, token, payment, session, file, or free-text data is accepted.
  Tracking is best-effort and never breaks the domain action.
- Hooks cover signup/verification, profile, ad create/search/view, booking
  request/acceptance, payment/release, review, resource publish/purchase/
  delivery. `GET /api/v1/admin/analytics/funnel?days=` (`analytics:read`)
  aggregates ordered stages with counts and shares; `/admin/analytics` renders
  them RTL with the existing UI kit.
- Unit tests and `pnpm smoke:api` 594/594 PASS verify RBAC, strict schema
  rejection, real funnel progression, and that responses contain counts only.

### Item 5 - operational outcomes and error observability

- `OperationalEvent` (migration `20261130203417_phase14_operational_events`) is
  separate from the product funnel. It records payment-provider errors
  (retryable/permanent), unexpected release/refund failures (4xx validation is
  excluded), resource-download failures (invalid/expired token, unauthorized,
  unpaid order, revoked entitlement, missing file, checksum mismatch), and
  report/support-ticket opened/resolved/dismissed outcomes.
- A central `sanitizeOperationalText`/`safeOperationalError` redacts emails,
  URLs, bearer/JWT/hex tokens, `password|token|secret|session|card|cvv` pairs,
  card numbers, and IBANs before storage or logging; the mail outbox error
  sanitizer reuses it.
- `GET /api/v1/admin/ops/outcomes?days=1..90` (`ops:read`) returns per-name/
  outcome counts, 50 sanitized recent events, and live moderation/support queue
  counts and oldest ages for ads, resources, reviews, and open reports;
  `/admin/ops` renders them RTL with the existing UI kit.
- Unit tests cover redaction, best-effort writes, aggregation/clamping, provider
  errors, and unexpected release failures. `pnpm smoke:api` 606/606 PASS
  verifies learner 403, a real rejected download recorded as
  `resource_download_failed`, the real smoke report recorded as
  `support_ticket_opened`, queue ages present, and sanitized recent details.

LIMITATION: this offline build has no external APM/alerting sink and no
separate support-ticket product, so support tickets map to the existing user
report queue; operator dashboards and alert routing remain a deployment step.

### Phase close verification (2026-12-01)

- Clean database `tutoring_clean`: `prisma migrate deploy` applied all 10
  migrations, `prisma migrate status` reported up to date, and
  `prisma migrate diff --from-migrations ... --to-schema-datamodel ...` reported
  `No difference detected.` The scratch clean/shadow databases were dropped.
- `pnpm test`: 680/680 API tests and 17/17 web tests pass. `pnpm typecheck`,
  `pnpm lint`, and `pnpm build` pass.
- `pnpm smoke:api` 606/606 PASS against the real API and PostgreSQL.
- README assumptions record the single-instance, PostgreSQL-only scope: email
  retries, funnel/operational analytics, and unsubscribe tokens run in-process
  with no external queue, APM, support desk, or real provider integration.
