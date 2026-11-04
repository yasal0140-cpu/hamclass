# Local Demo Guide

This guide walks through a local demo of the tutoring platform (Sections 0-7).
No real payments, no external providers, no secrets in git.

## Prerequisites

- Node.js 18+
- pnpm (included with Node.js corepack)
- Docker Compose (optional — for PostgreSQL, mail catcher, Redis, MinIO)

PostgreSQL is required for the full demo. If Docker is not available, the app
still builds and typechecks, but the database cannot run locally.

## One-Command Setup

From the repository root, run:

```powershell
# 1. Install dependencies (already done if lockfile is current)
pnpm install --frozen-lockfile

# 2. Copy environment files
Copy-Item api\.env.example api\.env
Copy-Item web\.env.example web\.env.local

# 3. Start local services (Docker Compose required)
pnpm db:up

# 4. Run migrations + seed (demo:setup runs both)
pnpm demo:setup
```

`demo:setup` runs `pnpm db:migrate` (applies all Prisma migrations) then
`pnpm db:seed` (seeds universities, courses, demo accounts, and tutoring ads).

## Start the Apps

In two separate terminals:

```powershell
# Terminal 1 — API
pnpm dev:api
```

```powershell
# Terminal 2 — Web
pnpm dev:web
```

- API: `http://localhost:3001` (health at `/health`)
- Web: `http://localhost:3000`
- Mail catcher (Mailpit): `http://localhost:8025`

## Demo Accounts

All accounts have verified email unless noted, are age-confirmed, and use the
passwords below. Passwords are demo-only and are seeded into the local database.

| Role | Username | Email | Password | Notes |
|------|----------|-------|----------|-------|
| Admin (super-admin) | `admin` | admin@ut.ac.ir | admin123 | Can manage universities, hide/restore ads |
| Tutor | `tutor_math` | ali@ut.ac.ir | tutor123 | Owns all seeded ads |
| Learner | `learner_physics` | sara@ut.ac.ir | learner123 | Can request classes |
| Unverified | `unverified_user` | unverified@ut.ac.ir | unverified123 | Email not verified; cannot create ads |
| Suspended | `suspended_user` | suspended@ut.ac.ir | suspended123 | Account suspended; blocked from actions |

## Step-by-Step Demo Script (~5–7 minutes)

### 1. Guest browse (no login)

Open `http://localhost:3000`. Browse the public ad list at `/search`.
Published ads appear; paused and hidden ads do not. Click an ad to view its
detail page at `/ad/:id`. You'll see course title, price per hour (in toman),
university, delivery mode, city, tutor summary (name, bio, rating, review
count), and related ads.

**Try as guest:** Click "Request Class" on an ad detail page. You're redirected
to `/login` with a `returnTo` parameter pointing back to the ad. After logging
in, you'd return to the ad.

### 2. Register and verify email

Click "Register" and create a new account with name, email, username, password,
18+ confirmation, and Terms/Privacy acceptance. After registration, check the
mail catcher at `http://localhost:8025` for the verification link. Click it (or
copy the token) to verify your email. You're then redirected to log in.

**Note:** Email verification links are logged to the API console in
development; no external mail provider is configured.

### 3. Log in as tutor

Log in with `tutor_math` / `tutor123`. Your session cookie is HttpOnly /
SameSite; no token is stored in localStorage.

### 4. Create an ad

Go to `/ad/create`. Select University of Tehran, enter a course title, hourly
price (in toman), delivery mode (online / in-person / both), and optional
description, topics, city, availability, and level. For in-person or both,
city is required. Submit — the ad is created as a `draft`.

Publish it: `POST /api/v1/ads/:id/publish` (via the ad detail or manage page).
It now appears in public listings.

### 5. Manage your ads

Go to `/dashboard/my-ads`. You see all your ads with status, view count,
moderation reason, and a next-action hint. As the tutor owner:

- **Publish** a draft → `published`
- **Pause** a published ad → `paused` (removed from public listings)
- **Resume** a paused ad → `published`
- **Soft-delete** an ad → `deleted` (kept for history; bookings/reviews preserved)

Try pausing one of your seeded ads, then resuming it.

### 6. View ad detail as guest

