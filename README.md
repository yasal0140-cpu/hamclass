# Hamclass — Student Tutoring Platform

Hamclass is a student-to-student tutoring marketplace built as a university course project. Learners can browse and search tutoring ads by university and course, request a class, complete a **manual card-to-card** payment that a finance admin reviews and confirms, and leave a review; tutors publish and manage ads and requests; and admin, moderator, support, and finance roles get separate consoles. The Next.js web app and NestJS API run on the host, PostgreSQL runs in Docker, and the whole flow is local and demo-only: no real payment gateway is called and nothing is deployed to production.

## Tech stack

| Area | Technology |
| --- | --- |
| Monorepo | pnpm workspaces (`web`, `api`, `packages/shared`) |
| Web | Next.js 14 (App Router), React 18, TypeScript, Tailwind CSS, next-intl (Persian/RTL), React Hook Form + Zod |
| API | NestJS 10, TypeScript, Prisma 5, JWT authentication, class-validator, Swagger/OpenAPI |
| Database | PostgreSQL 17 in Docker, Prisma migrations, `pg_trgm` search, SQL constraints and ledger triggers |
| Email | Console transport and local outbox (`api/.dev-outbox.log`); optional Mailpit container |
| Payments | Manual card-to-card flow (`manual_card` provider) with finance confirmation; mock `fake` provider kept for seeded/test fixtures; no real gateway |
| Tooling | Jest, Playwright (browser e2e), ESLint, Prettier, TypeScript, Docker Compose |

## Prerequisites

- **Node.js 18+** — verified with Node.js 24.21.0
- **pnpm** — verified with pnpm 12.16.1
- **Docker Desktop** with Compose v2 — verified with Docker 29.9.2 and Compose v5.6.1
- **PowerShell** on Windows — the commands below use PowerShell syntax

Make sure Docker Desktop is running before starting:

```powershell
docker info
docker compose version
```

## Quick start (from scratch)

Run these commands from the repository root. The API and web app run in two separate terminals; the database runs in Docker.

### 1. Install dependencies

```powershell
pnpm install --frozen-lockfile
```

### 2. Create the local environment files

```powershell
Copy-Item api\.env.example api\.env
Copy-Item web\.env.example web\.env.local
```

`api/.env` is required: both the NestJS API and the Prisma CLI read it. `web/.env.local` is optional because the web app defaults to forwarding API calls to `http://127.0.0.1:3001`, but copying the example is harmless. Neither file is committed.

### 3. Start PostgreSQL

```powershell
pnpm db:up
```

This starts the `hamclass-db` container on host port **5434** and waits until its health check passes.

### 4. Apply migrations and seed the demo data

Run the two steps separately:

```powershell
pnpm db:migrate
pnpm db:seed
```

Or use the combined command, which runs `db:up`, migrations, and the seed:

```powershell
pnpm demo:setup
```

The seed is idempotent, so both paths are safe to run again. It creates 15 universities, 7 courses, 8 demo accounts, 10 ads (8 published, 1 paused, 1 hidden), 3 digital resources (2 published, 1 draft), 10 bookings across the main learner/tutor states (pending, confirmed, counter-proposed, payment-pending, awaiting payment confirmation, paid, completed, disputed, cancelled) with matching payments and balanced ledger entries, a visible review plus a hidden review for the moderation queue, 4 notifications, and an open report for the admin queue. Booking 310 and payment 406 are a pending manual card-to-card submission with tracking code `seed-tracking-406` waiting for finance review.

### 5. Start the API — Terminal 1

```powershell
pnpm dev:api
```

Wait for `API running on http://localhost:3001`. The API reads `api/.env` and listens on port **3001**.

### 6. Start the web app — Terminal 2

```powershell
pnpm dev:web
```

Open **http://localhost:3000**.

### 7. Run the smoke test — Terminal 3

With the API still running:

```powershell
pnpm smoke:api
```

The smoke test checks Swagger, registration, the public demo config and email-verification flag behavior, login state handling (suspended/wrong-password), every seeded demo account, profile/avatar validation, ad create/edit/lifecycle/delete and guest search filters, booking accept/decline authorization, payment/review flows (including manual card-to-card submission, finance review, confirm/reject, and the 12% commission/tutor-share ledger split), reports, admin moderation/restore and university suggestions, account export, malformed-UUID 400 handling, wrong-role 401/403 checks, and a broad GET sweep for 500 errors. It prints a PASS/FAIL table and exits non-zero on failure. It takes about a minute because it waits for a booking slot to end. It also creates test records (an account, ads, bookings, payments, and so on); run `pnpm db:reset` afterwards if you want the pristine seed data back.

