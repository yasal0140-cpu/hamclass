# Local Demo Guide

This guide walks through the Hamclass course project on Windows + PowerShell.
PostgreSQL runs in Docker; the API and web app run on the host. No real
payments, email providers, or secrets are used.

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
| Unverified | `unverified_user` | `unverified123` | Login rejected by design |
| Suspended | `suspended_user` | `suspended123` | Login rejected by design |

The last two accounts are intentionally blocked so the verification and
suspension rules can be demonstrated. The six active accounts can sign in.

Support is deliberately least-privilege: it can search users, read profiles and
add internal notes, but cannot suspend, moderate content, view finance or change
settings. Finance settings require a second finance-admin/super-admin approval.
MFA is out of scope for this project; sensitive actions require recent password
confirmation instead.

## 3. Suggested walkthrough (~5-7 minutes)

### Guest browse

Open http://localhost:3000 and go to `/search`. The 8 published ads appear; the
paused and hidden ads do not. Open an ad to see its detail page, tutor summary,
and review data. Clicking "Request Class" while signed out sends you to login and
returns you to the ad afterwards.

### Register, verify, log in

Register a new account (18+ confirmation, Terms, Privacy). The verification link
is written to the API console and to `api/.dev-outbox.log`; there is no external
mail provider. Open the link, then log in.

### Tutor flow

Log in as `tutor_math` / `tutor123`.

1. Open `/ad/create` and create a draft ad with an active university.
2. Publish it from the ad management page; it appears publicly.
3. Pause and resume it to show the state machine.
4. Review `/dashboard/my-ads` for status and moderation reasons.

### Learner flow

Log in as `learner_physics` / `learner123`.

1. Open a published ad and request a class.
2. Return as the tutor and accept the request.
3. Return as the learner and complete the mock payment.
4. After the scheduled end time, confirm completion and leave a review.

Payments are simulated (`provider: fake`); no money moves.

### Admin console, moderator, support, finance

- `admin` / `admin123`: `/admin` console — user search/profile/notes/suspend,
  queues, versioned settings, finance views, immutable audit, university
  suggestions/merge/aliases.
- `moderator` / `moderator123`: moderation queue, reports, ad/resource/review
  queues, suspend/reactivate with a reason.
- `support_agent` / `support123`: user search, profile and internal notes only.
- `finance_admin` / `finance123`: finance views, capped exports, refunds,
  releases, payouts and the second approval for finance settings.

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

The smoke test verifies `/docs`, the public university list (including
`/api/universities?search=`), registration, email verification, login, every
seeded demo account (including the expected rejections), and a broad GET sweep
for 500 errors. It prints a PASS/FAIL table.

## 6. Optional Mailpit

Mailpit is behind the `extras` Compose profile and is off by default:

```powershell
docker compose --profile extras up -d mailpit
```

UI: http://localhost:8025, SMTP: `localhost:1025`.

The current application does **not** send SMTP; verification and reset links are
logged by the API. Mailpit is therefore optional and was not verified here. Its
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
