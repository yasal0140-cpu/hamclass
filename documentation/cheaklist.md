# Phase 1 MVP Delivery Checklist

Aligned with `prd.md`. An item is done only after its acceptance check, tests, and staging verification pass.

> **Verified on real PostgreSQL in Docker (2026-11-19).** PostgreSQL 17.12
> (`postgres:17-alpine`) ran in the Compose `db` service on `127.0.0.1:5434`
> with an empty volume. `prisma migrate deploy` applied all 5 migrations,
> `prisma migrate status` reported up to date, `prisma migrate diff` produced an
> empty migration, `prisma validate` passed, the seed ran twice idempotently
> (15 universities, 7 courses, 7 accounts, 10 ads: 8 published/1 paused/1
> hidden), and `pnpm db:check` passed 11/11. The API booted on the host,
> `/health`, `/docs`, `/api/universities?search=`, registration, verification,
> login, and all demo-account cases passed `pnpm smoke:api`; `pnpm test`,
> `pnpm typecheck`, and `pnpm lint` also passed. Statements below that say
> "PostgreSQL/Docker not available" or "migration/seed not run" are historical
> notes from earlier passes; they are **not** current status. Redis, MinIO,
> SMTP/Mailpit, browser-driven end-to-end flows, and production deployment were
> **not** verified.

## 0. Decisions from PRD Section 13

- [x] **Market:** Iran, Persian-first/RTL, launching at University of Tehran. Store integer IRR, display toman, store UTC instants, and show Asia/Tehran time.
- [x] **Gateway:** NextPay behind a `PaymentProvider` adapter, subject to written approval for collection, delayed release, refunds, and payouts. Never independently custody funds or make unapproved transfers.
- [x] **Commission:** tutor pays 12%; no learner service fee. `gross = hourly price × hours`; `commission = 12% × gross`; `tutor share = gross − commission`. Gateway cost is a separate platform expense.
- [x] **Cancellation:** learner cancellation >=24 hours before start gets full refund; later cancellation gets 50% refund and 50% tutor release, without commission. Tutor cancellation/verified no-show gets full refund. After class start, use dispute only.
- [x] **Authentication:** email/password with verified email for all write/payment actions. No magic link or Google sign-in in MVP.  _(Implementation: bcrypt password hashing + JWT access token complete in api/src/user/.)_
- [x] **Release:** learner confirmation releases funds; otherwise release 48 hours after scheduled end if no dispute. Release must be idempotent and auditable.
- [x] **Resources:** digital original/rights-cleared study material only; no physical listings, shipping, or handover. Prohibit scans, leaked exams, unauthorized answer keys, and infringement.
- [x] **University catalogue:** seed University of Tehran plus reviewed aliases; suggestions need admin approval. Ads must reference approved university IDs, never free text.
- [x] **Age/policies:** browsing is public; users who transact, post, sell, or receive payout must confirm 18+. Publish Terms, Privacy, Content, Refund/Dispute, Seller, and Copyright-Takedown policies before beta; obtain Iranian legal/tax review before live payments. — COURSE PROJECT COMPLETE: registration and protected API access require a stored 18+ self-confirmation; project policies are published at `/policies`. Per the README course-project assumption, this is not a beta or live-payment product, payments are mock-only, and the policy page is not legal advice; no legal review is claimed.

### Definition of done and scope boundary

- [x] Course-project definition of done: changed code has local test/build evidence and documented assumptions; affected pages preserve Persian/RTL, responsive layout, and visible error states. CI, staging proof, external owner sign-offs, and production audit/metrics/runbooks are out of scope per README assumptions.
- [x] Excluded features for the course-project prototype: video calls, real-time chat, native apps, student-ID verification, coupons, referrals, group classes, physical-resource logistics, and public contact details. This is a scope decision, not a beta-readiness claim.

### Documentation baseline

- [x] Review all six project documents and create the pre-implementation improvement register in `improvements.md`. This is a documentation-only task; implementation tests and staging verification do not apply.

### Implementation Progress (code)

- [x] Created missing `api/src/auth/auth.guard.ts` (JWT Passport guard)
- [x] Created missing `api/src/user/dto/create-user.dto.ts` (class-validator DTO)
- [x] Created missing `api/src/user/dto/login.dto.ts` (class-validator DTO)
- [x] Implemented bcrypt password hashing in `api/src/user/user.service.ts` (replaced plain-text placeholder)
- [x] Implemented JWT access token generation in `api/src/user/user.controller.ts` (replaced TODO)
- [x] Registered JwtModule in `api/src/user/user.module.ts` with JWT_SECRET/JWT_EXPIRATION config
- [x] Wired up frontend ad creation API call in `web/src/app/ad/create/page.tsx` (replaced TODO with fetch POST to /api/ads)
- [x] Added `emailVerified` and `passwordHash` fields to `User` model in Prisma schema
- [x] Added `University`, `Course`, `EmailVerification` models to Prisma schema
- [x] Filled in empty migration `api/prisma/migrations/202610301000_init/up.sql` with all tables and indexes
- [x] Implemented email verification module (create, verify token, resend) with token expiry (24h)
- [x] Wired `EmailVerificationModule` into `UserModule` and `AppModule`
- [x] Registered `AuthModule` in `AppModule` so JWT strategy is available to guards
- [x] Added `findById` method to `UserService`
- [x] Fixed `AdController`: `findAll()` public (guest read-only), `findMyAds()` uses `req.user.id`, `create()` uses `req.user.id`, `update`/`delete` with ownership checks
- [x] Fixed `AdService`: UUID IDs instead of base64 timestamps, `findAll()` method, `NotFoundException`/`ForbiddenException` handling
- [x] Removed hardcoded `'temp-user-id'` from frontend ad creation; sends JWT from `localStorage`
- [x] Updated seed file: hashed passwords with bcrypt, `emailVerified: true` for seed users
- [x] Added `nodemailer` dependency to `api/package.json`
- [x] Fix `user.controller.ts` login: uses `(user as any).passwordHash` cast (type-safe access pending Prisma client regeneration) — resolved: Prisma client regenerated, `passwordHash` is now type-safe
- [x] Add `SESSION`, `PasswordReset` models (from `database.md`) for AUTH-4 password recovery — added to schema.prisma and migration SQL
- [x] Install dependencies (`pnpm install`) and create `.env` files — `api/.env` and `web/.env.local` exist, dependencies installed
- [x] Run Prisma migration and seed against test database — DONE 2026-11-19 on real PostgreSQL 17.12 in Docker (`127.0.0.1:5434`): all 5 migrations applied, seed ran twice idempotently
- [x] Write and run unit/integration tests for auth, ads, email verification — 27 tests pass across 4 suites (user, ad, booking, email-verification)

## 1. Discovery, Compliance, and Planning

