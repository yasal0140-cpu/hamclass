# Staging incident rehearsal

## Status

**Completed 2026-11-23.** 131/131 checks passed against an isolated local
staging stack using the mock payment provider.

- Run id: `2026-11-23T18-29-23-313Z`
- Evidence: [staging-rehearsal-evidence.json](staging-rehearsal-evidence.json)
- Script: `scripts/staging-rehearsal.mjs`
- Stack: `docker-compose.staging.yml` + `scripts/staging.mjs`
- Result: `completed`, 0 failures

This is **local staging**, not hosted staging and not production-equivalent.
The drills exercise the real API, guards, database transactions, audit trail,
signed download links, and seeded fixtures. Payments and settlement are mocked.
The limitations at the end of this report are part of the result, not a
footnote.

## Environment

| Item | Value |
|---|---|
| Database | PostgreSQL container `hamclass-db-staging`, `127.0.0.1:5435`, database `tutoring_staging` |
| API | Host process on `http://127.0.0.1:3101` |
| Payment provider | `fake` (mock only) |
| Resource storage | `api/private-storage/staging/resources` (isolated from dev) |
| Fixtures | Seed data: demo accounts and resources `...201` (unlimited notes) and `...202` (stock 3 slides) |
| Reset | Fresh Docker volume, all migrations, full seed before the run |
| Node / platform | v24.21.0 / win32 |

Staging secrets are generated into `api/.env.staging.local`, which is
git-ignored. No provider keys or production credentials are used.

## Reproduce

```powershell
node scripts/staging.mjs reset     # fresh volume + migrations + seed
node scripts/staging.mjs api       # API on port 3101 (separate terminal)
node scripts/staging.mjs rehearsal # writes docs/runbooks/staging-rehearsal-evidence.json
```

The API must be started after `reset`; the rehearsal fails fast if the API is
not reachable. Stop the API before the next `reset` so it does not hold
database connections.

## Results by drill

### Setup, roles and baseline (22 checks)

All six demo roles logged in: `admin`, `finance_admin`, `moderator`,
`support_agent`, `tutor_math`, `learner_physics`. Effective settings, learner
report history, both seeded resources, public ads and public search were
readable. Resources `...201` (unlimited) and `...202` (stock 3) were published.

### Checkout pause and resume (10 checks)

- Super-admin created `checkout_paused=true` (setting version 2, approved,
  audited).
- Effective value read back as `true`; public ads, search and listing reads
  stayed 200 while paused.
- A buyer could still create a pending order, but starting the payment returned
  **503** before any provider call.
- Support could not change the setting (**403**).
- A second operator, finance-admin, set `checkout_paused=false` (version 3).
- A test checkout then reached the mock provider (**201**).
- Settings history records both operators; the audit view shows two distinct
  actors. This demonstrates two-person control without changing roles.

### Duplicate provider callback (11 checks)

- Payment `58170097-...` (order `e3a7d9cc-...`, 80,000 IRR) was confirmed once
  and became `held`.
- Replaying the same idempotency key and payload returned 201 without a second
  settlement or stock decrement.
- Reusing the key with a different payload returned **400**.
- Stock moved exactly once (3 -> 2), the order was paid once, and the buyer
  received a signed URL. The downloaded private file returned 200 with
  `Content-Disposition: attachment`, `X-Content-Type-Options: nosniff` and
  `Cache-Control: private, no-store`.

### Delayed provider callback (7 checks)

- The `delayed` mock scenario left payment `4aa67a58-...` pending.
- A late success callback settled it (201) to `held`; the order became `paid`
  with an active entitlement.
- The unlimited seeded listing (`...201`) has no stock counter to corrupt.
- The delayed buyer minted and used a signed download URL successfully (200,
  682 bytes).

### Reconciliation inspection (5 checks)

- Finance-admin read reconciliation for `2026-11-23`.
- Mock provider side: 0 records / 0 IRR; ledger `provider_clearing`: 2 records /
  230,000 IRR; variance **-230,000**, status `variance`.
- This confirms the view detects disagreement. It does **not** demonstrate a
  balanced reconciliation: no provider-settlement writer exists in this
  project, so the provider side stays empty by design.

### Refund and release failure (10 checks)

- Moderator refund attempt: **403**. Over-amount refund: **400**.
- Finance-admin refunded the held 80,000 IRR payment: payment `refunded`, order
  `cancelled`, entitlement `revoked`, old download link **403**.
- Releasing the refunded payment failed safely with **400**.
- The refund posted a balanced append-only reversal (80,000 debit / 80,000
  credit) and reconciliation moved to 150,000 IRR ledger total.
