# Reliability and operations baseline

This is the course-project reliability baseline: engineering targets and
runbook-style procedures, not an approved SLA, 24x7 on-call rota, or a
production-verified operations program. The repository runs one API process,
PostgreSQL in Docker, and an in-process outbox worker. Targets below are
deliberately modest and must be re-approved before any pilot.

## Service-level objectives (targets)

| Indicator                                                          | Target                                  | How it would be measured                                                             | Current state                                                             |
| ------------------------------------------------------------------ | --------------------------------------- | ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------- |
| API availability (non-5xx responses / all responses)               | 99.5% per calendar month                | `RequestLoggingMiddleware` request id/route/latency/status lines; count 5xx vs total | Target only; no external probe, dashboard, or alerting                    |
| Public reads (ad list/search, public profile, resource detail) p95 | <= 300 ms                               | Request logs by route                                                                | Local staging load test 2026-12-05: p95 174-242 ms at pilot margin; short synthetic burst only |
| Booking, checkout, callback, release p95                           | <= 500 ms                               | Request logs by route                                                                | Local staging pilot margin: p95 264-399 ms; 8-way same-tutor stress missed (see load-test runbook) |
| Download authorization p95                                         | <= 300 ms                               | Request logs for download-token and download routes                                  | Local staging pilot margin: p95 286 ms; 10-way stress 875 ms |
| Payment callback success (valid signature, non-5xx)                | >= 99%                                  | Payment/callback rows plus operational events                                        | 40/40 mock callbacks succeeded in the final load run; no real provider or alerting |
| Transactional email delivery                                       | 95% within 5 minutes, 99% within 1 hour | `OutboxMessage.createdAt` to `sentAt`                                                | Target only; local console transport in development                       |
| Dead-letter review                                                 | 100% triaged within 1 business day      | Admin outbox `dead` rows and incident notes                                          | Target only; manual review                                                |
| Finance write durability                                           | No acknowledged finance write lost      | PostgreSQL transaction + append-only ledger/audit rows                               | Verified by unit tests and DB triggers; no chaos/failover test            |
| Recovery point objective (RPO)                                     | <= 24 hours for a full database backup  | Backup timestamp vs incident time                                                    | Target only; no automated backup schedule in this repo                    |
| Recovery time objective (RTO)                                      | <= 4 hours for the course demo          | Restore + migrate + ready + smoke                                                    | Rehearsed locally 2026-12-05 (33/33, 3.4 s restore); not production-scale |

Error budget: 0.5% monthly unavailability. A 50% burn should trigger a
reliability review; 100% burn freezes non-essential changes until the cause is
fixed. This is a policy target, not an automated control.

## Load-test baseline

`scripts/load-test.mjs` (`pnpm staging:load-test`) measures public ad/list and
search reads, the full booking -> confirm -> checkout -> callback -> release
lifecycle, and resource download authorization/transfer against the isolated
local staging stack. It uses synthetic learners, distinct `X-Forwarded-For`
values, and the mock payment provider. The pass criterion is the stricter of
the PRD target and the SLO above.

On 2026-12-05 the pilot-margin scenario (20 read workers x 20 s, 40 write
lifecycles at concurrency 2, 60 downloads at concurrency 2) passed 368/368
checks and every latency target: ad list p95 174 ms, filtered search p95
242 ms, resource search p95 174 ms, booking/confirm/payment/callback/release
p95 399/305/380/334/264 ms, and download authorization p95 286 ms. The 8-way
same-tutor stress scenario also passed all 368 functional checks and the
page/search targets, but missed the write and download-authorization SLOs
because confirmations serialize on the shared tutor row lock and ten download
authorizations contend on one host (booking p95 1,470 ms, confirm p95
1,357 ms, payment create p95 620 ms, download authorization p95 875 ms).
Those are recorded as the known single-node capacity limit, not a PRD
regression. Full results, commands, and limitations are in
`docs/runbooks/load-test.md`; machine-readable evidence is in
`docs/runbooks/load-test-evidence.json` and
`docs/runbooks/load-test-stress-evidence.json`.