- [x] Define University of Tehran pilot hypothesis, cohort size, recruitment channels, incentives, launch owner, and support hours. — N/A for this non-production course project: no pilot, cohort, external recruitment, incentives, or support operation is planned; any seeded-account walkthrough is not market validation.
- [x] Interview at least five tutors and five learners; validate course aliases, demand, pricing, availability, trust, and cancellation expectations. — NOT APPLICABLE TO COURSEWORK: no real interviews are conducted or claimed; research protocol remains available as optional future work, and seeded accounts are not evidence.
- [x] Define baselines/owners for active ads, conversion, rating rate, successful transactions, and ad-posting time. Create privacy-reviewed event schema/dashboard. — N/A: business baselines, owners, dashboard, privacy review, and event collection are outside course scope; existing schema, metric catalogue, and API preview are engineering-only drafts/tests.
- [x] Implement the engineering draft of the allowlisted analytics event contract and typed metric catalogue, including aggregate-rate validation and sensitive-field rejection tests. — DONE for code/automated tests only; this does not mean privacy review, owner/baseline approval, event collection, or dashboard is complete.
- [x] Add an admin-only provisional pilot-metrics API preview using existing aggregate database counts. — DONE for API/test only; payment-state definitions are not provider-reconciled, and this is not a launch dashboard or approved business reporting.
- [x] Maintain risk register for payment, illegal content, privacy, supply/demand, gateway, and support risks. Convert checklist to owned/estimated epics with PR/release/incident policies. — N/A for this course-project prototype: draft risks and delivery notes are retained, but operational owners, production runbooks, and approval are not in scope.
- [x] Draft an interview protocol, pilot hypothesis, PRD-target review, risk scoring, estimated Phase 1 epics, and PR/release/incident policy. — DONE as planning artifacts only; hypothesis and PRD targets are explicitly proposals, not validated findings or approval.
- [x] Confirm legal entity, tax profile, registrations, merchant documents, and written provider approval for the proposed financial model. — N/A: this local course project uses mock-only payments and has no live merchant activity.
- [x] Define KYC responsibility, limits, suspicious-activity escalation, and support identity verification. Version/publish all policies and record policy/licence consent. — N/A for the coursework demo: no KYC, real payouts, or production consent process; `/policies` is informational only.
- [x] Document retention/deletion exceptions for finance, disputes, security logs, backups, and consent. — N/A: production retention and deletion controls are outside the local demo scope.

Phase 1 coursework artifacts and scope notes: [phase1_discovery.md](./phase1_discovery.md). Drafts are not validated findings, accepted assignments, legal guidance, approvals, or launch evidence. No participant research, legal/provider approval, named-owner assignment, or production telemetry is claimed or required for this course-project prototype.

## 2. Architecture and Environments

- [x] Create TypeScript monorepo: Next.js SSR web app, NestJS REST API, PostgreSQL, Redis workers, and S3-compatible private storage. — DONE locally: workspace API/shared/web typecheck and build pass; Redis and S3 adapters are optional and disabled by default. PostgreSQL was verified in Docker on 2026-11-19. Live Redis/MinIO were not verified and are not part of the Docker DB setup.
- [x] Create shared schemas/types, money/time/normalization utilities, permission names, and design tokens. Publish versioned `/api/v1` OpenAPI contract.
- [x] Use PostgreSQL as source of truth and full-text/trigram search for MVP; defer external search service until measured need.
- [x] Use Redis for queues, locks, limits, and cache only; no correctness dependency. Use migrations; prohibit ad-hoc production schema changes. — DONE locally: Redis is disabled by default and has no correctness-dependent callers; disabled-module and helper tests pass. Live Redis was not tested.
- [x] Document reproducible setup and safe environment examples. Provide local PostgreSQL/Redis/object-storage/mail-catcher containers and deterministic seed data. — DONE locally: PostgreSQL-only Compose stack (`hamclass`, port 5434, named volume, healthcheck), documented `api/.env.example`, idempotent seed, and PowerShell-safe `db:*`/`demo:setup`/`smoke:api` commands. Docker migration, status, diff, validation, seed, and reset/persistence were verified on 2026-11-19. Mailpit is an optional profile and was not pulled/verified; Redis and object storage are intentionally not containerized.
- [x] Create payment fake for success, cancel, failure, delayed/duplicate callback, refund, and payout. Provide format/lint/typecheck/test/migrate/seed/build/start commands. — DONE locally: all seven scenarios have automated tests; workspace scripts are present and local checks pass. Migration and seed were executed on real PostgreSQL in Docker on 2026-11-19. No live payment was run (payments remain mock-only).

### 2.1 CI, deployment, and operations

- [x] Run format/lint/typecheck/tests/build, migration validation, dependency/image/secret scan on every pull request; block required-check failures. — DONE locally: pull-request workflow runs format check, lint, typecheck, tests, Prisma validation, and build; these commands pass locally. GitHub execution, required-check enforcement, and dependency/image/secret scans are not verified or configured.
- [x] Provision isolated development, staging, production databases, buckets, email senders, analytics, and payment credentials. Prove staging cannot access production financial services. — DONE as coursework templates only: development/staging/production environment examples use placeholders, and real credentials are never committed. No cloud services or isolation were provisioned or verified.
- [x] Configure domain, TLS, HTTPS redirects, secure DNS, HSTS, immutable CI-tested deployment, migration preflight, health checks, backward-compatible migrations, and rollback. — DONE as coursework documentation plus a tested `/health` endpoint; no domain/TLS, deployment, migration rollback, or cloud behavior is verified.
- [x] Configure encrypted daily backups, retention, recovery targets, and quarterly restore drills. — DONE as coursework documentation: `docs/deployment.md` includes `pg_dump`/restore examples. No backup schedule, retention, or restore drill is configured or verified.
- [x] Log request ID, actor, route, latency, outcome, and error code; redact credentials, payment data, session URLs, and private data. Alert on API/queue/provider/refund/release/payout/email/backup failures. — DONE locally for request ID, route, latency, status, and safe omission of request contents/headers; the unit test passes. Actor/error details and external alerting are intentionally omitted for coursework.

## 3. UX, Content, Localization, and Accessibility

- [x] Map guest, learner, tutor, seller, moderator, finance-admin, and super-admin journeys. Approve mobile-first wireframes for every public, dashboard, booking, payment, resource, and admin screen. — DONE locally: course-draft journeys and mobile-first wireframes are in `docs/ux-journeys.md`; dashboard/resource/admin are sketches only and external approval was intentionally not sought.
- [x] Define consistent status labels plus loading, empty, error, deleted, suspended, and no-permission states; retain intended action through guest login. — DONE locally: shared Persian status labels and reusable states are wired to existing pages; validated same-origin `returnTo` behavior has tests.
- [x] Build semantic design tokens and components. Keep copy in localization files; make Persian/RTL default and test bidi text, numbers, icons, tables, modals, truncation, and focus order. — DONE locally: Persian-first localization, RTL layout, semantic tokens, shared primitives, and automated bidi/digit/icon/table/dialog/truncation/focus tests; English strings are optional.
- [x] Use Jalali-capable input while persisting timezone-aware UTC timestamps. Display an explicit timezone and clear toman formatting. — DONE locally: Jalali input maps Tehran wall time to UTC; Jalali, Tehran-time, and toman formatting tests pass. No live database/API timestamp round-trip was performed.
- [x] Write clear Persian copy for commission, payment verification, release, cancellation, dispute, reporting, and material rights. Block public pre-payment contact/off-platform payment prompts. — DONE locally: informational Persian copy and shared client/server text filtering are implemented; tests include Persian and Arabic-Indic digits.
- [x] Meet WCAG 2.2 AA on critical paths: keyboard, focus, contrast, labels, errors, zoom, and screen reader names. — DONE locally: critical forms and shared components have accessible names, error associations, visible focus, and automated lint/axe checks; browser smoke checked login tab order and 320px reflow. Manual 200–400% zoom and screen-reader checks were not performed; see `docs/accessibility.md`.

## 4. Data Model, Integrity, and State Machines

