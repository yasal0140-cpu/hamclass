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

## 10. Phase 15 - security, privacy, reliability, performance (complete)

Nine checklist items were completed and committed separately. The API suite
grew from 680 to 736 tests, the web suite stayed at 17, and `pnpm smoke:api`
grew from 606 to 639 checks. No source changes were left uncommitted.

### Item 1 - TLS, headers, CSP, and origin checks

- Express middleware now sends `X-Content-Type-Options: nosniff`,
  `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, and a strict
  API CSP (`default-src 'none'`) on every response; Swagger receives a scoped
  CSP that permits only its bundled assets plus short-alias redirects.
- `ENFORCE_HTTPS` (forced in production) issues 308 redirects for plaintext
  requests, HSTS is added only for HTTPS, and `TRUST_PROXY` is opt-in for TLS
  terminators. `/health` remains reachable for internal probes.
- The web app sends a matching CSP with `frame-ancestors 'none'`, COOP, nosniff,
  DENY framing, and upgraded `X-DNS-Prefetch-Control`.
- Cookie-authenticated state changes are rejected with 403 unless the request
  carries the exact configured origin. Tests cover headers, docs CSP, redirects,
  HSTS, and origin cases; smoke checks both header sets plus cross-site and
  missing-Origin logout attempts without dropping the session.

### Item 2 - validation, authorization, and rate limits

- All database access uses Prisma models or parameterized `Prisma.sql` tagged
  templates. The global `ValidationPipe` enables `whitelist` and
  `forbidNonWhitelisted`, so unknown fields (for example a client-supplied
  payment `provider`) return 400.
- Checkout uses `CreatePaymentDto`; callbacks use `PaymentWebhookDto` with a
  bounded status allow-list and constant-time `x-payment-webhook-secret`
  validation that fails closed when the secret is absent.
- React escaping remains the output boundary (no `dangerouslySetInnerHTML` or
  `innerHTML` in the web app), and public-text validators block contact and
  off-platform payment content.
- IP fixed-window limits cover registration, reset, verification, search,
  uploads, checkout, refunds, webhooks, reports, downloads, and payout actions;
  login keeps its per-identity/per-IP limiter.
- LIMITATION: limits are per API process and reset on restart, so horizontal
  scaling needs a shared Redis-backed limiter.

### Item 3 - secrets and operational hygiene

- `JWT_SECRET` must be explicitly configured with at least 32 random
  characters; there is no fallback. `api/.env` is ignored and untracked.
- `pnpm scan:secrets` (also a CI step) scans every tracked file for private-key
  blocks, common provider token formats, tracked local env files, and
  non-placeholder secret values; it passes on 414 tracked files.
- `docs/SECURITY.md` records the secret inventory, rotation impact, log-access
  rules, least-privilege deployment checklist, and incident baseline. Request
  logs contain only request id, route, latency, and status; operational errors
  are sanitized.
- LIMITATION: secret-manager isolation, rotation execution, log-store ACLs,
  non-root/read-only containers, and image scanning are deployment controls.
  Any credential committed in Git history still needs rotation.

### Item 4 - uploads and private delivery

- Avatars accept only JPEG/PNG/WebP whose magic bytes match, enforce 2 MB and
  50-2000 px, ignore the client filename, re-encode to a random UUID WebP, and
  are served from `api/avatars` outside the web root with `nosniff`.
- Storage keys reject absolute, drive-qualified, dot-segment, backslash, and NUL
  keys. Resource uploads allow only PDF/DOCX/PPTX/XLSX/ZIP/JPEG/PNG/WebP with
  extension/magic agreement, 5 files / 20 MB each / 50 MB total, the ZIP policy
  (entry/size limits, no traversal, nested archives, or executables), sanitized
  basenames, and a malware scan before delivery.
- Resource files live in private local storage or a private S3 bucket and are
  served only through signed, short-lived tokens that re-check the paid order,
  with `Content-Disposition: attachment`, nosniff, and `no-store`.
- LIMITATION: the default malware scanner is a local format/signature heuristic
  (EICAR, executable magic, macros, scripts), not a real antivirus engine.
  Uploads use local disk in this course setup; the directory must stay outside
  any web root and on a backed-up volume.

### Item 5 - privacy notice and sensitive-field encryption

- `/policies#privacy` publishes the expanded Persian notice, and
  `docs/PRIVACY.md` records the data inventory, role access matrix,
  processor/subprocessor list, retention schedule with enforcement gaps, and
  the data-subject request log tied to export/deletion audit actions.
