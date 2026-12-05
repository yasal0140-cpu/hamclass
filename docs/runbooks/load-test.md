# Load test and performance margin

**Status: executed 2026-12-05 in isolated local staging. The pilot-margin run
passed 368/368 checks and every PRD/SLO latency target. The 8-way same-tutor
stress run stayed functionally correct (368/368) and met the page/search
targets, but missed the write and download-authorization SLOs.**

Evidence:

- [load-test-evidence.json](load-test-evidence.json) - passing pilot-margin
  run `2026-12-05T18-34-28-890Z`.
- [load-test-stress-evidence.json](load-test-stress-evidence.json) - 8-way
  stress run `2026-12-05T18-25-04-248Z`.

This is local staging, not a production capacity proof. See the limitations at
the end of this page.

## What the test covers

`scripts/load-test.mjs` (`pnpm staging:load-test`) logs in synthetic learners
against the isolated staging API, then runs three workloads at the same time:

1. **Public reads:** 20 workers for 20 seconds, each looping over ad list, ad
   filtered search, and resource search with a 500 ms pace per loop. Each
   route records about 800 requests.
2. **Write lifecycle:** 40 iterations of booking -> tutor confirmation ->
   payment creation -> signed mock callback -> release. Each iteration uses
   the seeded `tutor_math` account and rotates through the published ads, so
   the tutor row lock is deliberately shared. The pilot run uses concurrency 2
   and the stress run uses concurrency 8.
3. **Downloads:** 60 purchase/download pairs. The pilot run uses concurrency 2
   and the stress run uses concurrency 10. Download authorization is timed
   separately from the file transfer.

Every worker uses a distinct `X-Forwarded-For` value so per-IP rate limits are
not the bottleneck. Staging sets `TRUST_PROXY=true` and
`PRISMA_QUERY_LOG=false`; the latter avoids measuring query-per-statement log
I/O instead of request latency.

The pass criterion uses the stricter of the PRD target and the
`docs/RELIABILITY.md` SLO. Download transfer has no latency target; it only has
to return a non-empty file.

## Results

Pilot-margin run, write concurrency 2, download concurrency 2. All times are
milliseconds.

| Flow                   |   n | Errors |   p50 |   p95 |   p99 | Target | Result |
| ---------------------- | --: | -----: | ----: | ----: | ----: | -----: | ------ |
| Ad list                | 800 |      0 | 136.0 | 173.5 | 379.2 |    300 | PASS   |
| Ad filtered search     | 800 |      0 | 202.3 | 242.2 | 479.9 |    300 | PASS   |
| Resource search        | 800 |      0 | 136.8 | 173.6 | 382.5 |    300 | PASS   |
| Booking                |  40 |      0 | 341.5 | 398.6 | 940.8 |    500 | PASS   |
| Booking confirm        |  40 |      0 |  91.4 | 305.1 | 351.1 |    500 | PASS   |
| Payment create         |  40 |      0 | 203.2 | 380.2 | 384.4 |    500 | PASS   |
| Callback               |  40 |      0 | 127.5 | 334.0 | 361.0 |    500 | PASS   |
| Release                |  40 |      0 | 108.7 | 264.3 | 357.8 |    500 | PASS   |
| Download authorization |  60 |      0 |  54.3 | 286.2 | 708.9 |    300 | PASS   |
| Download transfer      |  60 |      0 |  31.8 | 247.6 | 274.3 |      - | PASS   |

Stress run, write concurrency 8, download concurrency 10. Functional checks
remained 368/368; the four misses are latency SLO misses under the same-tutor
write burst and concurrent downloads.