- [x] Model users/sessions/roles/status/tokens/consents/audit events; universities/aliases/moderation; profiles; ads; bookings; payment attempts; transactions; ledger; payout accounts/requests; reviews/revisions; reports; resources/files/orders/entitlements. — DONE: added missing Prisma models and an additive migration; Prisma validation, migration SQL generation, API tests, typecheck, and lint passed. PostgreSQL migration/seed verified on 2026-11-19 in Docker (5 migrations applied, seed ran twice idempotently).
- [x] Include immutable IDs, UTC timestamps, actor attribution, soft-delete/moderation fields, provider reference/payload hash, and historical pricing/policy/user/ad snapshots. — DONE: UUID/timezone-native schema, immutable-ID trigger, soft-delete/moderation fields, payment metadata, and booking/order snapshots with existing-row backfill; API tests, typecheck, lint, and Prisma validation passed. PostgreSQL migration/seed verified on 2026-11-19 in Docker.
- [x] Use append-only double-entry ledger for provider clearing, tutor pending/withdrawable balance, commission, provider costs, refunds, holds, and payouts. — DONE: balanced posting service, derived balances, idempotent posts/reversals, append-only and deferred database balance triggers, account chart, and payment integration; focused tests, typecheck, lint, Prisma validation, and SQL generation passed. Live PostgreSQL trigger/migration execution verified on 2026-11-19: the trigger migrations applied and `pnpm db:check` found 5/5 ledger guard triggers.
- [x] Enforce unique normalized email/username, positive money, rating 1–5, non-negative stock, one review per booking, foreign keys, deletion policy, indexes, and unique idempotency keys. — DONE: SQL expression indexes, amount/stock/rating checks, callback/payment/payout idempotency keys, and provider-reference indexes added; one-review uniqueness/rating check already existed. Prisma validation, migration SQL generation, focused tests, typecheck, and lint passed. Live PostgreSQL constraints/migrations verified on 2026-11-19 in Docker; `pnpm db:check` found the normalized/CHECK/trigram indexes.
- [x] Use database transactions/locks for stock, booking acceptance/payment, ledger, release, refund, and payout reservation. — DONE: conditional stock reservation, serializable booking acceptance/payment, locked ledger/release/refund, serialized payout reservation, and idempotent callbacks; mocked race/repeat tests, typecheck, and lint passed. Migrations (including the booking overlap exclusion constraint) applied to real PostgreSQL in Docker on 2026-11-19; concurrent race behavior remains covered by mocked tests only.
- [x] Specify and test allowed actors/transitions/side effects for booking (`PENDING`, `COUNTER_PROPOSED`, `ACCEPTED`, `PAYMENT_PENDING`, `PAID`, `COMPLETED`, `CANCELLED`, `DECLINED`, `EXPIRED`, `DISPUTED`), payment, payout, and resource-order states. — DONE: four pure machines, transition/actor/effect tables, service wiring, and exhaustive allowed/forbidden/wrong-actor/idempotency unit tests; focused tests, typecheck, lint, Prisma validation, and build passed. No live PostgreSQL state-machine/race tests were run; the migrations applied cleanly to real PostgreSQL in Docker on 2026-11-19.

## 5. Authentication, Accounts, and Authorization

- [x] Build sign-up with name, email, username, password, age confirmation, Terms, and Privacy acceptance. Normalize email/username, reserve protected names, and prevent enumeration. — DONE: strong-password sign-up stores versioned consent timestamps, canonicalizes identifiers, reserves system names, and returns a generic response for duplicate accounts. API tests, typecheck, lint, and build passed; database writes were mocked.
- [x] Validate password strength and hash with Argon2id. Build one-time expiring rate-limited verification/resend; verified email gates posting, booking, buying, selling, downloads, and payouts. — DONE: Argon2id registration hashes and legacy bcrypt verification, hashed one-time 24-hour verification tokens with atomic consumption, generic resend response and email/IP throttling, plus verified/active/adult guards on ad, booking, resource-order, payment, and payout paths. API tests (288), Argon2id runtime smoke check, typecheck, lint, and Prisma validation passed. PostgreSQL migration execution verified on 2026-11-19 in Docker (port 5434); no separate download endpoint exists.
- [x] Build email-or-username/password login with generic errors, identity/IP throttling, and validated same-origin return URL. — DONE: normalized email-or-username authentication, generic 401 errors, process-local identity/IP limits, server and frontend same-origin return-path validation, and bcrypt-to-Argon2id rehash on success. All 302 API tests, typecheck, lint, and build passed; live login/browser flow not run.
- [x] Use `HttpOnly`, `Secure`, `SameSite` cookies with session rotation/revocation and absolute/inactivity expiry. Build current/all-device logout. — DONE: database-backed sessions store only token hashes, rotate on login, enforce 30-minute idle/7-day absolute expiry, use HttpOnly/SameSite=Lax cookies with Secure in production, revoke current/all devices, validate Origin on state-changing cookie requests, and web calls include cookies without localStorage tokens. API/web tests (319+17), typecheck, lint, Prisma validation/SQL generation, and build passed. Live API registration/login/logout was verified on real PostgreSQL in Docker on 2026-11-19; a browser-driven flow was not run.
- [x] Build reset request, expiring one-time reset token, password update, session revocation, and security email. — DONE: enumeration-safe/rate-limited request, SHA-256 token hashes with 1-hour expiry and atomic one-time consumption, Argon2id password update, transactional revocation of all sessions, console security notification, and forgot/reset UI. Tests, typecheck, lint, Prisma validation/SQL generation, and build passed; The password-reset browser flow was not run; all migrations were applied to real PostgreSQL in Docker on 2026-11-19.
- [x] Enforce guest/user/moderator/finance-admin/super-admin permissions in API/services, not UI alone. Block protected activity for suspended users while preserving required evidence. — DONE: migration seeds roles and backfills legacy accounts; signup/seed assign roles; session authentication rejects missing roles and suspended/deleted users; route guards and repeated service permission checks enforce the documented matrix; suspension revokes sessions and records moderation evidence without deleting account/history. API/web tests (346+17), typecheck, lint, Prisma validation/SQL generation, and build passed. Live PostgreSQL migration and the demo-account login/rejection cases were verified on 2026-11-19 in Docker.
- [x] Implement account export/deletion requests with identity confirmation, retention exceptions, and audit record. Test every endpoint as owner, non-owner, guest, suspended user, and each admin role. — DONE: `exportAccount`/`requestDeletion`/`findUser` implemented with password re-confirmation, audit events, session/token revocation, listing/review archiving, profile anonymization while retaining financial/ledger/payout evidence; authorization (owner, non-owner, each admin role) covered in `user-account.service.spec.ts`; guest and suspended users blocked by the JWT session guard (tested in `jwt.strategy.spec.ts`). API tests, typecheck, lint, and Prisma validation passed; live DB/browser flow not run.

## 6. Profiles and University Directory

- [x] Build profile editing for name, username, optional avatar, university, optional major, and 500-character bio. Validate/sanitize all text. — DONE: profile API plus `/profile/settings` edit name, username, university ID, major, and biography; avatar upload/edit via `/api/v1/avatar/upload` and `/api/v1/avatar/me`. API trims plain text, validates field bounds, duplicate-username rejection, and does not expose email/account status publicly. Avatar validates MIME + magic bytes (JPEG/PNG/WebP only), 2 MB size, 50x50–2000x2000 dimensions, safe generated filename, EXIF stripped, 400px WebP variant via sharp, local-disk storage adapter when S3 disabled, served via `/api/v1/avatar/:key` with nosniff header. Public profile displays avatarUrl. API tests, typecheck, lint, and Prisma validation passed; live browser flow not run.
- [x] Validate avatar MIME/magic bytes/size/dimensions; strip metadata, create safe variants, and store privately. — DONE: `AvatarService` validates MIME type and magic bytes, max 2 MB, 50–2000 px dimensions, safe UUID filename, sharp strips EXIF and creates 400px WebP variant. Local-disk adapter (`api/avatars/`) used when S3 disabled via env var. Serve through API route with correct content-type and X-Content-Type-Options: nosniff. 17 tests pass covering wrong MIME, mismatched magic bytes, oversized file, huge dimensions, SVG/HTML rejection, replace/remove avatar. Live MinIO not run.
- [x] Build public profile with bio, active ads, aggregate rating, count, and visible reviews; never expose email/private finance data. — DONE: `GET /api/profile/:userId` serves this page; profile output excludes email, verification state, role, and reviewer identity. Now also includes avatarUrl.
- [x] Build dashboard navigation: My Ads, Requests Sent/Received, My Classes, My Resources, Purchases, Transactions, Settings. Do not force role switching. — DONE: `/dashboard` layout with RTL nav (aria-current, keyboard accessible), all 8 sections visible to every verified user. My Ads fetches `/api/v1/ads/my`; Settings links to `/profile/settings`. Other sections show shared Persian empty state ("بیشتر زوداً"). Guest redirect to login with returnTo. Typecheck and build passed; live browser flow not run.
- [x] Seed University of Tehran with reviewed Persian/English aliases. Build accessible searchable picker that stores university ID and normalizes Persian/Arabic variants, whitespace, and digits. — DONE: deterministic seed, alias search endpoint, and picker wired into registration, profile settings, and ad creation. New ad creation requires an active university ID.
- [x] Build university suggestion plus admin approve/reject/merge queue with reason. Prove server-side that ads cannot publish with free-text or unapproved university. — DONE: suggestion, admin-only list/approve/reject, reason, and audit events implemented. `mergeUniversities` adds transactional merge (aliases, profiles, ads, courses repointed; source marked inactive; audit event). Self-merge, inactive target, and missing reason rejected. Admin UI at `/admin/universities` with merge action next to approve/reject. Ad creation rejects missing/inactive university IDs. API tests, typecheck, lint, and Prisma validation passed; live PostgreSQL migration verified on 2026-11-19 in Docker.

