# Local Demo Guide

This guide walks through the Hamclass course project on Windows + PowerShell.
PostgreSQL runs in Docker; the API and web app run on the host. No real
payment gateway, email provider, or secrets are used; card-to-card payments
are manual transfers that a finance admin confirms in the app.

## 1. Start from scratch

Make sure Docker Desktop is running, then from the repository root:

```powershell
pnpm install --frozen-lockfile
Copy-Item api\.env.example api\.env
Copy-Item web\.env.example web\.env.local
pnpm db:up
pnpm demo:setup
```

`pnpm db:up` starts only the `db` service and waits for it to become healthy.
`pnpm demo:setup` applies the Prisma migrations and seeds the demo data. Both
commands are safe to run again.

Start the two apps in separate terminals:

```powershell
# Terminal 1
pnpm dev:api
```

```powershell
# Terminal 2
pnpm dev:web
```

| What | URL |
| --- | --- |
| Web | http://localhost:3000 |
| API health | http://localhost:3001/health |
| Swagger UI | http://localhost:3001/docs (redirects to `/api/v1/docs`) |
| Universities | http://localhost:3001/api/universities?search= |
| PostgreSQL | `127.0.0.1:5434` / `tutoring` / `postgres` / `tutoring123` |

If migration connects to the wrong database, a stale Windows environment
variable is winning over `api/.env`:

```powershell
Remove-Item Env:DATABASE_URL -ErrorAction SilentlyContinue
```

Then restart the terminal and run `pnpm demo:setup` again.

## 2. Demo accounts

| Role | Username | Password | Notes |
| --- | --- | --- | --- |
| Super admin | `admin` | `admin123` | Admin actions and settings |
| Tutor | `tutor_math` | `tutor123` | Owns the seeded ads |
| Learner | `learner_physics` | `learner123` | Can book classes |
| Moderator | `moderator` | `moderator123` | Moderation/report queues |
| Support | `support_agent` | `support123` | User search, profiles and notes |
| Finance admin | `finance_admin` | `finance123` | Payouts and reconciliation |
| Unverified (demo) | `unverified_user` | `unverified123` | Normal account while email verification is off |
| Suspended | `suspended_user` | `suspended123` | Login rejected with `ACCOUNT_SUSPENDED` |

Only `suspended_user` is intentionally blocked. Email verification is off by
default (`REQUIRE_EMAIL_VERIFICATION=false`), so `unverified_user` signs in
like any other active account.

Support is deliberately least-privilege: it can search users, read profiles and
add internal notes, but cannot suspend, moderate content, view finance or change
settings. Finance settings require a second finance-admin/super-admin approval.
MFA is out of scope for this project; sensitive actions require recent password
confirmation instead.

## 3. Suggested walkthrough (~5-7 minutes)

### Guest browse

Open http://localhost:3000 and go to `/search`. The 8 published ads appear; the
paused and hidden ads do not. The home page featured cards are loaded from the
same live API as search, so every card opens a real seeded ad. Open an ad to see
its detail page, tutor summary, price, review section, and review data (paused
and hidden ads also open with a status notice instead of a not-found page).
Clicking "Request Class" while signed out sends you to login and returns you to
the ad afterwards. The footer "Policies" link opens `/policies`, which contains
the neutral usage, privacy, content, payment, resource, and reporting rules
without legal/coursework disclaimers. The footer support link opens a `mailto:` to
the configured `SUPPORT_EMAIL` (`yasal0140@gmail.com` by default) and displays
the address next to the support label.

### Register and log in

Register a new account (18+ confirmation, Terms, Privacy). With the default
`REQUIRE_EMAIL_VERIFICATION=false`, no verification link is needed: the app
redirects to login with a success message and the new account can sign in
immediately. Validation and API errors are shown in Persian, including
per-field errors. The `/verify-email` page no longer exists in demo mode; setting
`REQUIRE_EMAIL_VERIFICATION=true` restores the console/outbox verification-link
flow and the existing verification API endpoints.

The forgot-password-by-email link is hidden while `MAIL_TRANSPORT=console`,
because mail cannot actually be delivered. Opening `/forgot-password` directly
shows an unavailable notice with the support email (`SUPPORT_EMAIL`, default
`yasal0140@gmail.com`) and a mailto contact button. Try `suspended_user` to see
the suspended message without a resend action. A wrong password keeps the
generic invalid-credentials message.

### Tutor flow

Log in as `tutor_math` / `tutor123`.