This is a short synthetic burst on a local Windows host, not a soak test or a
production capacity proof. A real pilot needs hosted staging, a managed
database, a load generator or APM outside the API host, and a larger ad/tutor
dataset.

## Readiness and liveness

| Endpoint            | Purpose                            | Behavior                                                                                                                                      |
| ------------------- | ---------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /health`       | Backwards-compatible process check | `200 {"status":"ok"}`                                                                                                                         |
| `GET /health/live`  | Liveness probe                     | `200 {"status":"ok"}`; never touches PostgreSQL or the outbox                                                                                 |
| `GET /health/ready` | Readiness probe                    | Runs `SELECT 1` with a 3 s timeout; `200 {"status":"ok","checks":{"database":"up"}}` or `503 {"status":"error","checks":{"database":"down"}}` |

Use `/health/live` for the container/process liveness probe and
`/health/ready` for load-balancer readiness. Do not send traffic to an instance
whose readiness probe is failing. The readiness response deliberately omits
database errors and credentials. All three paths stay outside the `/api/v1`
prefix and remain reachable behind `ENFORCE_HTTPS` for internal probes.

The outbox worker is in-process, so liveness does not prove that email is
flowing. Check `/api/v1/admin/outbox` (`email:manage`) for
`stats.pending`, `stats.dead`, and `oldestDueAt`.

## Dead-letter queue and outbox operations

`OutboxMessage.status` is one of `pending`, `sending`, `sent`, `failed`, `dead`,
`suppressed`, or `skipped`. A message becomes `dead` after `maxAttempts`
(default 5) failures, or immediately for an unknown template. Dead rows keep a
sanitized `lastError`; the message body/tokens are never shown in the admin
list.

Admin endpoints (all require `email:manage` and are audited):

- `GET /api/v1/admin/outbox?status=dead&limit=50` — stats, messages,
  suppressions. `stats.dead` is the dead-letter count.
- `POST /api/v1/admin/outbox/:id/retry` — resets `attempts`, clears
  `lastError`, and sets the row back to `pending`.
- `POST /api/v1/admin/outbox/process` — drains due work immediately.

When `OPS_ALERT_WEBHOOK_URL` is set, a dead letter also POSTs a small sanitized
payload (`alert`, `outboxId`, `template`, `attempts`, `at`) to that webhook.
Without it, the only alert is the API error log (`Dead-letter email ...`).

Triage procedure:

1. Open the dead row and read `lastError`; do not paste recipient addresses or
   tokens into tickets.
2. Fix the cause (transport, template, recipient suppression, configuration).
3. Retry via the admin endpoint and confirm the row reaches `sent`; check the
   dev outbox or provider logs.
4. If the message must not be sent (bad address, abuse), suppress the address
   instead of retrying.
5. Record the incident and retry/suppression action in the audit trail.

Payments, refunds, releases, and payouts do not use this email dead-letter
queue. Their failures surface synchronously and are recorded as operational
events; use the finance runbooks in `docs/runbooks/` and preserve ledger
evidence.

## Retries, backoff, and idempotency

Outbox:

- Claims use `FOR UPDATE SKIP LOCKED`, so multiple API processes can share the
  queue even though the default deployment runs one.
- Transient failures retry with exponential backoff: 30 s x 2^(attempt-1),
  0.8-1.2 jitter, capped at 1 hour. Default maximum is 5 attempts.
- A row stuck in `sending` for more than 5 minutes is reclaimed, covering a
  worker crash between claim and completion.
- Each outbox row has a unique `dedupeKey`, and a deterministic `Message-ID`
  (`outbox-<id>@<mail-domain>`) lets the provider collapse a duplicate if SMTP
  accepted the message before the worker marked it sent.
- Retrying a dead row resets the attempt counter; retries are explicit and
  audited.

Money and orders:

- Payments, refunds, payouts, resource orders, and ledger transactions carry
  unique idempotency keys. Reusing a key with different details is rejected;
  repeating the same operation returns the existing result.
- Payment callbacks record a unique callback idempotency key and a payload
  hash. A processed callback is acknowledged without repeating the ledger
  posting; conflicting reuse is rejected.
- Ledger postings use deterministic keys such as `payment-confirm:<id>` and
  `payment-refund:<id>`, and the database requires balanced, append-only
  postings.
- Provider callbacks must be treated as at-least-once. The state machine and
  idempotency keys make duplicate delivery converge instead of double-posting.
- Booking and payment writes use PostgreSQL READ COMMITTED with row locks,
  status guards, unique keys, and the append-only ledger. Serializable
  isolation was removed after it produced false-positive P2034 aborts under
  concurrent checkout/callback traffic; operations that are safe to replay
  retry P2034 with bounded exponential backoff.
- A missing ledger account is created with an atomic
  `INSERT ... ON CONFLICT ("code") DO UPDATE ... RETURNING`, so concurrent
  first use converges on one row instead of racing a Prisma upsert.

## Incident communication

Severity levels (course-project defaults):

| Severity | Examples                                                                           | First response        | Update cadence   |
| -------- | ---------------------------------------------------------------------------------- | --------------------- | ---------------- |
| SEV1     | Data loss/corruption, unauthorized finance movement, exposed secrets, total outage | Immediate             | Every 30 minutes |
| SEV2     | Checkout/callback/release unavailable, payout blocked, large email backlog         | Within 1 hour         | Every 2 hours    |
| SEV3     | Single feature degraded, one user blocked, non-critical email failures             | Within 1 business day | Daily            |
| SEV4     | Cosmetic issue, minor docs/ops task                                                | Next planning cycle   | As needed        |

The repository has no pager or status page. For the course project, announce
incidents in the private team channel and open a repository issue with the
`incident` label. A real deployment must replace this with an on-call rota,
paging, and a public status channel.

Incident note template:

```
Incident: <short title>
Severity: SEV1/2/3/4
Impact: <who/what is affected, since when>
Detection: <probe, alert, user report, smoke test>
Current status: investigating | mitigating | monitoring | resolved
Owner: <name/role>
Next update: <time>
Actions: <links to audit ids, request ids, deploy/migration ids>
```

Rules:

- Never include passwords, session tokens, full payout references, raw card
  data, or personal data in incident notes, chat, or tickets. Use request ids
  and record ids.
- Preserve `AuditLog`, ledger, and payment evidence. Do not edit or delete
  append-only rows; post a reversal instead.
- For data exposure or finance impact, involve the super-admin and follow the
  privacy incident path in `docs/PRIVACY.md` and the security baseline in
  `docs/SECURITY.md`.
- Publish confirmed facts and next steps; do not speculate about cause or
  scope. Close with a blameless postmortem for SEV1/SEV2 within 5 business
  days, including detection gap and follow-up owners.

## Backup, RPO/RTO, and recovery

Targets for this course project: RPO <= 24 hours and RTO <= 4 hours. Finance
and audit records have a longer retention target; do not delete them as part of
incident cleanup.

What exists today:

- PostgreSQL runs in the `hamclass-db` Docker container with a persistent
  volume; `hamclass-db-staging` is a separate local rehearsal database.
- `docs/deployment.md` contains `pg_dump`/`pg_restore` examples and there is a
  repeatable local drill, but no encrypted backup schedule, off-host copy,
  retention policy, or tested production recovery objective.
- The 2026-12-05 local staging drill restored a real `pg_dump` and resource
  files after dropping the database, then verified row counts, migration state,
  append-only triggers, login, payment read, purchase entitlement, rollback of
  a post-backup write, and the original download hash: 33/33 checks passed.
  See `docs/runbooks/restore-drill.md` and its evidence file.
- The drill is not an RTO proof: the restore took 3.4 s on a tiny seeded
  dataset, the dump was plaintext and local, and the API was kept running with
  stale pooled connections (login retried 4 times). A production recovery
  should restart the API and restore out of place before switching traffic.
- The outbox is durable in PostgreSQL, so a database restore also restores
  pending/dead email rows. Re-drain after recovery and verify no duplicate
  finance postings.

Recovery order:

1. Restore the database backup to a scratch database and run
   `prisma migrate status`; apply the expected migrations if the backup is
   older than the current schema.
2. Start the API and wait for `/health/ready` to return 200.
3. Run `pnpm smoke:api` and inspect ledger/finance/admin views for the restored
   window.
4. Drain and triage the outbox; reconcile any `sending` rows.
5. Announce recovery with the backup timestamp (actual RPO) and recovery
   duration (actual RTO), then schedule the postmortem.

Incompatible deploy rollback: prefer a forward-fix migration. Restoring a
backup is only acceptable when losing writes after the backup is explicitly
approved; it is not an automatic rollback mechanism. See
`docs/deployment.md` for the current deployment and migration notes.

## Append-only finance audit logs

These database triggers reject updates and deletes:

| Table                  | Trigger                            | Purpose                                                                                                 |
| ---------------------- | ---------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `AuditLog`             | `AuditLog_append_only`             | Admin/support/security actions are evidence                                                             |
| `LedgerPosting`        | `LedgerPosting_append_only`        | Posted debits/credits cannot be rewritten                                                               |
| `LedgerTransaction`    | `LedgerTransaction_append_only`    | Ledger transaction headers are immutable                                                                |
| `LedgerEntry`          | `LedgerEntry_append_only`          | Legacy ledger entries remain immutable                                                                  |
| `FinancialTransaction` | `FinancialTransaction_append_only` | Payment/refund/payout audit rows are immutable (migration `20261205000000_phase15_append_only_finance`) |

Application code only inserts these rows. Corrections are new reversal or
adjustment transactions, never edits. The database also enforces balanced
ledger transactions and positive/non-negative amount checks.

Verify the guards:

```sql
SELECT tgname
FROM pg_trigger
WHERE tgname IN (
  'AuditLog_append_only',
  'LedgerPosting_append_only',
  'LedgerTransaction_append_only',
  'FinancialTransaction_append_only'
)
ORDER BY tgname;
```

Limitations: a PostgreSQL superuser can disable a trigger, and a backup/restore
can load rows without replaying application checks. Production deployments need
least-privilege database roles (the API role should not own tables or have
`TRUNCATE`/DDL rights), restricted operator access, monitored schema changes,
and encrypted/WORM backups. The repository does not provision those controls.

## Known gaps

- No external APM, metrics backend, pager, or status page; SLOs are not
  measured or alerted automatically.
- The load test is a short local synthetic burst (2026-12-05), not a soak,
  hosted-staging, or production-capacity proof. Its seeded dataset is below
  the PRD pilot size, and the 8-way same-tutor scenario exceeds the write and
  download-authorization latency targets on one host.
- Restore drill is local-only (2026-12-05): the dump is plaintext and in place,
  with no schedule, encryption, retention, or off-host copy; RPO/RTO remain
  unverified at production scale.
- One API instance in the documented setup; the outbox schema supports
  multi-instance claims, but there is no horizontal-scaling or failover design.
- Redis is optional and disabled by default; rate limits and some coordination
  are per process.
- Prisma query logging is on by default; staging disables it with
  `PRISMA_QUERY_LOG=false`. Production log volume and I/O must be controlled
  rather than copying the development logger.
- No scheduled retention purge for analytics, outbox, audit, or request logs;
  retention is an operator task.