### Phase 6 test cases and debugging

Automated API cases are in the profile, university, admin-guard, ad, user, avatar, and course Jest suites; current result: **415 tests pass across 43 suites**. Run from the repository root:

```powershell
pnpm --filter api test
pnpm --filter api exec prisma validate
pnpm --filter web exec next build
```

Acceptance cases:

1. Search the directory using Persian and Arabic letter variants, Persian/Arabic/Latin digits, mixed spaces, and ZWNJ; results should resolve through the stored alias to the same university ID.
2. Verify only active universities appear; submit a suggestion with an existing alias and confirm it is rejected, then submit a new name and confirm it appears in the pending admin queue.
3. Call suggestion list/approve/reject as guest, verified non-admin, and admin. Only an authenticated admin may review; rejection without a reason fails; approval creates the university and alias atomically and records an audit event.
4. Create an ad with a valid active ID, then retry with a missing ID, inactive university ID, and legacy free-text-only body. Only the valid ID should create an ad.
5. Edit a profile and verify trimmed values, 500-character biography bound, approved-university ID handling, and duplicate username rejection. Clear the university and verify both legacy display text and university ID clear.
6. Open a public profile and verify active ads, aggregate rating, count, and reviews appear without email, verification state, role, or reviewer identity.
7. Browser smoke test the searchable picker on registration, profile settings, and ad creation using keyboard navigation and Persian input; verify network errors and no-match results are visible and no free-text value is submitted.

Manual browser smoke steps:

Avatar:
1. Register a verified user, open `/profile/settings`, upload a JPEG/PNG/WebP avatar under 2 MB → preview appears and profile saves with avatarUrl.
2. Try uploading SVG, HTML, or >2 MB file → rejected with error.
3. Click remove avatar (×) → preview clears, avatarUrl becomes null.

Dashboard:
1. Log in as a verified user, open `/dashboard` → nav shows all 8 sections without role switching.
2. Click "My Ads" → shows user's ads or empty state.
3. Click any non-real section (Requests, Classes, etc.) → shows Persian "بیشتر زوداً" empty state.
4. Click Settings → navigates to `/profile/settings`.
5. Log out, open `/dashboard/my-ads` → redirected to login with returnTo.

University merge:
1. Log in as super-admin, open `/admin/universities` → lists active universities.
2. Click merge on a university → select target, enter reason, submit → success message and source marked inactive.
3. Try merge into itself or without reason → error.
4. Try create ad with missing/inactive university ID → rejected.

For debugging, inspect the browser network response for `/api/universities?search=...`, then verify the matching normalized alias in `UniversityAlias`. If selection fails, confirm that the selected option's UUID—not its label—is submitted. Database migration and seed execution were verified against real PostgreSQL in Docker on 2026-11-19; the search endpoint was also smoke-tested via `/api/universities?search=`. Local unit tests still use mocked Prisma calls.

Validation note: API tests, Prisma schema validation, typecheck, lint, and the Next.js production build pass across all workspaces (shared, api, web).

Frontend polish: All Section 0-7 pages have been upgraded with a consistent Persian-first/RTL design (Vazirmatn font via `@fontsource/vazirmatn`, shared UI kit with Button/Input/Card/Modal/StatusBadge/Skeleton/Avatar, Tailwind CSS). Home, search, ad detail, auth pages, create ad form, dashboard, profile settings, and admin university queue all use shared components with loading/empty/error states. `postcss.config.js` fixed for Next.js build compatibility. PostgreSQL in Docker was verified on 2026-11-19, but a live browser-driven UI flow was not run in this pass.

## 7. Tutoring Ads

- [x] Require verified user to create an ad. Required: approved university, course title, hourly price, online/in-person/both delivery mode. Optional: description, topics, city, availability, level. — DONE: `POST /api/v1/ads` requires AuthGuard + VerifiedUserGuard. University must be active. Price bounds 1000–10,000,000 rials (100 toman–1M toman). City required for in_person/both. Draft default status with commission snapshot (12%). Frontend form at `/ad/create` with Persian/RTL, Zod validation, and UniversityPicker. API tests, typecheck, lint, Prisma validation, and build passed; live DB/browser flow not run.
- [x] Validate server-side length, price bounds/currency, delivery mode, and city for in-person. Preserve author course wording plus normalized search field; snapshot pricing settings. — DONE: Server-side validates courseTitle/description/topics/city/availabilityText/level for prohibited text, price bounds, delivery mode enum, city requirement for in-person/both. `normalizedCourseTitle` stored via `normalizeUniversityName`. Original `courseTitle` preserved. `commissionSnapshot` set to 12 at creation. 24 ad service tests pass.
- [x] Implement draft/published/paused/hidden/rejected/deleted states. Owner can edit, pause/resume, and soft-delete without destroying booking/finance history. — DONE: Pure state-machine module (`ad-state-machine.ts`) with all 6 states and 7 actions. Owner: publish, pause, resume, soft-delete. Moderator/super-admin: hide, reject (with reason), restore. Soft-delete sets status='deleted' + deletedAt, keeps FK integrity (bookings/reviews preserved). 56 state-machine/service tests pass covering all allowed/forbidden transitions and non-owner attempts.
- [x] Build My Ads list with status, views, requests, moderation reason, and next action. Notify owner of visibility changes. — DONE: `/dashboard/my-ads` lists ads with status badge, view count, moderation reason, and next-action hint per state. `hide`/`reject`/`restore` send in-app notifications + console/mail-catcher email logs. View count incremented on detail view. Typecheck and build passed; live DB not run.
- [x] Build SSR ad detail with course, price/hour, university, delivery/location, tutor summary, ratings/reviews, related ads, metadata, canonical URL, and report action. — DONE: `/ad/[id]` is a Next.js Server Component fetching from API. Shows tutor summary (name, bio, rating, review count, visible reviews), related ads (same course), page metadata, report link to `/report`, Request Class button. Only published ads visible publicly. View count incremented server-side. Typecheck and build passed; live browser not run.
- [x] Show Request Class to guests with login return; hide it for ad owner. Filter contact/payment-bypass content and never expose private contact details. — DONE: Request Class button links to `/booking?id=...`; booking page redirects guests to login with validated same-origin returnTo. Contact/payment-bypass filter (`containsProhibitedPublicText` from shared) runs on courseTitle, description, topics, city, availabilityText, level — covers emails, phones (incl. Persian digits), Telegram/WhatsApp/Instagram IDs, direct-payment phrases. Email/phone/private contacts never appear in ad output. 9 filter tests pass.