> Verified on 2026-12-19 against real PostgreSQL: `pnpm smoke:api` passed **749/749** checks; API unit tests **790/790** (77 suites) and web tests **17/17** (3 suites) passed; `pnpm typecheck`, `pnpm lint`, `pnpm db:validate`, and `pnpm build` passed; `pnpm e2e` passed (create-ad **10/10** and UI **33/33**). The quick-start setup itself was previously verified from a clean volume on 2026-12-01; the manual-card migration and seed were applied to the running PostgreSQL on 2026-12-19.

### 8. Run browser end-to-end checks — Terminal 3 (optional)

With the API and web app still running and the demo data seeded:

```powershell
pnpm e2e
```

`pnpm e2e` runs two Playwright suites and prints PASS/FAIL tables:

- `pnpm e2e:create-ad` logs in as `tutor_math` through the real UI, checks per-field Persian validation errors on `/ad/create`, creates a draft ad with a valid UUID university and a normal toman price, asserts the POST response is HTTP 201 with no unexpected console errors or CSP violations, checks the ad appears in `/dashboard/my-ads`, and verifies the persisted row directly in PostgreSQL.
- `pnpm e2e:ui` logs in as the seeded tutor, learner, finance-admin, and admin accounts and sweeps the UI as guest, learner, tutor, finance-admin, and admin. It covers the login states (hidden forgot-password link, normal `unverified_user` login, suspended message), profile validation/blank major, avatar validation, dashboard pages with seeded data (no placeholder screens), the `/dashboard/my-ads` publish/pause/resume/delete buttons, accepting a fresh pending booking from the tutor inbox, submitting a report, the full manual card flow (seeded booking 310 awaiting confirmation; fresh booking showing card details, learner submit, finance reject, retry, finance confirm, ledger split, and paid booking page), logout, learner booking/detail flows, all admin pages (finance tabs including `کارت به کارت`, moderation queues, user search), guest public pages, every seeded ad detail page (published, paused, hidden, and missing), home featured links, header search, and footer policy links. It also fails on unexpected console errors, uncaught page errors, or CSP violations.

Playwright is a root devDependency. Install its Chromium once with `pnpm exec playwright install chromium`, or let the scripts use an existing Chromium/Edge/Chrome (common Windows paths are auto-detected; set `BROWSER_EXECUTABLE` to override). In the 2026-12-18 environment Playwright's Chromium download was blocked with HTTP 403, so the scripts used the locally installed Microsoft Edge (`C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe`) via `executablePath`; if no browser binary is found the scripts exit non-zero with a clear message. Both suites mutate demo data (they create fresh ads, a booking, and reports; the profile check temporarily clears and restores the tutor's optional major); run `pnpm db:reset` to restore seed data. Logs/screenshots go to the ignored `e2e-artifacts/` directory.

## URLs

| What | URL |
| --- | --- |
| Web app | http://localhost:3000 |
| API health | http://localhost:3001/health |
| API base | http://localhost:3001/api/v1 |
| Swagger UI | http://localhost:3001/docs (redirects to http://localhost:3001/api/v1/docs) |
| OpenAPI JSON | http://localhost:3001/api/v1/openapi.json |
| Mailpit UI (optional) | http://localhost:8025 |
| Mailpit SMTP (optional) | `localhost:1025` |
| PostgreSQL | `127.0.0.1:5434`, database `tutoring`, user `postgres`, password `tutoring123` |

### Optional Mailpit

Mailpit is behind the Compose `extras` profile and is not needed for the demo:

```powershell
docker compose --profile extras up -d mailpit
```

The application defaults to `MAIL_TRANSPORT=console`, so verification (only when `REQUIRE_EMAIL_VERIFICATION=true`) and password-reset links are written to the API console and `api/.dev-outbox.log`; Mailpit will not receive them unless you configure SMTP in `api/.env`.

### Email verification flag

`REQUIRE_EMAIL_VERIFICATION` defaults to `false`. In the default demo mode every account is treated as verified: registration signs the user in and redirects to login with a success message, the `/verify-email` page is gone, and verification endpoints remain available only for the flag-on mode. Email format and uniqueness are still validated. The forgot-password-by-email link is hidden unless email delivery can actually send mail (`MAIL_TRANSPORT` other than console); navigating to `/forgot-password` directly shows how to contact support. Set `REQUIRE_EMAIL_VERIFICATION=true` to restore the original verification-link flow.