- Public profiles are projected to id, display name, username, university,
  major, biography, avatar URL, published ads, and visible reviews. Tests and
  smoke assert email, password hash, role, raw photo key, payout data, and
  review booking/learner identity are absent.
- `PayoutAccount.reference` is encrypted at rest with AES-256-GCM (`enc:v1:`,
  random 12-byte IV, auth tag, 32-byte `FIELD_ENCRYPTION_KEY` in base64 or
  64 hex characters). Owner/finance reads decrypt, legacy plaintext remains
  readable, and tampered or wrong-key values fail closed. A live PostgreSQL
  check confirmed ciphertext at rest and plaintext only through authorized API
  responses.
- LIMITATION: no scheduled retention purge, DSR queue, processor agreement, or
  legal review. Encryption covers payout references only, not the whole
  database or backups; analytics/outbox/audit retention remains an operator task.

### Item 6 - SLOs, probes, retries, and append-only finance

- `docs/RELIABILITY.md` records course-project SLO targets with explicit
  "target only, not monitored" status: availability, read/checkout/download
  p95, callback success, dead-letter review, RPO 24 h, and RTO 4 h.
- `/health/live` reports process liveness and `/health/ready` performs a
  3-second PostgreSQL check (200/503, no error-detail leak); legacy `/health` is
  kept, and all three bypass the `/api/v1` prefix.
- The outbox dead-letter path is documented and exercised: `dead` after 5
  attempts, sanitized `lastError`, admin list/retry/process endpoints, optional
  alert webhook, 30 s x 2^(attempt-1) backoff with jitter capped at 1 h,
  5-minute stuck-claim reclaim, unique `dedupeKey`, and deterministic
  `Message-ID`. Money/order flows use unique idempotency keys plus callback
  idempotency-key/payload-hash checks.
- Incident communication defines SEV1-4, response cadence, a sanitized
  template, evidence/privacy rules, and blameless postmortems.
- Migration `20261205000000_phase15_append_only_finance` adds database
  append-only protection for `FinancialTransaction` alongside `AuditLog`,
  `LedgerPosting`, `LedgerTransaction`, and `LedgerEntry`; live PostgreSQL
  UPDATE/DELETE attempts were rejected.
- LIMITATION: no APM, pager, status page, automatic SLO measurement, or alert
  routing. One API process and in-process outbox worker. A PostgreSQL superuser
  can disable triggers, so production needs least-privilege roles, monitored
  DDL, and encrypted off-host backups.

### Item 7 - restore, rollback, and migration recovery drill

- `scripts/restore-drill.mjs` (`pnpm staging:restore-drill`) ran against
  isolated local staging (PostgreSQL 5435, API 3101, mock provider, private
  staging resource directory) and passed **33/33 checks** in 20.7 s.
- It took a real plaintext custom-format `pg_dump` (142,434 bytes) plus a
  resource-file copy with hashes, made a post-backup order, simulated an
  incompatible deploy and failed migration, deleted the private resource
  directory, then recreated the staging database and restored the dump/files.
- After restore, pre-backup payment/purchase/entitlement and the 70-byte
  download sha256 survived, the post-backup order was absent, row counts and
  all four append-only triggers matched, 11 migrations were applied with 0
  failed, and login/payment/purchases/download worked. Restore took 3,360 ms.
- Evidence: `docs/runbooks/restore-drill-evidence.json` and
  `docs/runbooks/restore-drill.md`.
- LIMITATION: local single node, plaintext unscheduled dump with no encryption
  or off-host copy, in-place restore with no traffic switch, incompatible
  deploy simulated with temporary migrations, API not restarted, avatars not
  exercised, mock provider only. Production must restart the API, restore out
  of place, add encrypted scheduled off-host backups, and repeat quarterly.

### Item 8 - pilot peak plus margin load test