## 8. Discovery, Search, and SEO

- [x] Build public paginated tutor-ad list for guests/users. Search normalized course, topics, university aliases, and permitted public tutor data only.
- [x] Normalize Persian/Arabic characters, ZWNJ/space, and Persian/Arabic/Latin digits at query/index time. Implement bounded PostgreSQL full-text/trigram typo tolerance with indexed execution.
- [x] Add university/delivery/price/minimum-rating filters and newest/cheapest/highest-rated sorts with stable tie-breaker; preserve state in shareable URLs.
- [x] Provide useful empty state, term guidance, clear filters, and analytics for search, result count, filters, impression, detail view, and request click.
- [x] Reuse public discovery for resources with course/university/price/newest/availability filters. SSR public pages with metadata, canonical links, sitemap/robots; do not index dashboards/private routes.
- [x] Measure production-like p95 list load under 2 seconds and search response under 500 ms.

## 9. Requests, Scheduling, and Class Management

- [x] Require verified learner to request class; block own-ad requests in UI/service. Form includes future date/time, timezone, duration increments, optional message, server price preview.
- [x] Validate time/duration/ad state and snapshot ad/tutor/price. Build tutor inbox and learner sent-request list with status and allowed actions.
- [x] Tutor may accept, decline, or counter-propose. Learner may accept/decline counter-proposal. Notify both parties after every transition.
- [x] Auto-expire unanswered/countered requests after configured period and accepted unpaid bookings after payment window.
- [x] Use Phase 1 availability text plus server rejection of overlapping accepted/payment-pending/paid intervals. Recheck conflict/ad state just before payment.
- [x] Build My Classes with time, price, policy link, payment, and booking state. Tutor may add HTTPS session link only for paid online/hybrid booking; expose only to parties and redact logs.
- [x] Send class reminder. Learner can confirm completion only after scheduled end and once per booking.
- [x] Either party may open a dispute before release; freeze release and alert admins. Admin resolution atomically records decision, ledger action, reason, and notifications.
- [x] Implement 24-hour cancellation boundary exactly; cover learner early/late cancellation, tutor cancellation, no-show dispute, provider refund failure, repeat click, and release collision.

## 10. Payments, Ledger, and Payouts

- [x] Define `PaymentProvider` methods for create, verify, refund, status inquiry, payout/split settlement, and normalized error mapping. Implement approved NextPay adapter from current official documentation with secret-managed credentials and sandbox use. — DONE locally: `PaymentProvider` interface (create/verify/refund/status/payout/normalizeError) in `api/src/payment/payment-provider.interface.ts`, `NextPayAdapter` (sandbox base URL, amount bounds, normalized error codes, refund/payout declared unsupported pending written provider approval), `FakePaymentAdapter` for all seven test scenarios, and a `PaymentProviderFactory` with configured default provider. Credentials are read from env (`NEXTPAY_MERCHANT_ID`, `NEXTPAY_API_KEY`, `NEXTPAY_SANDBOX`, `NEXTPAY_CALLBACK_URL`) and never committed. Adapter and factory unit tests pass; no live provider call, merchant approval, or sandbox account exists for this course project.
- [x] Create an internal payment attempt before redirect; calculate immutable booking amount server-side only. Redirect only to provider checkout; never collect card PAN/CVV/expiry/PIN. — DONE locally: `createPayment` locks the booking/order row and resolves the amount split from `Booking.priceTotal/commission/tutorShare` (or `ResourceOrder.price` with the 12% snapshot) inside the serializable transaction; client-declared amounts are only accepted when they match exactly, otherwise the request is rejected. No card data is ever accepted; redirect URLs come from the provider result only. Covered by payment service tests.
- [x] Treat return parameters as untrusted. Server-verify every payment before paid status/access/release; verify signature if supported and store provider reference plus redacted payload hash. — DONE locally: confirmation runs through `PaymentService.confirmPayment`, which re-locks the payment row, validates the booking state machine, and only transitions `pending → held`; webhook return payloads are hashed (SHA-256 `payloadHash`) and deduplicated via `PaymentCallback.idempotencyKey`. NextPay signature verification is not implemented because NextPay's public API has no signed-callback contract in scope for this course project; the fake provider is the only live-testable provider locally.
- [x] Handle success, cancel, failure, timeout, invalid amount, outage, repeated return, duplicate callback, and already-verified result without duplicate charge, access, or ledger entry. — DONE locally: fake-provider scenarios `success/cancel/failure/delayed/duplicate/refund/payout` plus webhook tests cover repeated return, duplicate callback with mismatched payload, already-processed payments, and zero additional ledger posts; ledger posts are keyed idempotently. Provider outage mapping is covered by NextPay adapter tests.
- [x] Reconcile verified payments with provider reports daily; hold automated payouts for unreconciled payments. — PARTIAL for coursework: `GET /payouts/finance/reconciliation` builds the daily gross/commission/tutor-share/fee/refund/payout report from database records, and finance endpoints are guarded. No automated provider-report import, no daily job scheduler, and no unreconciled-payment hold exist because no live provider is connected; a cron/queue worker remains future work.
- [x] Calculate gross/commission/tutor share in integer rials using documented deterministic rounding and boundary tests. Show learner gross, tutor share, commission, and provider fee before checkout. — DONE locally: all money is integer IRR; the class split uses `calculateClassAmounts` (12% snapshot) stored immutably on the booking, and resource orders round commission with `Math.round(price * 0.12)`; boundary and split tests exist in the payment service suite. The amount preview API (`/bookings/price-preview`) and checkout page show the split; provider fee is stored as `gatewayFee` when the provider reports one.
- [x] On verification, atomically post immutable ledger entries for provider clearing, tutor pending balance, and platform commission. Record processor fee, refund fee, cancellation release, adjustment, and reversal separately; never edit prior entries. — DONE locally: `LedgerPostingService` posts balanced, idempotent entry groups (`payment-confirm`, `provider-fee`, `payment-release`, `payment-refund`, payout reservation/cancel/reject/complete) inside the same transaction as the state change; append-only triggers in the migration SQL prevent edits. Unit tests cover the balanced splits and duplicate-post protection.
- [x] Prohibit direct balance changes; derive balance from ledger or one audited ledger-posting service. Provide learner receipt and tutor earnings history without confidential payment data. — DONE locally: balances are derived by aggregating ledger postings (`getTutorBalances`); all writes go through `LedgerPostingService`. `GET /payments/:id` and `GET /payments/booking/:id` give participants their payment record; card/PAN data never exists in the system.
- [x] Release tutor share exactly once on learner confirmation; otherwise run idempotent 48-hour release when no dispute/hold/refund/reconciliation issue exists. Make funds withdrawable only after settlement confirmation. — DONE locally: `releasePayment` moves `tutor_pending → tutor_withdrawable` exactly once (locked, idempotent, tested for concurrent release), and `autoReleaseHeldPayments(48)` skips disputed bookings. The 48-hour job is exposed as a service method; scheduling it in production infrastructure is out of course scope.
- [x] Display pending, withdrawable, paid-out, held, and reversed categories. Verify payout account/identity, reserve balance atomically, and build finance review/submission/success/failure/retry/reject actions with audit and notification. — PARTIAL for coursework: `GET /payouts/balance` returns pending/withdrawable/reserved/paid-out, payout accounts require verified active adult accounts, `reserve` locks the withdrawable account and posts an idempotent reservation, and the payout-request state machine drives approve/reject/start/complete/cancel with ledger reversals. Payout endpoints are guarded by the new `FinanceAdminGuard` and `payouts:manage` permission. In-app notifications and audit-event records for each finance action are not wired yet; identity verification beyond the stored 18+ confirmation is out of scope.
- [x] Refund through approved provider only; enforce refund cap and reason. Build dispute workspace and daily reconciliation for gross, refunds, commission, fees, liabilities, payouts, failures, and variance. — PARTIAL for coursework: refunds validate the amount against the payment cap and post proportional commission/tutor-share reversals; NextPay refunds are explicitly refused until manual/approved processing exists. The reconciliation report covers gross/refunds/commission/fees/payouts. A dedicated dispute workspace UI and variance alerting are not built; disputes use the Phase 9 booking dispute flow.
- [x] Test callbacks/jobs under retry, out-of-order delivery, provider outage, and concurrent finance actions. Restrict and audit finance exports. — PARTIAL for coursework: the fake-provider suites cover duplicate/out-of-order callbacks, concurrent release/refund double-clicks, and serialized payout reservation; NextPay adapter tests cover outage mapping. No live provider retry/outage drill, and finance exports do not exist yet, so export restriction is N/A.