### Manual card-to-card payment settings

After the tutor accepts a booking, the learner sees the transfer card details on `/booking/<id>`. Set `CARD_NUMBER` (default `6037 0000 0000 0000`) and `CARD_HOLDER_NAME` (default `[نام صاحب کارت]`) in `api/.env`; the values are exposed through `GET /api/v1/config/public`. The learner transfers the amount outside the app, optionally enters a tracking code, and clicks `پرداخت کردم` (`POST /api/v1/payments/manual-card`). A finance admin (`finance_admin`) then reviews it under `/admin/finance` → `کارت به کارت` (`GET /api/v1/admin/finance/manual-card`) and confirms or rejects it (`POST /api/v1/admin/finance/manual-card/:paymentId/confirm` or `/reject`, requiring recent password confirmation). Confirmation marks the payment held and the booking paid and posts the balanced ledger split; rejection returns the booking to `confirmed` for a retry.

## Demo changes

Changes made for the course demo on branch `demo-fixes`:

1. **Email verification bypass flag.** `REQUIRE_EMAIL_VERIFICATION` (default `false`) treats accounts as verified, removes the verify-email page/banners/links, seeds `unverified_user` as a normal account, exposes `GET /api/v1/config/public`, and hides email-based password reset when mail delivery is not configured.
2. **Ad details, seeded data, and full UI flows.** The home page now loads real newest ads from the API instead of linking to hardcoded IDs, so every seeded ad opens with tutor info, price, reviews, and the request-class button. Ad detail returns paused/hidden ads with a clear status notice and keeps a friendly not-found state only for deleted/missing ads. The `/dashboard/my-ads` page has real publish/pause/resume/delete actions, and `/dashboard/requests-received`, `/dashboard/requests-sent`, `/dashboard/my-classes`, and `/dashboard/transactions` are real API-backed pages (the `ComingSoon` placeholder component is gone). The seed includes realistic bookings in multiple states, payments/ledger entries, resources, reviews, notifications, and a report, and `GET /api/v1/payments/mine` backs the learner transaction history. `pnpm e2e` exercises the guest, learner, tutor, finance-admin, and admin UI flows with 33 UI-flow checks plus the 10-check create-ad suite.
3. **Legal disclaimers removed.** Removed the `این توضیحات برای پروژه درسی است و مشاوره حقوقی نیست` footer/policies sentence and similar coursework/legal disclaimers and demo-payment disclaimers from the footer, `/policies`, and the Persian/English locale files. The policies page now shows neutral usage, privacy, content, payment, seller, and rights-reporting copy. The browser e2e suite asserts that the disclaimer phrases are absent from the home page, policies page, and a resource detail page.
4. **Support email configuration.** A single `SUPPORT_EMAIL` value (default `yasal0140@gmail.com`) is exposed through `GET /api/v1/config/public`; the footer support link uses `mailto:yasal0140@gmail.com` and shows the address, the `/forgot-password` unavailable notice shows the same address with a mailto button, and transactional mail footers/reply-to use the same configured value. The e2e suite verifies the footer mailto link and visible address on public pages and the forgot-password page.
5. **Manual card-to-card payments.** Replaced the in-app gateway step with a manual card-to-card flow behind the new `manual_card` provider (`ManualCardPaymentAdapter`) and reusable payment/ledger/refund/release code. `CARD_NUMBER` (default `6037 0000 0000 0000`) and `CARD_HOLDER_NAME` (default `[نام صاحب کارت]`) are exposed via `GET /api/v1/config/public`. After a tutor accepts a booking, the learner sees the card details and amount on `/booking/<id>`, optionally enters a tracking code, and submits «پرداخت کردم» (`POST /api/v1/payments/manual-card`); the booking moves to the new `payment_submitted` state (`PAYMENT_SUBMITTED`, payment pending) and the new state machine events `submit_payment`/`reject_payment` guard the transition. A finance admin or super-admin reviews submissions under `/admin/finance` → `کارت به کارت`, then confirms or rejects with a recent-password check: confirmation moves the payment to held and the booking to paid, posts the balanced ledger split (12% platform commission, 88% tutor share using the existing ledger accounts), queues the receipt mail, records audit/analytics, and is idempotent on repeat clicks; rejection cancels the payment and returns the booking to `confirmed` so the learner can retry. Refunds and release keep using the existing ledger reversal paths. The seed adds a pending sample (booking 310 / payment 406 with tracking code `seed-tracking-406`). `pnpm smoke:api` and `pnpm e2e:ui` cover the full submit → reject → retry → confirm → paid flow and ledger amounts.

