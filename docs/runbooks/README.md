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

| Incident | Runbook |
|---|---|
| Verify a payment or callback | [payment-verification.md](payment-verification.md) |
| Duplicate or delayed provider callback | [duplicate-delayed-callback.md](duplicate-delayed-callback.md) |
| Reconciliation variance | [reconciliation-variance.md](reconciliation-variance.md) |
| Refund, release or payout failure | [refund-release-payout-failure.md](refund-release-payout-failure.md) |
| Buyer/seller dispute | [dispute.md](dispute.md) |
| Illegal or infringing resource | [illegal-resource.md](illegal-resource.md) |
| Suspected account takeover | [account-takeover.md](account-takeover.md) |
| Payment provider outage | [provider-outage.md](provider-outage.md) |
| Safe checkout pause | [checkout-pause.md](checkout-pause.md) |
| Support identity check | [support-identity-check.md](support-identity-check.md) |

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

| Severity | First contact | Second contact | When |
|---|---|---|---|
| SEV-1 money loss or data breach | On-call super-admin | Finance-admin lead + security lead | Immediately; pause checkout if payment integrity is uncertain |
| SEV-1 illegal content (especially CSAM) | On-call super-admin | Legal counsel + law enforcement per legal advice | Immediately; preserve evidence, do not redistribute |
| SEV-2 failed refund/payout batch | On-call finance-admin | Super-admin | Within 15 minutes |
| SEV-2 provider outage | On-call super-admin | Finance-admin lead + hosting/email provider support | Within 15 minutes |
| SEV-3 single dispute or content report | Moderator/support on duty | Super-admin | Within one business day |
| Privacy request or account takeover | Support lead | Super-admin + legal counsel | Immediately for takeover; privacy requests per policy |

Hosting, email and payment-provider escalations go through the provider's
support portal using the account owner role. Never paste provider secrets or
full card/payout data into a support ticket.

## Table-top rehearsal checklist

**Status: documented, not rehearsed.** No staging environment, provider
sandbox, or separate on-call staff exists in this project, so a live staging
rehearsal could not be performed. The following table-top exercise is the
accepted substitute and must be run before a real launch:

1. Pick one finance scenario (duplicate callback or refund failure) and one
   content-safety scenario (illegal resource or account takeover).
2. Assign a facilitator, an incident commander, a finance operator, a
   moderator/support operator, and a note-taker. Use role names only in notes.
3. Walk through the matching runbook step by step against a seeded copy of the
   database. Do not use production data.
4. Confirm the checkout pause is applied and removed by a second person, and
   that browsing still works while payments return 503.
5. Confirm the audit view shows every action with the correct actor and no
   secrets or file contents.
6. Confirm export caps and role denials (support/moderator cannot see finance;
   finance cannot browse audit or export users).
7. Record gaps, owners and due dates. Repeat the exercise after any payment,
   provider or role change.
8. Mark the exercise complete only when both scenarios have been walked through
   and the gaps have owners. This project has **not** completed that exercise.