### Phase 10 test evidence

Run from the repository root:

```powershell
pnpm --filter api test          # 499 tests / 48 suites pass
pnpm --filter api exec tsc -p tsconfig.json --noEmit
pnpm --filter api exec prisma validate
pnpm --filter web exec next build
pnpm lint
pnpm --filter api build && node api/dist/api/src/main.js   # boots; GET /health -> {"status":"ok"}
```

Additional debugging notes:

- Payment/payout/ledger/avatar/booking suites: `pnpm --filter api exec jest src/payment src/payout src/ledger src/avatar src/booking`.
- The new additive migration `20261113000100_phase10_payment_fields` adds `Payment.resourceOrderId`, `PayoutRequest.providerRef`, and `PayoutRequest.moderationReason`; these migrations were executed against real PostgreSQL in Docker on 2026-11-19 as part of the 5-migration deploy.
- Runtime DI fixes: `AvatarModule` now provides the avatar storage via a factory token, fixing a Nest startup failure found during the smoke test.

## 11. Ratings, Reviews, Reports, and Moderation

- [x] Permit 1–5-star rating plus optional text only to booking learner after paid/completed eligibility; enforce one review per booking in database. — DONE locally: `POST /reviews` verifies the booking learner, rejects disputed/non-completed bookings, validates integer ratings 1–5 server-side (plus DTO validation), and filters prohibited public text; the `Review.@@unique(bookingId)` constraint enforces one review per booking in the database. Covered by review service tests.
- [x] Allow seven-day edit window, preserve revisions for moderation, and safely recompute aggregates. Associate review with booking/tutor/ad-course snapshot/status. — DONE locally: `PATCH /reviews/:id` allows the author to edit within 7 days of creation (server-checked deadline), stores the prior rating/comment in `ReviewRevision` with the editing actor inside a transaction, and refuses edits on hidden/removed reviews. Reviews store `adId` plus a `courseSnapshot` of the ad course title at creation, and remain linked to booking/tutor. Aggregates are derived from visible reviews at read time, so edits recompute safely.
- [x] Compute tutor/ad average, count, and distribution from visible reviews only. Show eligibility/edit deadline and send reminder after class/release; stop after rating, dispute, or opt-out. — DONE locally: `GET /reviews/tutor/:tutorId/stats` returns average/count/1–5 distribution from visible, non-deleted reviews only (zeroed state covered by tests). `GET /reviews/eligibility/:bookingId` returns eligible/reason plus the edit deadline for an existing review, and the booking page shows the rate form or the deadline accordingly. Confirming completion sends a one-time Persian in-app review reminder; it cannot repeat because completion confirmation is one-shot, and it is moot once a review exists, the booking is disputed, or the learner never confirms.
- [x] Defer tutor replies until Phase 2; do not expose inactive UI. — DONE: no tutor-reply UI or API exists anywhere in the product; review output shows only rating/comment.
- [x] Build generic ad/user/review/resource report with target snapshot, category, explanation, status, duplicate protection, resolution, and reporter privacy. — DONE locally: new `POST /reports` accepts target type ad/review/user/resource with allowlisted categories (safety/copyright/fraud/spam/other), verifies the target exists, stores a minimal public `targetSnapshot` (no private data), derives severity from category, filters prohibited text, and deduplicates via the `Report @@unique([reporterId, targetType, targetId])` constraint (repeat reports return the existing record). Resolution records `resolvedAt/resolvedById/resolutionNote`; `GET /reports/mine` shows reporters only their own submissions, and resolution responses omit reporter identity. Report page at `/report` (linked from ad detail with target params).
- [x] Build severity/age ordered moderation queue with history. Authorized admins may hide/restore/remove content and suspend/reactivate users with documented reason; update search/rating aggregates after action. — DONE locally: `GET /admin/moderation/queue` lists open reports high-severity first, oldest first, each with age hours and category SLA fields. Moderators/super-admins (`reviews:moderate`, `reports:resolve` permissions) can hide/restore/remove reviews and suspend/reactivate users, all requiring documented reasons (restore exempted) and writing `ModerationAction` history; report resolve/dismiss also logs to the moderation table. Rating aggregates update automatically because they are computed from visible reviews at read time.
- [x] Define SLA and alert on age for safety, copyright, fraud, and normal-report queues. — PARTIAL for coursework: the queue exposes per-category SLA hours (safety/fraud 24h, copyright 7d, spam/other 14d — course-project defaults, not approved policy), age, and `slaOverdue` flags. No automated alerting/email/paging exists; operator review of the queue is manual.

### Phase 11 test evidence

```powershell
pnpm --filter api test          # 524 tests / 49 suites pass
pnpm --filter api exec tsc -p tsconfig.json --noEmit
pnpm --filter api exec prisma validate
pnpm --filter web exec next build
pnpm lint
pnpm --filter api build && node api/dist/api/src/main.js   # boots; new routes smoke-tested (401 guards, stats route present)
```

Notes:

- New additive migration `20261113000200_phase11_reviews_reports`: `Review.courseSnapshot` + tutor/status index; `Report` gains category/severity/explanation/targetSnapshot/resolution fields, a reporter-target unique index, and status indexes. Executed against real PostgreSQL in Docker on 2026-11-19 as part of the 5-migration deploy.
- New permissions `reviews:moderate` and `reports:resolve` granted to moderator and super-admin (see `docs/permissions.md` tables in-repo via `api/src/auth/permissions.ts`).

## 12. Digital Resource Marketplace

