# Operations runbooks

These runbooks cover the incident paths required for the admin console. They
are written for a course-project deployment using the mock payment provider and
a single PostgreSQL database. Nothing here depends on real provider keys.

Each runbook follows the same shape: trigger, immediate safety actions, verify,
recover, evidence, and escalation. The audit trail is append-only at the
database level (`AuditLog` trigger). Never put passwords, session tokens,
provider secrets, full payout account numbers, or private file contents into
audit details, tickets, chat, or logs.

## Runbook index

| Incident                                       | Runbook                                                              |
| ---------------------------------------------- | -------------------------------------------------------------------- |
| Verify a payment or callback                   | [payment-verification.md](payment-verification.md)                   |
| Duplicate or delayed provider callback         | [duplicate-delayed-callback.md](duplicate-delayed-callback.md)       |
| Reconciliation variance                        | [reconciliation-variance.md](reconciliation-variance.md)             |
| Refund, release or payout failure              | [refund-release-payout-failure.md](refund-release-payout-failure.md) |
| Buyer/seller dispute                           | [dispute.md](dispute.md)                                             |
| Illegal or infringing resource                 | [illegal-resource.md](illegal-resource.md)                           |
| Suspected account takeover                     | [account-takeover.md](account-takeover.md)                           |
| Payment provider outage                        | [provider-outage.md](provider-outage.md)                             |
| Safe checkout pause                            | [checkout-pause.md](checkout-pause.md)                               |
| Support identity check                         | [support-identity-check.md](support-identity-check.md)               |
| Staging incident rehearsal                     | [staging-rehearsal.md](staging-rehearsal.md)                         |
| Restore, rollback and migration recovery drill | [restore-drill.md](restore-drill.md)                                 |
| Load test and performance margin               | [load-test.md](load-test.md)                                         |

## Operational controls

- **Checkout pause:** the versioned setting `checkout_paused` is the emergency
  brake. It blocks new payment creation with HTTP 503 while public browsing,
  search and read-only pages continue to work. See
  [checkout-pause.md](checkout-pause.md).
- **Recent password confirmation:** sensitive actions require a password
  confirmation within 15 minutes. A fresh login satisfies this. After that the
  client calls `POST /api/v1/users/reauthenticate` and retries once.
- **MFA:** production MFA is out of scope for this course project and is not
  implemented. Real deployments must terminate admin access behind an identity
  provider that enforces MFA before exposing the admin console.
- **Audit browsing:** `GET /api/v1/admin/audit` (super-admin only). Finance and
  moderation actions are also written to the same append-only table.
- **Exports:** capped at 1000 rows, role-restricted, audited, and limited to the
  minimum columns needed. Do not add email addresses, payout account details or
  free-text notes to exports.

## Escalation contacts by role

Actual phone numbers and mailbox addresses are kept in the organisation's
secret manager / on-call directory, not in Git. Use these role targets:

| Severity                                | First contact             | Second contact                                      | When                                                          |
| --------------------------------------- | ------------------------- | --------------------------------------------------- | ------------------------------------------------------------- |
| SEV-1 money loss or data breach         | On-call super-admin       | Finance-admin lead + security lead                  | Immediately; pause checkout if payment integrity is uncertain |
| SEV-1 illegal content (especially CSAM) | On-call super-admin       | Legal counsel + law enforcement per legal advice    | Immediately; preserve evidence, do not redistribute           |
| SEV-2 failed refund/payout batch        | On-call finance-admin     | Super-admin                                         | Within 15 minutes                                             |
| SEV-2 provider outage                   | On-call super-admin       | Finance-admin lead + hosting/email provider support | Within 15 minutes                                             |
| SEV-3 single dispute or content report  | Moderator/support on duty | Super-admin                                         | Within one business day                                       |
| Privacy request or account takeover     | Support lead              | Super-admin + legal counsel                         | Immediately for takeover; privacy requests per policy         |

Hosting, email and payment-provider escalations go through the provider's
support portal using the account owner role. Never paste provider secrets or
full card/payout data into a support ticket.

## Incident rehearsal

**Status: rehearsed 2026-11-23 in isolated local staging; 131/131 checks
passed.** The full report is [staging-rehearsal.md](staging-rehearsal.md) and
the machine-readable evidence is
[staging-rehearsal-evidence.json](staging-rehearsal-evidence.json).

The rehearsal covers:

1. Checkout pause and resume by two different operators, including public
   browsing during the pause and payment creation returning 503.
2. Duplicate and delayed provider callbacks, including conflicting replay
   rejection and exactly-once stock/order settlement.
3. Reconciliation inspection against the mock provider.
4. Refund, entitlement revocation, link invalidation, reversal postings, and
   safe release failure.
5. Content-safety takedown: purchase, download, report, reject, entitlement
   revocation, report resolution, and finance refund.
6. Account takeover: support identity note, suspension, session revocation,
   reactivation, and a fresh login.
7. Role denials, capped exports, and the append-only audit trail.

This is **local staging, not production-equivalent**: the database is a single
Docker PostgreSQL instance, payments use the mock provider, no settlement feed
or verified payout account exists, the scanner is local rule-based, and no
separate on-call staff was paged. Those gaps, with owners and exit criteria,
are listed in the rehearsal report.

Before a real launch, repeat the same script against hosted staging with the
provider sandbox and external antivirus, run a paging test against the
escalation matrix, and add the payout-failure drill once a verified payout
account exists. Repeat after any payment, provider, or role change.

## Restore and migration recovery drill

**Status: rehearsed 2026-12-05 in isolated local staging; 33/33 checks passed.**
The full report is [restore-drill.md](restore-drill.md) and the
machine-readable evidence is
[restore-drill-evidence.json](restore-drill-evidence.json).

The drill takes a real `pg_dump`, copies the staging resource files, makes a
post-backup write, simulates an incompatible deploy plus a failed migration,
deletes an object, then drops and recreates the staging database and restores
the dump and files. It verifies row counts, migration state, append-only
triggers, login, payment read, purchase entitlement, rollback of the
post-backup write, and the original download hash.

This is **local staging, not production-equivalent**. The backup is a plaintext
local dump with no schedule, encryption, retention, or off-host copy; the
restore is in place; no previous artifact was redeployed; and the API was kept
running with stale pooled connections (the first requests retried). The 3.4 s
restore and 20.7 s drill are not a production RTO proof.

## Load test and performance margin

**Status: executed 2026-12-05 in isolated local staging. The pilot-margin run
passed 368/368 checks and every PRD/SLO latency target; the 8-way same-tutor
stress run stayed functional but missed some write and download SLOs.** The
full report is [load-test.md](load-test.md); machine-readable evidence is
[load-test-evidence.json](load-test-evidence.json) and
[load-test-stress-evidence.json](load-test-stress-evidence.json).

The script mixes 20 public-read workers, 40 full booking/checkout/callback/
release lifecycles, and 60 download authorization/transfer checks against the
isolated staging stack. Public page/search p95 stayed below the stricter
300 ms SLO in both scenarios. The stress run intentionally serializes
confirmations on one tutor row and issues ten download tokens on one host,
which is the known single-node capacity limit. This is not a production
capacity or soak proof; the dataset, duration, host, and mock provider are
all local.