- `scripts/load-test.mjs` (`pnpm staging:load-test`) runs against isolated
  staging with synthetic learners, distinct `X-Forwarded-For`,
  `TRUST_PROXY=true`, and `PRISMA_QUERY_LOG=false`. The pilot-margin run
  (20 read workers x 20 s, 40 booking/confirm/payment/callback/release chains
  at concurrency 2, 60 download authorization/transfer pairs at concurrency 2)
  passed **368/368 checks** with zero errors.
- p95: ad list 174 ms, ad filtered search 242 ms, resource search 174 ms,
  booking 399 ms, confirm 305 ms, payment create 380 ms, callback 334 ms,
  release 264 ms, download authorization 286 ms, download transfer 248 ms.
  Page/search p95 is below both the PRD 2,000/500 ms targets and the stricter
  300 ms SLO.
- The deliberate 8-way same-tutor stress run passed all functional checks and
  page/search targets but missed write/download SLOs (booking p95 1,470 ms,
  confirm 1,357 ms, payment create 620 ms, download authorization 875 ms). It
  is recorded separately as the known single-node capacity limit, not a PRD
  regression.
- The drill exposed and fixed false-positive P2034 aborts (READ COMMITTED plus
  row locks/status/idempotency guards and bounded retry), a ledger-account
  P2002 race (atomic upsert), and a booking uniqueness race mapped to a
  friendly 400.
- Evidence: `docs/runbooks/load-test-evidence.json`,
  `docs/runbooks/load-test-stress-evidence.json`, and
  `docs/runbooks/load-test.md`.
- LIMITATION: local Windows host, one API/PostgreSQL instance, 10 seeded ads
  and 2 resources (below the 200-ad pilot size), a 20-second burst rather than
  a soak, mock provider, no external load generator or APM, and no
  production-capacity claim.

### Item 9 - focused security review

- A manual review covered auth/session, IDOR, upload/download paths, payment
  callbacks/confirmation, refunds, payout accounts/requests, and admin routes;
  findings and accepted risks are recorded in `docs/SECURITY.md`.
- Fixed high findings: buyer confirmation is fake-provider-only and must match
  the issued `providerRef` (non-fake providers settle only through the
  authenticated webhook), browser-supplied gateway fees are ignored,
  payout-account verification requires `FinanceAdminGuard` + `payouts:manage`
  (owner self-verification blocked), and buyer class refunds follow the
  24-hour/50% cancellation cap with no refund after start.
- Fixed medium/low findings: `bookings/expire-old` is super-admin-only with
  bounded whole-hour input; ad edits use `UpdateAdDto`, derive
  `normalizedCourseTitle` server-side, and enforce the configured price policy;
  password-reset and email-verification failure logs no longer contain email
  addresses.
- Web checkout now sends the created payment's reference. Smoke covers
  mismatched/correct confirmation, tutor self-verification -> 403, finance
  verification, learner `expire-old` -> 403, and idempotent simulation.
- Accepted low risks: inline bodies on `POST /notifications` and
  `PATCH /resources/listings/:id` still lack DTOs (services ignore unknown
  fields and enforce ownership, so there is no privilege escalation); demo
  buyer confirmation remains self-attestation by design; in-process rate
  limiting and no admin MFA remain deployment/product limitations.
- No schema or migration changes were needed.

### Phase close verification (2026-12-14)

- Fresh database `tutoring_phase15_clean`: `prisma migrate deploy` applied all
  11 migrations, `prisma migrate status` reported the database up to date, and
  `prisma migrate diff --from-migrations ... --to-schema-datamodel ...` on a
  scratch shadow database returned `No difference detected.` The scratch
  clean/shadow databases were dropped.
- `pnpm --filter api test`: 736/736 tests pass. Web Jest: 17/17 tests pass.
  `pnpm typecheck`, `pnpm lint`, and `pnpm build` pass, and
  `pnpm scan:secrets` passes on 414 tracked files.
- `pnpm smoke:api` passed **639/639** checks against the built API on
  `127.0.0.1:3001` and the Docker PostgreSQL instance.
- README assumptions now record the Phase 15 review scope, accepted low risks,
  per-process rate limiting, no administrator MFA, deployment-only controls,
  and the single-instance/PostgreSQL-only setup.