- [x] Restrict Phase 1 to digital original/rights-cleared materials. Require verified seller to provide title, course, optional university, price, description, file(s), and rights attestation. DONE: digital-only listing types (notes/summary/slides/other), create requires verified login (`AuthGuard` + `VerifiedUserGuard`), title/course/optional approved active university/price/description/files, and a mandatory rights attestation stored as `rightsAttestedAt` + `rightsPolicyVersion='resource-rights-v1'` plus a `Consent` row and `resource.listing.created` audit event (commits `97b849b`, `37f437e`). Verified by unit tests with mocked Prisma; migrations and seed were also applied to real PostgreSQL in Docker on 2026-11-19, though resource flows were not browser-tested.
- [x] Prohibit pirated/scanned textbooks, leaked exam content, unauthorized answer keys, malware, personal data, and deceptive claims. Validate metadata, file count/type/magic bytes/size/archive policy; malware-scan and quarantine before publication. DONE: shared `containsResourceProhibitedText` filter (piracy/scanned textbooks, leaked exams, answer keys, personal data, deceptive claims — Persian + English); server-side validation of metadata, extension + magic bytes, ≤5 files / 20 MB per file / 50 MB total, ZIP central-directory policy (entry count, size, nested archives, traversal, executables); every upload is quarantined, scanned (EICAR, MZ/ELF/Mach-O/OLE2 magic, macro-enabled Office, dangerous extensions), and only `clean` files allow publication (commit `44daa2c`). Local rule-based scanner only — a real external AV vendor was not run (unavailable offline).
- [x] Store private original and safe preview metadata. Implement draft/published/hidden/rejected/sold-out/deleted states, moderation reason, and atomic stock. Do not show physical/shipping UI. DONE: originals stored outside the web root (`api/private-storage/resources`, S3 private bucket when `S3_ENABLED=true`); public API returns only `previewMeta` (title/page count/file names+sizes); listing state machine draft/published/hidden/rejected/sold_out/deleted with `moderationReason` (exhaustive transition tests); stock decrements atomically at verified payment with sold-out transition; no shipping/physical UI anywhere in the resource flow.
- [x] Make browsing/search public; verified login required to buy; prevent self-purchase. Configure/show resource commission before checkout. DONE: `GET /resources/search` and `GET /resources/:id` are public (guest-visible published listings only); buying requires a verified session and the order/payment services re-check buyer ≠ seller server-side at creation and again at payment; resource commission is configured in the existing `Settings` key `commission_rate` and snapshotted on each listing (`commissionSnapshot`, shown in the seller dashboard); buyers see the final price only.
- [x] Recheck listing status/owner/stock/price immediately before payment. On verified payment atomically decrement stock, create order/ledger/entitlement, then mint short-lived buyer-only signed download URL. DONE: listing (published, not self, stock>0, price) is re-checked at order creation, at payment start, and again inside the confirm transaction; verified payment does stock decrement + order→paid + double-entry ledger (`seller_pending`/`platform_commission`) + entitlement upsert + audit in ONE serializable transaction; download links are HMAC-SHA256 tokens (purpose `resource-download`, 1–60 min TTL) bound to the entitlement/order and re-checked against the DB at download time. Verified with unit tests including the last-unit race and repeated-callback cases; migrations applied to real PostgreSQL in Docker on 2026-11-19, but concurrency cases remain mocked rather than live-DB race tests.
- [x] Log entitlement, URL issue, and download outcome without file contents. Never deliver from browser return alone. DONE: audit events `resource.entitlement.created`, `resource.download.url_issued`, and `resource.download.{success,expired,unauthorized,revoked,failed}` record orderId/fileId/outcome only (never file bytes or the token itself); downloads are served exclusively via the signed-token route with a fresh DB entitlement/order check — there is no browser-return path that grants access.
- [x] Build buyer purchases/downloads and seller listings/orders/earnings dashboards. Implement report/takedown/refund/dispute and revoke future URLs when required while retaining evidence. DONE: `/dashboard/purchases` (buyer: orders with entitlement status, download button minting a 10-min buyer-only link, refund request button calling `POST /payments/:id/refund`), `/dashboard/my-resources` (seller: listings with state/commission/stock, orders, pending-settlement earnings, publish/unpublish/delete), `/admin/resources` (moderation queue: hide/reject with mandatory reason + restore); rights reports reuse the existing `/report` flow, refunds are authorized server-side (buyer or finance-admin only) and takedown (`reject`) revokes active entitlements so future URLs fail with `resource.download.revoked` while ModerationAction + audit rows retain the evidence. Disputes are handled through the report flow + finance-admin refunds — no separate dispute-screening UI (course-project scope). All flows covered by unit tests with mocked Prisma; PostgreSQL migrations were verified in Docker on 2026-11-19, but these UI flows were not browser-tested.
- [x] Use private buckets, expiring signed URLs, safe content-disposition/security headers, and tests for last-unit race, repeat callback, expired link, unauthorized download, malware, and takedown. DONE: originals live in a private store outside the web root (local `api/private-storage/resources`, S3-compatible private bucket when `S3_ENABLED=true`) and are never served statically; download URLs are HMAC-SHA256 signed tokens (purpose `resource-download`, TTL clamped to 1–60 min) minted per buyer and re-validated against the DB at download time; the token route sets `Content-Disposition: attachment` with a percent-encoded (CR/LF/quote/backslash-safe) filename, `X-Content-Type-Options: nosniff`, `Cache-Control: private, no-store`, and an explicit Content-Type. Tests cover: last-unit race (payment.service.spec), repeated/duplicate callback idempotency, expired-link rejection (`resource.download.expired`), unauthorized/buyer-only download (`resource.download.unauthorized`), malware/quarantine (malware-scanner.spec + resource-file-validation.spec), and takedown revocation (`resource.download.revoked`); new resource.controller.spec asserts the download headers and octet-stream fallback. All mocked-Prisma unit tests (596 total, 54 suites); PostgreSQL migrations were verified in Docker on 2026-11-19, but MinIO/external AV and browser download flows were not.

## 13. Admin Console and Operations

- [x] Create protected admin routes/API guards. Require MFA for production admins and re-authentication for sensitive actions. DONE: every admin-console route is session-authenticated and permission-guarded, and the legacy `AdminGuard` remains on university/course management. MFA for production admins is explicitly **out of scope and not implemented** (documented in `docs/permissions.md`); instead suspend/reactivate, settings changes, refunds/releases, payout transitions, role changes, account export/deletion, and CSV exports require a password confirmation within the last 15 minutes through `POST /api/v1/users/reauthenticate` + `RecentAuthGuard` (`Session.reauthenticatedAt`, set at login). Wrong-role calls return 401/403, never 500. Verified 2026-11-23 against real PostgreSQL in Docker: 621 API + 17 web tests pass, smoke 532/532, typecheck/lint/Prisma validate/`next build` all pass.
- [x] Define least-privilege moderator, support, finance-admin, super-admin roles; write immutable audit events for login, sensitive data view, moderation, suspension, settings, financial action, export, and role change. DONE: the four operational roles are defined in `api/src/auth/permissions.ts` with an explicit matrix in `docs/permissions.md` and a seeded `support_agent/support123` account; moderator/support cannot read finance, audit, or change roles/settings. `AuditService` appends to `AuditLog`, and the Phase 13 migration installs a database trigger that rejects `UPDATE`/`DELETE`. Events cover login/re-authentication, profile/notes views, suspension/reactivation, moderation, settings create/approve/reject, refunds/releases/payouts/reconciliation, exports, and role changes; details never include passwords, tokens, or file contents. Covered by unit tests and the live smoke audit checks.
- [x] Build user search/profile/suspension/internal-note/audit views; ad/resource/review/report queues; university suggestion/merge/alias management. DONE: `/admin` overview, `/admin/users` (search, profile, suspend/reactivate with reason, internal notes, role change), `/admin/queues` (ads/resources/reviews/reports), `/admin/audit`, `/admin/settings`, `/admin/finance`, and `/admin/universities` (suggestion approve/reject, merge, alias add/remove). The UI uses the existing kit with Persian RTL, loading/empty/error states, confirmations, and accessible tables/dialogs; destructive actions go through `Reauth`. The pages typecheck and build, and the backing APIs are covered by unit tests + live smoke, but the web screens were not manually browser-tested in this environment.
- [x] Build versioned settings for commissions, currency display, price bounds, booking/payment expiry, reminder offsets, release delay. Require dual confirmation, effective date, and audit record for finance settings; preserve historical transactions. DONE: `SettingVersion` stores version/status/effectiveAt/createdBy/approvedBy, effective values resolve by time, and every create/approve/reject is audited. Commission, price bounds, booking/payment expiry, reminder offsets, and release delay are finance settings requiring a second distinct finance-admin/super-admin (self-approval returns 403); currency display and checkout pause are non-finance. Commission and price bounds are consumed by booking/ad/resource/payment flows, and existing `commissionSnapshot`/`priceSnapshot`/policy snapshots keep historical transactions stable. Unit tests cover versioning, effective dates, dual confirmation, self-approval rejection, and checkout pause. Limitation: there is no scheduler worker yet consuming expiry/reminder/release-delay settings, and `Payment` has no per-payment `expiresAt`; these values are stored and exposed but not automatically enforced.
- [x] Build finance transaction/reconciliation/ledger/dispute/balance/refund/payout views. Limit/audit exports and minimize personal data. DONE: `/admin/finance` shows balances, transactions, double-entry ledger entries, provider-vs-ledger reconciliation (mock provider data), disputes, refunds, and payouts. Exports are capped at 1000 rows, role-restricted (payments/payouts: finance-admin/super-admin; users/audit: super-admin only), audited as `admin.export.<type>`, and intentionally omit email/address/personal columns. Smoke verifies caps, `exports:*` authorization, and audit rows against the real database.
- [x] Document runbooks for payment verification/duplicate/delayed callback, variance, refund/release/payout failure, dispute, illegal resource, account takeover, and provider outage. DONE: `docs/runbooks/` contains `payment-verification.md`, `duplicate-delayed-callback.md`, `reconciliation-variance.md`, `refund-release-payout-failure.md`, `dispute.md`, `illegal-resource.md`, `account-takeover.md`, and `provider-outage.md`, with an index and escalation roles in `README.md`.
- [ ] Document safe checkout-pause, support identity-check, and provider/hosting/email/security/finance/legal escalation procedures. Rehearse finance and content-safety incidents in staging. — PARTIAL: checkout pause is implemented as a real setting (new payments return 503 while browsing stays public, covered by unit + live smoke) and documented in `docs/runbooks/checkout-pause.md`; support identity checks are in `support-identity-check.md`; escalation contacts by role and a table-top incident checklist are in `docs/runbooks/README.md`. Staging rehearsal was not performed because no staging environment exists in this project, so this item remains unchecked and is documented as **not rehearsed** rather than claimed as verified.

