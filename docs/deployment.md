# Deployment notes (coursework)

This is a deployment outline, not a deployed service. Use separate databases,
storage buckets, and secret stores per environment. Deploy the immutable build
that passed CI; terminate HTTPS at the hosting load balancer, redirect HTTP to
HTTPS, and enable HSTS there. Keep real credentials out of the repository and
inject them from the hosting platform's secret store.

## Release and rollback

1. Build and test the application artifact; run `pnpm db:validate`.
2. Before deploying the API, run `pnpm migrate` against the target database.
   Migrations should be additive and compatible with the currently running
   version.
3. Deploy the API and web artifact, then check `GET /health/live` and
   `GET /health` for HTTP 200, and `GET /health/ready` for HTTP 200 with
   `{"status":"ok","checks":{"database":"up"}}`. Route traffic only after
   readiness passes.
4. If the release fails, redeploy the previous application artifact. Do not
   automatically roll back an already-applied schema migration; use a
   forward-fix migration, or restore a database backup only when losing newer
   writes is acceptable.

No domain, TLS certificate, cloud resource, or release has been provisioned or
verified for this project.

## Database backup example

Run these commands in PowerShell with the local Compose database and its
course-only password:

```powershell
$env:PGPASSWORD = "course-local-only"
pg_dump --host=localhost --username=course --format=custom --no-owner --file=backup.dump tutoring_platform
createdb --host=localhost --username=course tutoring_platform_restore
pg_restore --host=localhost --username=course --clean --if-exists --no-owner --dbname=tutoring_platform_restore backup.dump
Remove-Item Env:PGPASSWORD
```

These are examples only. No encrypted backup schedule, retention policy,
off-host copy, or production recovery objective is configured. A local staging
drill on 2026-12-05 restored a plaintext `pg_dump` and resource files after
dropping the database, verified counts, migrations, triggers, login, payment
read, purchase entitlement, rollback of a post-backup write, and download
hashes (33/33 checks), then applied the migration chain cleanly. See
`docs/runbooks/restore-drill.md`. The API was kept running with stale pooled
connections during that drill, so a production recovery should restart the API
and restore out of place before switching traffic.