## Demo accounts

All accounts are created by the seed. Only `suspended_user` cannot sign in by design. `unverified_user` signs in normally because email verification is off by default.

| Role | Username | Password | Notes |
| --- | --- | --- | --- |
| Super admin | `admin` | `admin123` | Admin console, moderation, settings, finance views |
| Tutor | `tutor_math` | `tutor123` | Owns the seeded ads |
| Learner | `learner_physics` | `learner123` | Can request and pay for classes |
| Moderator | `moderator` | `moderator123` | Moderation and report queues |
| Support | `support_agent` | `support123` | User search, profiles, internal notes |
| Finance admin | `finance_admin` | `finance123` | Payouts and reconciliation |
| Unverified (demo) | `unverified_user` | `unverified123` | Normal active account while verification flag is off |
| Suspended | `suspended_user` | `suspended123` | Login is rejected by design |

Support is intentionally least-privilege: it can search users, read profiles, and add internal notes, but cannot suspend users, moderate content, view finance, or change settings. Finance settings require a second finance-admin or super-admin approval.

## Project structure

```text
.
├─ api/                  NestJS REST API
│  ├─ prisma/            schema.prisma, migrations, seed.ts
│  └─ src/               auth, ads, bookings, payments, admin, ...
├─ web/                  Next.js App Router frontend
│  └─ src/app/           search, ads, booking, dashboard, admin pages
├─ packages/shared/      shared TypeScript contracts and utilities
├─ scripts/              db.mjs, check-db.mjs, smoke-api.mjs, e2e-create-ad.mjs, e2e-ui-flows.mjs
├─ docker/db-init/       PostgreSQL extension bootstrap SQL
├─ documentation/        PRD, tech stack, delivery checklist
├─ docs/                 API notes, deployment notes, runbooks
├─ docker-compose.yml    PostgreSQL (plus the optional Mailpit profile)
├─ DEMO.md               guided demo walkthrough
└─ README.md
```

## Scope

The PRD splits requirements into Must, Should, and Won't priorities. This prototype covers the Must set and much of the Should set.

### Must

- Authentication and accounts: email/password login, unique email and username, email verification, password reset, and guest browsing that returns you to the requested action after login.
- Profiles: biography, university, major, avatar, and a public profile with ads and reviews.
- Tutoring ads: approved university, course title, hourly price, and delivery mode; draft/publish/pause lifecycle; owner editing; admin moderation.
- Browsing and search: typo-tolerant course search, university/mode/price/rating filters, and sorting.
- Class requests and booking: proposed time, hours, message, tutor accept/decline/alternative, status workflow, and notifications.
- Payments: manual card-to-card submission with finance confirmation, 12% commission, escrow-style ledger, refunds, payouts, and transaction history.
- Reviews: only after a paid or completed class; 1–5 stars plus an optional comment; reporting and moderation.
- Resource marketplace: digital listings, search, purchase, and post-payment download access.
- Admin consoles: user suspension, ad/resource/review moderation, reports, university catalogue, versioned settings, finance views, and payout handling.

### Should

- Optional ad fields: description, syllabus topics, city, availability, and level.
- Configurable currency and price bounds through admin settings.
- Online session link shown to the learner after payment.
- Rating editable for 7 days after posting.
- Separate resource commission and digital download after purchase.

### Won't

- Real online payment gateway integration or custody of funds; the demo uses manual card-to-card transfer with finance-admin review and no real gateway is called.
- Real transactional email or SMS delivery; local console/outbox only.
- Built-in video calls, real-time chat, and native mobile apps.
- Automated student-ID or university identity verification, KYC, or legal/tax review.
- Coupons, referrals, multi-person group classes, and physical-resource shipping.
- MFA for administrators; sensitive actions require recent password confirmation instead.
- Production deployment, CI/CD, backups, monitoring, or a production-readiness claim.

## Known limitations