| Flow                   |   n | Errors |   p50 |    p95 |    p99 | Target | Result |
| ---------------------- | --: | -----: | ----: | -----: | -----: | -----: | ------ |
| Ad list                | 800 |      0 | 112.6 |  178.5 |  470.4 |    300 | PASS   |
| Ad filtered search     | 800 |      0 | 197.4 |  277.6 |  605.5 |    300 | PASS   |
| Resource search        | 800 |      0 | 113.7 |  181.3 |  464.9 |    300 | PASS   |
| Booking                |  40 |      0 | 419.0 | 1469.6 | 1486.7 |    500 | FAIL   |
| Booking confirm        |  40 |      0 | 312.8 | 1357.2 | 1553.8 |    500 | FAIL   |
| Payment create         |  40 |      0 | 384.8 |  619.6 |  691.4 |    500 | FAIL   |
| Callback               |  40 |      0 | 189.6 |  472.1 |  695.8 |    500 | PASS   |
| Release                |  40 |      0 | 331.1 |  407.0 |  413.6 |    500 | PASS   |
| Download authorization |  60 |      0 | 342.1 |  875.2 |  891.2 |    300 | FAIL   |
| Download transfer      |  60 |      0 | 110.2 |  308.2 |  314.6 |      - | PASS   |

## Reliability fixes made for the drill

The first load runs exposed false-positive Prisma P2034 serialization aborts,
then a P2002 race when two requests created the same ledger account:

- Booking create/confirm and payment confirm/release/refund/callback now use
  PostgreSQL READ COMMITTED with row locks, status guards, unique idempotency
  keys, and the append-only ledger. Serializable isolation was unnecessary and
  caused aborts under concurrency.
- Prisma P2034 errors are retried with bounded exponential backoff
  (`api/src/prisma/retry-serializable.ts`) for operations that are safe to
  replay.
- Ledger accounts are read first; a missing account is created with an atomic
  `INSERT ... ON CONFLICT ("code") DO UPDATE ... RETURNING`, so concurrent
  first use converges on one row.
- The booking uniqueness race (same learner and ad) maps the database P2002 to
  a friendly 400 instead of a 500.
- `/health/ready` is checked before the run; staging runs with the mock
  provider and query logging disabled.

## Interpretation

The passing run is the performance evidence for checklist item 8. It models a
short burst well above the PRD pilot rate (100 successful transactions/month)
while still using a two-way concurrent write stream and two-way downloads.
Public page/search p95 stays below the stricter 300 ms SLO in both scenarios,
so the 2,000 ms/500 ms PRD targets are covered with margin.

The stress run is intentionally harsher than the pilot assumption: eight
simultaneous lifecycles for the same tutor serialize on the tutor row lock,
and ten simultaneous download authorizations each re-check the paid order and
issue a short-lived token on one host. All requests still completed correctly;
only latency targets were missed. Treat this as the known single-node capacity
limit, not as a PRD regression. A real pilot needs more tutors, a larger ad
set, a managed database, and a load generator/APM outside the API host before
claiming capacity.

## Reproduce

```powershell
pnpm staging:reset
# Start the staging API in another terminal:
pnpm staging:api
# Wait for http://127.0.0.1:3101/health/ready, then:
pnpm staging:load-test
```

The default scenario is the stress profile. For the pilot-margin evidence:

```powershell
$env:LOAD_TEST_WRITE_CONCURRENCY = '2'
$env:LOAD_TEST_DOWNLOAD_CONCURRENCY = '2'
pnpm staging:load-test
```

The script overwrites `docs/runbooks/load-test-evidence.json`. Reset staging
before each run; reusing a database with existing bookings for the same tutor
can produce overlap errors that are test-fixture collisions, not application
failures.

## Limitations

- Local single-node PostgreSQL container and local filesystem storage; not
  hosted staging, managed PostgreSQL, or a CDN.
- The seeded dataset has 10 ads and 2 resources, below the PRD target of 200
  active ads, so query plans and index behavior at that size are unproven.
- Synthetic learners use the seeded demo password hash and are inserted
  directly into the disposable staging database; they are fixtures.
- The read burst lasts 20 seconds on a Windows host; it is a short synthetic
  peak, not a 24-hour soak or a production measurement.
- The API process, database pool, outbox worker, and request logging share one
  host. There is no external load generator or APM.
- Payments use the mock provider; real gateway latency and real provider
  signatures are not exercised.
- Distinct `X-Forwarded-For` values simulate clients; a real NAT or proxy may
  share rate-limit buckets.
- Only API latency is measured. Web SSR, browser rendering, and static assets
  are out of scope.