- No balancing entry was fabricated for the mock provider gap.

### Content-safety takedown and revocation (18 checks)

- Buyer purchased limited listing `...202` (stock 3 -> 2) and downloaded before
  takedown (200).
- Buyer filed a high-severity copyright report; the report appeared in the
  moderator queue.
- Moderator rejected the listing with a reason. The public listing returned
  **404**; the pre-takedown signed URL returned **403**; minting a new URL
  returned **403**; the seller still saw the rejected listing and moderation
  state.
- Moderator resolved the report with a takedown note (201).
- Finance-admin refunded the buyer: payment `refunded`, order `cancelled`,
  entitlement `revoked`.
- The refund did not silently republish the listing; it remained `rejected`.

### Account takeover, identity note and recovery (11 checks)

- Support searched for and read `learner_physics` (audited), recorded an
  identity-check note with no secrets, and could not suspend (**403**).
- Super-admin suspended the account with a reason (201).
- The pre-suspension session was revoked (**401**) and the suspended account
  could not log in (**401**).
- The identity note survived suspension and was visible to support.
- Super-admin reactivated the account (201); a fresh login succeeded (201) and
  the new session worked (200). Reactivation intentionally does not restore old
  sessions.

### Role denials, exports and audit (37 checks)

- Fifteen wrong-role calls returned **403** across support, moderator, finance
  and learner accounts (finance/settings/audit/exports/moderation/user
  administration).
- Finance-admin received a payments export capped at 1000 rows (3 rows, no
  emails). Super-admin received a users export capped at 1000 (8 rows, no
  emails).
- The audit view returned 38 events containing all 14 required action types:
  settings, user view/note/suspend/activate, listing moderation, entitlement
  revocation, download URL issue/revocation, report resolution, refund,
  reconciliation view, and both exports.
- No audit detail contained a password, session token or JWT.
- Both checkout-pause changes were attributed to different actors.

## What this proves

- The emergency checkout brake blocks new payments while keeping public
  browsing available, and two different operators can apply and remove it.
- Payment callbacks are idempotent, conflicting replays are rejected, and stock
  settles once.
- Delayed callbacks settle after the fact without corrupting stock.
- Refunds cancel orders, revoke entitlements, invalidate old signed URLs,
  post balanced reversals, and make release fail safely.
- Content takedown hides the listing, revokes entitlements, invalidates
  existing and future download links, preserves seller-visible moderation
  state, and permits a finance refund.
- Account suspension revokes sessions; recovery requires identity verification
  and a fresh login.
- Role boundaries, export caps, and the append-only audit trail hold under
  wrong-role attempts.
- The API and database enforce these paths; the rehearsal is API-level rather
  than a browser walkthrough.

## Known limitations and gaps

| Gap | Impact | Owner | Exit criterion |
|---|---|---|---|
| No hosted staging | No TLS, ingress, proxy, DNS, hosted secrets, or multi-instance behaviour was exercised | Platform owner | Repeat this script against a hosted staging deployment before launch |
| Mock provider only, no settlement feed | Reconciliation provider side is always 0; variance is detected but cannot be balanced | Finance owner | Import real provider settlement files and show a zero-variance day |
| No verified payout account | Payout-failure path could not be drilled | Finance owner | Add a verified payout account in a provider sandbox and drill a failed payout |
| Local rule-based scanner only | External antivirus quarantine path was not exercised | Security owner | Connect the external AV vendor and repeat the malware/quarantine checks |
| No separate on-call staff | Escalation matrix exists, but no one was actually paged | Operations owner | Staff a rota and run a paging test with the documented role targets |
| API-level rehearsal | Admin web screens were not manually browser-tested in this run | Frontend owner | Add browser E2E coverage for pause, takedown, suspension and exports |
| MFA out of scope | Production admin MFA is not implemented; recent password confirmation is the implemented control | Security owner | Put the admin console behind an MFA-enforcing identity provider |
| Scheduler not implemented | Expiry/reminder/release-delay settings are stored but not automatically enforced | Backend owner | Add the scheduler worker and drill an expiry/release delay |

These gaps are also stored in `knownLimitations` in the evidence JSON. None of
them invalidate the checks above; they define what a production-equivalent
rehearsal still needs.

## Evidence handling

The evidence JSON contains only seeded ids, HTTP statuses, amounts, roles and
audit action names. It contains no passwords, cookies, session tokens, JWTs,
provider secrets, payout data, or file contents. Cookies are held in memory by
the rehearsal script only.