Open an ad's detail page in an incognito window (or log out). Published ads
show tutor summary, ratings, reviews, related ads, metadata, and a Report link.
Paused/hidden ads return "not found" to guests.

### 7. Profile and avatar

Go to `/profile/settings`. Edit name, username, university, major, and biography
(500-char max). Upload an avatar (JPEG/PNG/WebP, max 2 MB, dimensions validated,
EXIF stripped, served with safe headers). View your public profile at
`/profile/:id`.

### 8. Admin actions (university queue)

Log in as `admin` / `admin123`. Go to `/admin/universities`. You can:
- Approve or reject university suggestions with a reason
- Merge one university into another (requires a reason; cannot merge into itself
  or an inactive target)

## What Works vs. Coming Soon

### Working (Sections 0-7)

- User registration, email verification, login with cookie sessions
- Password reset (console/mail-catcher only)
- Profile editing with avatar upload
- Ad create, publish, pause, resume, soft-delete (state machine)
- Public ad search and detail pages
- My Ads dashboard with status and next-action hints
- Admin university suggest/approve/reject/merge queue
- Role-based authorization (guest/user/moderator/finance-admin/super-admin)
- Account export/deletion requests

### Coming Soon / Placeholder (Sections 8-11)

These sections show a shared "بیشتر زوداً" (Coming Soon) empty state:
- **Search/filters/SEO** (Section 8): public paginated list exists, but advanced
  filters and SEO metadata are placeholders
- **Requests/Bookings** (Section 9): `/booking?id=:adId` shows a form, but the
  full request/accept/counter-propose flow is not implemented
- **Classes/scheduling** (Section 10): not implemented
- **Payments** (Section 11): mock-only; no real payment provider
- **Resources** (Section 12): not implemented

## Troubleshooting

| Problem | Fix |
|---------|-----|
| `DATABASE_URL` connection refused | Make sure PostgreSQL is running: `pnpm db:up` |
| Migration already applied | `prisma migrate deploy` is idempotent; re-running is safe |
| Seed fails on duplicate key | Seed uses `upsert`; re-running is safe and idempotent |
| Port 3000/3001 already in use | Stop other dev servers, or change ports in env files |
| Mail catcher not showing email | Open `http://localhost:8025`; check API console for logged links |
| Can't create ad as unverified user | Verify email first, or log in as `tutor_math` |
| Can't log in as suspended user | Suspended accounts are blocked; use a different account |

## Database Reset

To start fresh:

```powershell
pnpm db:down   # stops and removes Docker volumes (destroys data)
pnpm db:up     # restarts services
pnpm demo:setup  # migrate + seed again
```

Or just re-seed without destroying the database:

```powershell
pnpm seed
```

## Assumptions

- PostgreSQL, Redis, MinIO, and Mailpit run via Docker Compose; the app works
  without Redis and MinIO (both disabled by default).
- All seeded passwords are demo-only: `admin123`, `tutor123`, `learner123`,
  `unverified123`, `suspended123`.
- Payments are mock-only (`provider: 'fake'`); no real money is processed.
- Email verification and password-reset links are logged to the API console and
  shown in Mailpit; no external mail provider is configured.
- Live Docker services and database migrations have not been run or verified in
  the current environment (Docker is unavailable here).

## Screenshot Checklist

When running the live demo, capture these screenshots:

- [ ] Home page at `http://localhost:3000` — hero, how-it-works, featured ads
- [ ] Ad search at `http://localhost:3000/search` — card grid with results
- [ ] Ad detail at `http://localhost:3000/ad/<id>` — tutor summary, Request Class card
- [ ] Register at `http://localhost:3000/register` — form with validation
- [ ] Login at `http://localhost:3000/login` — form with email/username
- [ ] Verify email at `http://localhost:3000/verify-email?token=...` — success state
- [ ] Create ad at `http://localhost:3000/ad/create` — sectioned form with picker
- [ ] My Ads at `http://localhost:3000/dashboard/my-ads` — status badges, actions
- [ ] Profile settings at `http://localhost:3000/profile/settings` — avatar upload
- [ ] Admin queue at `http://localhost:3000/admin/universities` — merge modal
- [ ] Mail catcher at `http://localhost:8025` — verification email captured