- **Payments are manual demo flows.** The default demo path is `manual_card`: the learner transfers money outside the app to the configured card number, submits the booking payment, and a finance admin manually confirms or rejects it in `/admin/finance`. The seeded card number and holder name are placeholders, no real gateway is called, no card data is collected or stored, and no provider webhook exists. `PAYMENT_PROVIDER=fake` and its mock scenarios remain for seeded fixtures and automated tests.
- **No production deployment.** This is a local university course project. The separate staging Compose file is another local PostgreSQL instance for rehearsals, not a hosted staging or production environment. There is no domain, TLS, backup schedule, monitoring, or legal/compliance sign-off.
- **Email is local-only.** The default transport writes messages to the API console and `api/.dev-outbox.log`. Mailpit is optional and does not receive application mail unless SMTP is configured.
- **Optional infrastructure is off.** Redis and S3/MinIO are disabled by default; the outbox worker and analytics run in-process, and resource files use local disk storage.
- **Single API instance.** Background email processing assumes one API instance; there is no external queue or horizontal-scaling design.
- **Demo security only.** Seeded passwords and `.env.example` secrets are development-only. `suspended_user` is intentionally rejected, email verification is off by default for the demo, and administrator MFA is not implemented. The repository includes a tracked-file secret scan and `docs/SECURITY.md`, but secret-manager isolation, log-store ACLs, and image scanning are deployment responsibilities.
- **Security review scope.** A manual Phase 15 review covered auth/session, IDOR, uploads, callbacks, refunds, payouts, and admin routes. Critical/high findings were fixed (buyer confirmation is demo-provider-only and bound to the issued reference; payout verification is finance-only; booking expiration is admin-only; buyer class refunds follow the 24-hour/50% policy; ad edits are allow-listed; reset/verification logs no longer contain email). It is not a third-party penetration test; notification/resource edit DTO hardening, MFA, and shared rate limiting remain future work. See `docs/SECURITY.md` for the findings and accepted low risks.
- **Privacy baseline only.** `docs/PRIVACY.md` and `/policies#privacy` are course-project documentation, not legal advice or an approved privacy program. Payout account references are encrypted at rest with AES-256-GCM (`FIELD_ENCRYPTION_KEY`), but no scheduled retention purge, data-subject request queue, or processor agreement is implemented; an operator must add those before using real personal or financial data.
- **Reliability targets are not monitored.** `docs/RELIABILITY.md` defines course-project SLOs, readiness/liveness endpoints, outbox dead-letter handling, and RPO/RTO targets. A local staging restore drill passed 33/33 checks and a local load test passed 368/368 checks with every PRD/SLO latency target at pilot margin on 2026-12-05 (`docs/runbooks/restore-drill.md`, `docs/runbooks/load-test.md`); an 8-way same-tutor stress scenario stayed functional but exceeded some write and download SLOs. Both drills are short local runs, the backup dump is plaintext and restored in place, and there is still no APM/pager, encrypted off-host backup schedule, soak test, or production-scale recovery/capacity proof.
- **Browser E2E scope.** `pnpm e2e:create-ad` checks create-ad validation/creation with a direct PostgreSQL assertion (10/10). `pnpm e2e:ui` logs in as guest/tutor/learner/finance-admin/admin and sweeps public pages, all seeded ad details, dashboard pages (including ad publish/pause/resume/delete and accepting a fresh booking), reports, the full manual card-to-card flow in the browser (card details, learner submission, finance reject, retry, confirm, ledger split, paid page, and seeded pending booking 310), admin pages/finance tabs/queues/user search, logout, and console/page/CSP cleanliness (33/33). Some deeper mutations (counter-proposals, mock payment/refund/release, review editing, resource purchase/download, and admin moderation/settings actions) are still exercised against the real API and PostgreSQL by `pnpm smoke:api` rather than every browser form. Remaining web scope limits: `/dashboard/settings` only manages email preferences, there is no account-export UI, and `/dashboard/my-resources`/`/dashboard/purchases` cover resource listing and buyer download/refund entry points but not every admin edge case.
- **Some error states remain intentionally generic or minimal.** Wrong-password/login failures stay generic to avoid account enumeration; forgot-password returns a generic confirmation by design; the ad detail page (`/ad/[id]`) returns its not-found/empty state instead of an inline API error; the header logout action does not surface a logout API failure message. Known API errors are mapped to Persian via `web/src/lib/api-error.ts`; unknown server messages fall back to a generic Persian message.
- **Benign missing favicon.** The web app has no favicon, so Chromium logs a 404 for `/favicon.ico` on page load. Browser scripts log it explicitly and ignore only that resource 404; any other console error fails the check.
- **Login rate limits during repeated tests.** The login limiter is in-memory (5 attempts/15 min per identity, 20/15 min per IP) and resets when the API restarts. Repeated smoke/e2e runs in quick succession can receive `429 Too many login attempts`; restart `pnpm dev:api` or wait for the window.