1. Open `/ad/create`; submitting the empty form shows per-field Persian
   validation errors.
2. Choose an approved university (for example University of Tehran), enter a
   course title and a normal integer toman price (for example `50000`), then
   create the draft ad.
3. `/dashboard/my-ads` lists the new draft with its status and provides
   publish, pause, resume, and delete buttons; `/dashboard/requests-received`
   lists incoming requests and lets the tutor accept or decline pending ones;
   `/dashboard/my-classes`, `/dashboard/requests-sent`, and
   `/dashboard/transactions` are real API-backed pages instead of placeholders.
4. `/ad/create` success message and My Ads listing can also be verified in a
   real browser with `pnpm e2e:create-ad`; the ad lifecycle buttons and tutor
   inbox accept flow are verified by `pnpm e2e:ui`.

### Learner flow

Log in as `learner_physics` / `learner123`.

1. Open a published ad and request a class. The request starts as `pending` and
   redirects to `/booking/<id>?requested=true`. `/dashboard/requests-sent` lists
   your sent requests, and `/dashboard/my-classes` shows your active and past
   classes.
2. The tutor opens `/dashboard/requests-received` to accept or decline the
   request (or opens `/booking/<id>` directly) and can also respond with a
   counter-proposal, which the learner accepts or declines on the booking page.
   Only the tutor can accept/decline.
3. After acceptance, the learner opens the same booking page to see the
   card-to-card transfer details (`CARD_NUMBER` default
   `6037 0000 0000 0000`, `CARD_HOLDER_NAME` default `[نام صاحب کارت]`),
   optionally enters a tracking code, clicks «پرداخت کردم», and the booking
   moves to «در انتظار تأیید پرداخت» (`payment_submitted`). The transfer is
   outside the app; no card data is collected. A finance admin then reviews
   and confirms it (or rejects it so the learner can retry) under
   `/admin/finance` → `کارت به کارت`, requiring recent password confirmation.
   Confirmation marks the payment held, the booking paid, and posts the ledger
   split (12% platform commission, 88% tutor share).
   The seed includes booking 310 / payment 406 as a pending manual-card
   submission (tracking code `seed-tracking-406`) ready for finance review.
4. After the scheduled end time, confirm completion and leave a review. The
   review edit action sends only `rating` and `comment`.
5. `/dashboard/transactions` shows your payments and ledger lines, and
   `/dashboard/purchases` lists the seeded resource purchase with a download
   action.

Card-to-card settings live in `api/.env` (`CARD_NUMBER`, `CARD_HOLDER_NAME`,
`SUPPORT_EMAIL`) and are exposed through `GET /api/v1/config/public`. There
is no account-export web screen; `pnpm smoke:api` covers that and deeper
API-only edge cases against the real API and PostgreSQL. The `fake` payment
provider and its mock scenarios remain for seeded fixtures and tests.

### Admin console, moderator, support, finance

- `admin` / `admin123`: `/admin` console — user search/profile/notes/suspend,
  queues, versioned settings, finance views, immutable audit, university
  suggestions/merge/aliases.
- `moderator` / `moderator123`: moderation queue, reports, ad/resource/review
  queues (ad rows support hide and restore), suspend/reactivate with a reason.
- `support_agent` / `support123`: user search, profile and internal notes only.
- `finance_admin` / `finance123`: finance views, capped exports, refunds,
  releases, payouts, manual card-to-card review under `/admin/finance` →
  `کارت به کارت` (confirm/reject submitted payments, with recent password
  confirmation), and the second approval for finance settings.
- `/admin/universities` lists pending university suggestions and supports
  approve/reject (reject requires a reason and keeps the catalogue intact).
- `/admin` other screens (finance, queues, outbox, ops, analytics, settings,
  users) are backed by real APIs; `pnpm e2e:ui` renders every admin page and
  clicks through the finance tabs and moderation queues. The seeded data
  includes a hidden ad, a draft resource, a hidden review, and an open report so
  those queues are not empty on a fresh database.

## 4. Database reset and inspection

Stop the database but keep data:

```powershell
pnpm db:down
```

Destroy the volume and rebuild everything:

```powershell
pnpm db:reset
```

This runs `docker compose down -v`, starts a fresh database, applies migrations,
and reseeds.

Open `psql`:

```powershell
pnpm db:psql
```

Useful queries (inside `psql`):

```sql
\dt
SELECT count(*) FROM "University";
SELECT status, count(*) FROM "Ad" GROUP BY status;
\q
```

Database-level checks:

```powershell
pnpm db:check
```

## 5. HTTP smoke test

With `pnpm dev:api` running in another terminal:

```powershell
pnpm smoke:api
```

The smoke test verifies `/docs`, the public demo config (email-verification
flag, support email, card number and card holder), the public university
list (including `/api/universities?search=`), registration, login states
(including `ACCOUNT_SUSPENDED`), profile and avatar validation, ad
create/edit/lifecycle/delete and guest search filters, booking
accept/decline authorization, manual card-to-card submission and finance
confirm/reject with the 12% commission and tutor share ledger split, review
editing, reports, moderator hide/restore, university suggestions, account
export, malformed-UUID 400 handling, wrong-role 401/403 checks, every seeded
demo account, and a broad GET sweep for 500 errors. It prints a PASS/FAIL
table; on 2026-12-19 it passed **749/749** checks.

### Browser end-to-end checks

With both apps running and the demo data seeded, in another terminal:

```powershell
pnpm e2e
```

This runs `pnpm e2e:create-ad` (real browser create-ad with Persian per-field
errors, HTTP 201 assertion, My Ads listing, and a direct PostgreSQL row check;
10/10 checks) and `pnpm e2e:ui` (33 checks: guest, learner, tutor,
finance-admin, and admin flows — login states, hidden forgot-password link,
profile/avatar validation, dashboard pages with seeded data, ad lifecycle
buttons, tutor inbox accept, report submission, the full manual card-to-card
flow including seeded booking 310 and a fresh booking submitted → rejected →
retried → confirmed with ledger and paid booking page, admin
pages/finance tabs including `کارت به کارت`/moderation queues/user search, all
seeded ad details, home/search/footer navigation, and console/page/CSP
cleanliness). Both print PASS/FAIL tables. Playwright is installed by
`pnpm install`; if Chromium is not downloaded, the scripts use an installed
Edge/Chrome (set `BROWSER_EXECUTABLE` to override). In the 2026-12-19 local
runs, Playwright's Chromium download was blocked with HTTP 403, so the
scripts used installed Microsoft Edge. The suites mutate demo data (fresh ads,
bookings, manual-card payments, reports, and a temporary blank-major check);
run `pnpm db:reset` for a clean seed. Logs/screenshots are written to the
ignored `e2e-artifacts/` folder.

Because the login limiter is in-memory and fixed-window (5 attempts/15 min per
identity, 20/15 min per IP), running smoke and e2e repeatedly within 15 minutes
can return `429 Too many login attempts`; restart `pnpm dev:api` or wait for
the window.

## 6. Optional Mailpit

Mailpit is behind the `extras` Compose profile and is off by default:

```powershell
docker compose --profile extras up -d mailpit
```

UI: http://localhost:8025, SMTP: `localhost:1025`.

The current application does **not** send SMTP; verification (only when
`REQUIRE_EMAIL_VERIFICATION=true`) and reset links are logged by the API, and the
forgot-password link is hidden while mail delivery is unconfigured. Mailpit is
therefore optional and was not verified here. Its
image may also need a mirror if Docker Hub is unavailable.

## 7. Troubleshooting

| Problem | Fix |
| --- | --- |
| Docker daemon not running | Start Docker Desktop and wait until `docker info` succeeds |
| Port 5434 in use | Stop the other process or change the mapping and `DATABASE_URL` |
| Wrong database / 5433 | Clear `DATABASE_URL` from the shell, restart the terminal |
| Image pull fails | Set `POSTGRES_IMAGE` to a reachable mirror and run `pnpm db:up` once |
| Password failure | The old volume has another password: `pnpm db:reset` |
| Data should persist | `pnpm db:down`, then `pnpm db:up` (do not use `-v`) |
| Full reset | `pnpm db:reset` |
| API has no database | Check `api/.env`, then run `pnpm db:check` |
| Migration checksum error | `pnpm db:reset` (the database is disposable) |
| `pnpm e2e` reports no browser binary | Run `pnpm exec playwright install chromium`, or set `BROWSER_EXECUTABLE` to an installed Edge/Chrome path |
| Playwright Chromium download fails (e.g. HTTP 403) | Use installed Edge/Chrome (auto-detected on Windows or via `BROWSER_EXECUTABLE`) |
| Smoke/e2e returns `429 Too many login attempts` | Wait 15 minutes or restart `pnpm dev:api` |
| Browser console shows `/favicon.ico` 404 | Expected pre-existing missing favicon; browser e2e ignores only that benign 404 |