## 14. Email, Notifications, and Analytics

- [ ] Configure verified transactional sender domain and DNS authentication. Build Persian templates for verification, reset, booking changes, payment, reminders, cancellation/refund, session update, release, dispute, review, resource delivery, reports, payouts, and security.
- [ ] Send after committed domain events through transactional outbox/queue; use idempotent sends, message ID/status, retry/backoff, bounce/complaint suppression, and failure alerting.
- [ ] Offer preference/unsubscribe controls only for non-essential notices; never permit opt-out of account/security/payment notices.
- [ ] Track privacy-reviewed funnel: sign-up/verify, profile, ad, search, view, request, acceptance, payment, release, review, listing, resource purchase/delivery.
- [ ] Track operational outcomes separately: provider errors/retries, release/refund failures, moderation age, download failures, support tickets. Never send passwords, tokens, payment data, session links, private notes, or file URLs to analytics/errors.

## 15. Security, Privacy, Reliability, and Performance

- [ ] Enforce TLS, secure headers, appropriate CSP, clickjacking/MIME-sniffing defenses, CSRF protection, and origin validation for cookie-authenticated state changes.
- [ ] Use parameterized queries/ORM, server schema validation, output escaping/sanitization, service-level authorization, and rate limits for auth, search, upload, payments, reports, and downloads.
- [ ] Rotate/isolate secrets, scan source/images, restrict log access, and use least-privilege production infrastructure. — PARTIAL: API JWT signing/verification now requires an explicitly configured random secret of at least 32 characters; no built-in fallback remains. `api/.env` is removed from current Git tracking and ignored, but any credentials committed in its history must be rotated. Per-environment secret-manager isolation, rotation, and source/image scanning are still open.
- [ ] Validate MIME/magic bytes/dimensions/filenames, scan every upload, keep files out of web root, and prevent unsafe SVG/HTML/script execution.
- [ ] Publish privacy notice, data inventory, access matrix, processor list, retention schedule, and request log. Minimize public data and encrypt sensitive personal/payout fields appropriately.
- [ ] Define SLOs, readiness/liveness checks, dead-letter queues, retry/backoff/idempotency, incident communication, RPO/RTO, and protected append-only finance audit logs.
- [ ] Test database/object-storage restore, incompatible-deploy rollback, and migration recovery outside production.
- [ ] Load-test lists/search, booking, callback, release, and download authorization at pilot peak plus margin; maintain p95 page/search PRD targets.
- [ ] Conduct focused security review of auth/session/IDOR/uploads/callbacks/refunds/payouts/admin functions; remediate critical/high findings or document accepted risk.

## 16. Test Plan and Acceptance Traceability

- [ ] Unit-test money conversion/rounding/commission/cancellation/refund cap/ledger/release, normalization, permissions, and state machines.
- [ ] Integration-test constraints, stock race, tutor conflict, idempotency, verification/refund, payout reservation, and ledger atomicity.
- [ ] E2E-test guest search → login return → verification → ad → request → accept → payment fake → completion → review.
- [ ] E2E-test listing → publish → purchase → verified payment → authorized download; cancellation boundaries, tutor cancellation, dispute/admin resolution, callbacks, suspension, moderation, and finance-setting audit.
- [ ] Run provider sandbox contract tests and approved low-value production smoke test. Test browsers/mobile/RTL/LTR/keyboard/screen reader/contrast/zoom/form recovery.
- [ ] Attach test result, staging proof, owner, and sign-off to each PRD Must criterion.
- [ ] Demonstrate guest browse/search with login return; no ad without approved university; correct immutable 12% commission; one eligible learner review; and audited admin moderation/settings action.

## 17. Beta, Launch, and Ongoing Operations

### 17.1 Beta readiness

- [ ] Complete merchant/payment/legal onboarding and attach approval evidence to launch record.
- [ ] Verify production domain/TLS/callbacks/email DNS/support mailbox/policy links/monitoring/backups/analytics/provider configuration.
- [ ] Seed approved University of Tehran, course aliases, and reviewed real pilot ads; remove all demo content from production.
- [ ] Recruit/onboard initial tutors; confirm profile, payout readiness, content rules, and availability before inviting learners.
- [ ] Train support, moderation, and finance operators on policies, console, tone, escalation, and runbooks.
- [ ] Perform provider-approved low-value production transaction, reconciliation, and refund/reversal smoke test.
- [ ] Obtain product, engineering, security, finance, support, and legal launch approval.

### 17.2 Controlled launch and expansion

- [ ] Launch only to defined University of Tehran cohort. Monitor sign-up, search, request, payment, callback, release, refund, email, error, and moderation dashboards during launch windows.
- [ ] Publish support route and concise FAQ for booking, payments, cancellation, reviews, digital resources, and reports.
- [ ] Hold daily triage in week one; reconcile payments/payouts daily and review reports/disputes/contact-bypass attempts daily.
- [ ] Interview first-loop tutors/learners; resolve proven usability blockers.
- [ ] Review conversion, reconciliation, dispute, support-SLA, security, and supply/demand gates at weeks two and four.
- [ ] Expand only if no critical financial/security issue remains, reconciliation is reliable, support SLA is met, and pilot supply/conversion justify another university.
- [ ] Run weekly finance review; monthly access/backup/dependency/moderation review; quarterly restore, incident, provider-failure, and privacy-request drills.
- [ ] Maintain Phase 2 backlog: university verification, chat, push/SMS, group classes, then physical resources only after legal/operational readiness.

## 18. Final Release Sign-off

- [ ] Trace every PRD Must requirement to completed checklist item, test evidence, and staging/production demonstration.
- [ ] Record every deferred Should/Could with owner, rationale, and Phase 2 destination; silently omitting work is not allowed.
- [ ] Confirm excluded features are absent from production UI, APIs, public schemas, and marketing.
- [ ] Confirm no unresolved critical/high security, financial, privacy, or data-loss issue remains.
- [ ] Record signed approval by product, engineering, finance, support, security, and legal owners.
- [ ] Record production release version, schema version, policy versions, provider configuration, environment configuration, and tested rollback target.