## Assumptions

- **Course-project demo scope.** No production, legal, or privacy decisions are made here. The app assumes manual card-to-card payments (with placeholder card defaults and finance-admin confirmation), console/outbox email, local disk storage, a single API process with in-memory rate limits, and seeded demo accounts, as listed under Known limitations.
- **Manual card defaults and review.** `CARD_NUMBER` and `CARD_HOLDER_NAME` default to the placeholder values `6037 0000 0000 0000` and `[نام صاحب کارت]`; set real values in `api/.env` for a demo. A finance admin (`finance_admin` or a super-admin with `payouts:manage`) must confirm each submitted payment (with recent password verification) before it becomes held and the booking paid. The seeded pending sample `booking 310 / payment 406` is intentionally awaiting review and becomes paid if confirmed (`pnpm db:reset` restores it).
- **Demo defaults.** `REQUIRE_EMAIL_VERIFICATION=false` is intentional for the demo (accounts are treated as verified while the verification API remains for flag-on mode).
- **Browser availability.** Browser e2e assumes Playwright Chromium is installed; if not, it uses a locally installed Edge/Chrome (auto-detected or `BROWSER_EXECUTABLE`). The 2026-12-18 verification used installed Microsoft Edge because Playwright's Chromium download returned HTTP 403.
- **Test environment.** Smoke and e2e assume the API is on `http://127.0.0.1:3001`, the web app is on `http://localhost:3000`, PostgreSQL is migrated/seeded with the demo accounts and approved University of Tehran, and test data is disposable (`pnpm db:reset` restores pristine seed data). `e2e:ui` temporarily clears `tutor_math`'s optional major and restores it only if it was originally set; the seeded state has `Mathematics`. E2E mutations create fresh ads, a booking, and reports per run, so repeated runs accumulate test records in the demo database.
- **Error contract.** API error messages remain English for API clients and tests; the web app translates known messages and per-field validation errors to Persian with `parseApiError`, falling back to generic Persian text rather than showing raw English. Authentication responses reveal `EMAIL_NOT_VERIFIED` (with the account email for the resend action) or `ACCOUNT_SUSPENDED` only after the password is verified, keeping unknown-user and wrong-password responses generic.
- **Runtime artifacts.** Uploaded avatars (`api/avatars/`) and test logs/screenshots (`e2e-artifacts/`) are local runtime output and are ignored by Git.

## Stopping and resetting

Stop the database but keep its data:

```powershell
pnpm db:down
```

Destroy the volume, recreate the database, apply all migrations, and re-seed:

```powershell
pnpm db:reset
```

`pnpm db:reset` deletes all local data.

## Troubleshooting

| Problem | Fix |
| --- | --- |
| `Cannot connect to the Docker daemon` | Start Docker Desktop and wait until `docker info` succeeds |
| Port 5434 is already in use | Stop the other process or change the Compose port mapping **and** `DATABASE_URL` |
| Migrations connect to 5433 or the wrong database | A stale `DATABASE_URL` is winning over `api/.env`. Run `Remove-Item Env:DATABASE_URL -ErrorAction SilentlyContinue`, restart the terminal, and run `pnpm demo:setup` again |
| `password authentication failed` or missing database | The volume was created with different credentials. Run `pnpm db:reset` |
| `pnpm smoke:api` cannot connect | Start the API with `pnpm dev:api` and make sure the seed has run (`pnpm demo:setup`) |
| Mailpit image pull fails | Retry once or skip it; Mailpit is optional and the demo does not need it |
| Swagger at `/docs` returns a redirect | Expected: `/docs` redirects to `/api/v1/docs` |
| `pnpm e2e` reports no browser binary | Run `pnpm exec playwright install chromium`, or set `BROWSER_EXECUTABLE` to an installed Edge/Chrome path |
| Playwright Chromium download is blocked (e.g. HTTP 403) | Use an installed browser: the scripts auto-detect common Windows Edge/Chrome paths, or set `BROWSER_EXECUTABLE` |
| Smoke/e2e returns `429 Too many login attempts` | Wait 15 minutes or restart `pnpm dev:api`; the limiter is in-memory and fixed-window (5/15 min per identity, 20/15 min per IP) |
| Browser console reports `/favicon.ico` 404 | Expected pre-existing missing favicon; e2e ignores only this benign 404, all other console errors fail |

For a guided product walkthrough, see [DEMO.md](DEMO.md). For API, deployment, and operational notes, see [docs/](docs/).
