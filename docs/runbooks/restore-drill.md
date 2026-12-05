# Restore, rollback, and migration recovery drill

## Status

**Completed 2026-12-05.** 33/33 checks passed against an isolated local
staging stack using the mock payment provider.

- Run id: `2026-12-05T17-33-15-088Z`
- Evidence: [restore-drill-evidence.json](restore-drill-evidence.json)
- Script: `scripts/restore-drill.mjs`
- Stack: `docker-compose.staging.yml` + `scripts/staging.mjs`
- Result: `completed`, 0 failures, 20.7 seconds wall clock

This is **local staging**, not hosted staging and not production-equivalent.
The backup is a plaintext local `pg_dump`; it is not encrypted, scheduled,
shipped off-host, or retained. The drill exercises a real PostgreSQL restore,
real filesystem storage, the real migration chain, and the real API. Payments
are mocked. The limitations at the end are part of the result.

## Environment

| Item           | Value                                                                            |
| -------------- | -------------------------------------------------------------------------------- |
| Database       | PostgreSQL container `hamclass-db-staging`, `127.0.0.1:5435`, `tutoring_staging` |
| API            | Host process on `http://127.0.0.1:3101`, kept running across the restore         |
| Payment        | `PAYMENT_PROVIDER=fake` (mock only)                                              |
| Object storage | `api/private-storage/staging/resources` (local filesystem)                       |
| Runtime        | Node.js `v24.21.0` on Windows (`win32`)                                          |
| Fixtures       | Seeded with `node scripts/staging.mjs reset`                                     |

The API was deliberately left running while the database was dropped and
recreated. That exposes stale pooled Prisma connections, which a real recovery
would avoid by restarting the API. The drill retries the first post-restore
requests and records the attempt counts rather than hiding them.

## What ran

1. **Baseline and pre-backup purchase.** Log in as the seeded learner, create a
   resource order, create a mock payment, settle it through the authenticated
   webhook, verify the active entitlement, mint a signed download URL, download
   the file and hash it, read the payment, and snapshot row counts, migration
   state, append-only triggers, and storage hashes.
2. **Database and object-storage backup.** `pg_dump --format=custom
--no-owner` inside the staging container, copy the dump to the OS temp
   directory, and copy the staging resource files.
3. **Post-backup write.** Create a second resource order after the backup. It
   must disappear when the backup is restored.
4. **Incompatible deploy and failed migration.** Run `prisma migrate deploy`
   against a temporary migration directory that drops `Payment.gatewayFee` and
   then references a missing table. The deploy must fail, Prisma must record a
   failed migration, readiness must stay green, and the old application
   artifact must fail the payment read.
5. **Object-storage loss.** Delete the staging resource directory and confirm
   the previously signed download now returns 404.
6. **Restore.** Drop and recreate `tutoring_staging` with `--force`, restore the
   dump with `pg_restore --no-owner`, restore the resource files, and wait for
   `/health/ready`.
7. **Verification.** Compare row counts, migration rows, triggers, storage
   hashes, login, payment read, purchase/entitlement, the post-backup write,
   download bytes, and the real migration chain.

## Observed results

| Check                                   | Result                                                                                                             |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Database backup                         | 142,434 bytes, SHA-256 `83ca80ee…16ad44`, 760 ms                                                                   |
| Object-storage backup                   | 2 files, 752 bytes, SHA-256 recorded per file                                                                      |
| Restore into dropped/recreated database | 3,360 ms, 1 attempt                                                                                                |
| Readiness after restore                 | `200 {"status":"ok","checks":{"database":"up"}}`                                                                   |
| Restored row counts                     | 8 users, 1 payment, 1 resource order, 0 financial transactions, 3 ledger postings, 4 audit logs (match pre-backup) |
| Migration state                         | 11 applied, 0 failed before and after; `migrate deploy` and `migrate status` exit 0                                |
| Append-only triggers                    | `AuditLog`, `FinancialTransaction`, `LedgerPosting`, `LedgerTransaction` all restored                              |
| Pre-backup purchase                     | order `paid`, entitlement `active`                                                                                 |
| Post-backup write                       | rolled back (order absent after restore)                                                                           |
| Download after restore                  | 200, 70 bytes, same SHA-256 `c414cd0e…7ce77`                                                                       |
| Incompatible deploy                     | exit 1, 1 failed migration, `Payment.gatewayFee` removed, readiness 200, old artifact payment read 500             |
| Missing object                          | signed download 404                                                                                                |

Post-restore retry counts:

| Request        | Attempts |
| -------------- | -------- |
| Learner login  | 4        |
| Payment read   | 2        |
| Purchases list | 1        |
| Download URL   | 1        |

The first four login attempts hit `Server has closed the connection` from stale
pooled connections. All four substantive checks then passed. A production
restore would restart the API before taking traffic, so these retries are a
drill artifact, not an application recovery mechanism.

The 20.7-second drill duration and 3.4-second restore are **not** an RTO proof.
The seeded dataset is tiny, local, and unencrypted. The course RTO target of
4 hours and RPO target of 24 hours remain unverified at production scale.

## What this proves

- A plaintext PostgreSQL backup plus a filesystem copy can restore the database
  rows, ledger/audit history, migration table, and append-only triggers, and the
  restored bytes still serve through signed download URLs.
- Deleting a private object makes an already-issued signed URL fail closed (404).
- The real migration chain applies cleanly to a restored database and
  `prisma migrate status` is clean afterwards.
- A destructive or failing migration is rejected by the deploy step and leaves
  a failed migration row; readiness alone does not detect schema
  incompatibility, while the old artifact fails at request time.
- Restoring a backup rolls back writes made after the backup, as expected.

## What this does not prove

- No encrypted backup, off-host copy, retention policy, or backup schedule.
- No out-of-place restore with a traffic switch; the drill restores in place
  after dropping the staging database.
- No previous release artifact was rebuilt, redeployed, or rolled back. The
  "incompatible deploy" is simulated with a temporary destructive migration.
- No production-size dataset, concurrent write load, or measured RPO/RTO.
- Avatars were not exercised; only staging resource files count as object
  storage in this drill.
- No real payment provider, settlement feed, antivirus vendor, or on-call
  pager is involved.

## Rerun

Only run this against staging. The script drops and recreates
`tutoring_staging` and deletes `api/private-storage/staging/resources`.

```powershell
pnpm staging:reset
pnpm staging:api   # separate terminal; keep it running
pnpm staging:restore-drill
```

The evidence file is rewritten at
`docs/runbooks/restore-drill-evidence.json`. Review the summary and the
retry counts before committing regenerated evidence.

## Production follow-up

Before using this procedure for real data: add encrypted scheduled backups with
an off-host copy and retention, restore into a new database and rehearse the
traffic switch, restart the API after recovery, use least-privilege database
roles, page the on-call owner, and repeat the drill quarterly. Prefer a
forward-fix migration or a previous artifact redeploy for rollback; restore a
backup only when losing newer writes is explicitly approved.

See `docs/RELIABILITY.md` for the RPO/RTO targets and recovery order, and
`docs/deployment.md` for the backup command examples.
