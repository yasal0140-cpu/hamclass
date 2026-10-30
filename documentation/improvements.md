# Project Improvement Register

**Project:** Student Tutoring and Networking Platform  
**Scope:** Phase 1 / MVP documentation review  
**Status:** Recommendations for product and technical review; not implementation approval  
**Basis:** `prd.md`, `Architecture.md`, `database.md`, `Tech_Stack.md`, `ui_ux.md`, and `cheaklist.md`

## 1. Executive Summary

The documents describe a coherent student tutoring marketplace, but they currently represent more than one product configuration. The detailed checklist is the most specific starting point: an Iran-based, Persian-first University of Tehran pilot; IRR pricing displayed in toman; a proposed 12% tutor-paid commission; email/password authentication; and digital-only, rights-cleared resources. The PRD and other design documents retain earlier alternatives, including physical goods, unspecified currency and commission, and different payment assumptions.

Before implementation, turn those checklist choices into an approved product baseline, subject to legal and payment-provider confirmation. Then align the API, state machines, financial model, database, and UI around that baseline. The highest-risk work is payment custody/settlement, ledger correctness, booking and refund transitions, and illegal-content handling. These should be resolved and tested before connecting a live gateway or enabling payouts.

This document is an improvement backlog, not a claim that the proposed market, provider, or financial model has already been approved. The checklist remains the working reference until the owners record a decision.

## 2. P0: Resolve Before Implementation

### 2.1 Approve one market and financial baseline

- Confirm Iran and the University of Tehran pilot, launch eligibility, legal entity, applicable law, tax treatment, data residency/retention, and age requirement with accountable owners.
- Obtain written confirmation from the proposed payment provider that the intended marketplace collection, delayed settlement, refunds, and payouts are supported and permitted. Do not treat a platform-maintained balance as legally approved escrow.
- Approve the 12% tutor-paid commission and the exact calculation, rounding rule, gateway-fee treatment, refund basis, and historical-setting behavior. Keep the provider fee distinct from platform commission.
- Define the amount unit precisely. The checklist says integer rials and display in toman; the database calls amounts generic minor units and seeds USD. Specify canonical storage unit, conversion (`10 rials = 1 toman`), accepted currency code, display rounding, and API representation. Do not use a generic “minor unit” label unless it is correct for the chosen currency.
- Keep production payments and payouts disabled until legal/provider approval, reconciliation, refund, and incident procedures have passed staging gates.

### 2.2 Establish a single Phase 1 scope

- Make digital, original or rights-cleared resources the only Phase 1 marketplace type. Remove physical goods, conditions, shipping, handover, and physical-delivery states from MVP requirements and UI/API/schema, or explicitly defer them.
- Define the authoritative booking, payment, payout, resource-order, moderation, and user states, including legal transitions, actors, timeouts, and side effects. Include payment-pending, counter-proposal response, dispute, refund, and provider-failure paths where applicable.
- Confirm review eligibility: whether a learner may review immediately after verified payment or only after class completion, and how disputes/cancellations affect eligibility. Apply the same rule in PRD, checklist, UI, API, and database.
- Approve whether public browsing is anonymous, which profile details are public, when session/location data is visible, and the exact rules for contact information and off-platform payment solicitation.
- Remove or label as future work all UI promises unsupported by Phase 1, including verified-student badges, guaranteed response times, money-back protection, push notifications, saved-search alerts, tutor replies, physical-resource flows, and university identity verification.

### 2.3 Define accountability and release gates

- Assign an owner and acceptance evidence to every launch-critical checklist item, including product, engineering, finance, support, security, moderation, and legal approvals.
- Define the pilot cohort, support hours, escalation route, and operational thresholds for pausing checkout, release, or payouts.
- Treat unresolved legal, payment, privacy, and financial-control questions as explicit launch blockers rather than ordinary backlog items.

## 3. P1: Make the Documents Internally Consistent

### 3.1 Product requirements and checklist

- Update the PRD market, locale, age/policy, authentication, commission, cancellation/refund, release, university approval, and resource scope to match approved decisions.
- Preserve the detailed checklist as the execution source, but link its completed requirement items to PRD IDs and record deferred PRD Should/Could items with owner and phase. Avoid having two competing sources of truth.
- Add one glossary for user roles, booking/payment/order states, financial terms, currency/amount units, and localized display terms.
- Replace ambiguous wording such as “in-app payment” with hosted-provider checkout and server-side verification, if that is the approved flow.
- Distinguish product requirements from proposed solutions and unresolved decisions. Add decision owners, target dates, and evidence links for open items.

### 3.2 Architecture and API contract

- Document the selected monorepo structure and ownership boundaries for web, API, shared schemas, workers, and database migrations. Define which module owns each record and service contract.
- Publish an OpenAPI contract for `/api/v1` with request/response schemas, authentication requirements, permission rules, pagination, stable error codes, idempotency behavior, and webhook handling.
- Define the authoritative server-side booking/payment transitions and transaction boundaries. Specify concurrency controls for booking overlap, inventory, payment verification, ledger posting, refund, release, and payout reservation.
- Clarify cookie-session CSRF and same-origin protections, validated return URLs, rate limits, and authentication/authorization behavior for guests, suspended users, and every admin role.
- Define the webhook data-retention model. Prefer event IDs, signature result, timestamps, provider reference, and a redacted payload/hash over storing unnecessary raw personal or payment data.
- Specify outbox behavior for emails and domain events: same-transaction enqueue, deduplication key, retry/backoff, dead-letter handling, and operator replay procedure.

### 3.3 Database and financial integrity

- Reconcile the schema with the approved scope: remove or defer physical-resource fields and states; align role/status enums and booking/payment/order states with the checklist.
- Replace USD and 10%/5% example settings with clearly labeled non-production examples or approved pilot values. Ensure seeded settings cannot accidentally be used in production.
- Revisit the ledger design before implementation. The checklist requires double-entry accounting, while the current `ledger_entries` example is a wallet/bucket balance log and does not define balanced journal transactions across provider clearing, seller liabilities, commission, fees, refunds, and payouts. Add a journal/transaction identity, account model, debit/credit invariant, currency invariant, and reconciliation rules.
- Make every financial operation idempotent at the domain level, not only at webhook-event insertion. Define unique keys for payment verification, ledger postings, refund attempts, release, and payout submission, plus behavior for duplicate and out-of-order provider events.
- Make wallet currency explicit in identity/uniqueness. The current one-wallet-per-user constraint does not support multiple currencies; either enforce one approved currency for the pilot or model one wallet per user and currency.
- Reconcile constraints with real workflows. In particular, ensure the overlap rule includes all blocking states from the checklist, and address races between accept/payment, cancellation/release, and dispute/release with database transactions and locking.
- Define deletion and retention policies for users, sessions, tokens, webhook evidence, finance records, reviews, uploads, and audit events. A soft-delete flag alone is not a deletion/retention policy.
- Add missing integrity rules where applicable: positive order totals, payment/order ownership consistency, payout currency and destination handling, valid review window, approved university/course references, digital-file entitlement, and immutable historical price/policy snapshots.
- Review denormalized ratings and indexes against moderation/edit/delete behavior. Prefer a transactionally consistent or rebuildable aggregate strategy; include tests for moving or hiding a review.
- Validate all migration SQL against the selected PostgreSQL version and ORM-generated migrations. Include migration rollback/forward-compatibility expectations and query-plan checks for the measured search workload.

### 3.4 UX, localization, and accessibility

- Rewrite the UI/UX document for Persian-first RTL and the actual pilot policies, including toman display, explicit timezone, Jalali date input if selected, and mixed Persian/Latin course codes. Persist timezone-aware UTC instants.
- Replace obsolete physical marketplace and digital delivery copy with the approved digital-only entitlement and takedown flow.
- Ensure payment screens show gross, commission responsibility, provider fee treatment, total, refund/cancellation summary, and release conditions exactly as approved. Do not promise “money-back” or “held safely” unless the legal/provider model supports those claims.
- Treat response-time and trust indicators as measured facts. Do not display “usually replies in 2 hours,” class counts, verified badges, or protection claims until data and policy support them.
- Separate MVP navigation and controls from later concepts (push/SMS, saved-search notifications, tutor replies, photo-first physical listings, and optional features not backed by APIs).
- Test Persian/RTL/LTR, digit systems, bidirectional text, keyboard and screen-reader behavior, focus return in sheets, 200% zoom, reduced motion, and WCAG 2.2 AA contrast on real screens. Recalculate contrast rather than relying on unverified token claims.
- Document responsive and SEO behavior for public pages, while ensuring private dashboard, session links, files, and transaction pages are not indexed or cached publicly.

## 4. P1: Strengthen Security, Trust, and Operations

- Produce a threat model for account takeover, IDOR, session theft, booking manipulation, duplicate/forged callbacks, refund abuse, payout fraud, malicious uploads, private-file sharing, moderator misuse, and contact/payment bypass.
- Define least-privilege admin roles and require MFA/re-authentication for sensitive production actions. Audit sensitive data access, exports, role changes, settings, moderation, and all financial operations.
- Specify secure upload processing: allowlisted formats, magic-byte validation, size/count limits, random object keys, private quarantine, malware scanning, safe preview generation, metadata stripping, and short-lived buyer-authorized URLs.
- Define copyright notice-and-takedown, repeat-infringer handling, evidence retention, appeal path, and moderation SLAs before accepting marketplace uploads.
- Define personal-data inventory, lawful purpose, access matrix, retention schedule, export/deletion workflow, provider/subprocessor list, and redaction rules for logs, analytics, support tools, and backups.
- Set operational SLOs and alerts for payment success, callback lag/failure, reconciliation variance, release/refund/payout failures, queue age, email delivery, search latency, moderation SLA, backups, and restore health.
- Add runbooks and staging rehearsals for checkout pause, duplicate/delayed callback, reconciliation variance, refund failure, dispute, payout failure, account takeover, illegal material, provider outage, and data restore.
- Specify backup RPO/RTO, encryption, key ownership, retention, restore drills, and evidence of recovery. “Daily backups” alone is not a recovery plan.

## 5. P1: Define Testing by Phase

Keep the user's rule that each completed implementation phase ends with new or updated test cases that validate that phase. Tests should be written alongside the phase, run before marking its checklist items complete, and linked from the phase report. Use the existing checklist's acceptance criteria as the traceability map.

| Phase | Minimum validation cases before phase completion |
|---|---|
| 0. Decisions and foundations | Validate configuration rejects missing production secrets and disallowed provider modes; migration and seed smoke tests; CI required checks; staging/production isolation check. No real-money test until written approval. |
| 1. Auth, profile, university | Signup, duplicate/normalized identity, verification expiry/replay, reset replay, session rotation/revocation, CSRF, same-origin return URL, guest/suspended/role authorization, private profile fields, university suggestion approval. |
| 2. Ads and discovery | Approved-university enforcement, owner-only edit/delete, paused/hidden/deleted visibility, Persian/Arabic normalization and digit variants, typo search, filters/sorts/pagination stability, SSR metadata, authorization and rate limits. |
| 3. Booking and notifications | Own-ad rejection, each allowed/forbidden transition, counter-proposal response, expired request, overlapping tutor slots under concurrency, time-zone/DST boundary, session-link visibility, transactional notification outbox deduplication/retry. |
| 4. Payments, ledger, payouts | Commission and rounding boundaries, server-calculated amount, invalid/duplicate/out-of-order callbacks, signature/verification failure, idempotent ledger posting, balanced journal invariant, cancellation/refund cases, dispute/release race, payout reservation/overdraw prevention, provider outage and daily reconciliation. Run provider sandbox contract tests. |
| 5. Reviews and moderation | Ineligible learner, wrong booking owner, duplicate review, edit-window boundary, status/takedown aggregate behavior, report deduplication, role-guarded action, audit completeness and privacy. |
| 6. Digital resources | Rights attestation and blocked file types, quarantine/malware failure, self-purchase rejection, last-unit concurrency, payment retry, entitlement ownership, expired/unauthorized URL, takedown/revocation, audit without file/URL leakage. |
| 7. Admin, launch, operations | Role/MFA and re-auth checks, dual-confirmed settings effective date, audit and export limits, backup restore, rollback/migration rehearsal, alert/runbook drills, accessibility and mobile/RTL E2E, approved low-value provider smoke/refund only after sign-off. |

Across phases, include unit, database integration, API contract, and browser E2E tests where appropriate. Use deterministic payment fakes for normal CI and provider sandbox contract tests for the adapter. Keep production smoke tests low-value and explicitly approved. Browser testing is especially useful for RTL, preserved login context, hosted checkout return behavior, and signed-download access; OpenAPI/Swagger is useful for API contract and authorization checks, but does not replace integration tests for financial transactions.

## 6. Documentation Alignment Matrix

| Document | Improvement to make |
|---|---|
| `cheaklist.md` | Keep as execution reference; add links to approved decisions, owners/evidence, and phase test reports. Ensure completed items have explicit acceptance evidence. |
| `prd.md` | Replace unresolved/legacy choices with approved pilot requirements; mark deferred items and trace Must criteria to checklist and tests. |
| `Architecture.md` | Align provider, currency, module contracts, data ownership, states, outbox, security boundaries, operations, and deployment gates. |
| `database.md` | Align SQL, enums, amount units, ledger/accounting, idempotency, privacy retention, and schema constraints to approved Phase 1 scope. |
| `Tech_Stack.md` | Record exact versions/tooling, package boundaries, test commands, and selected provider/local services; distinguish confirmed choices from alternatives. |
| `ui_ux.md` | Make Persian/RTL, digital-only scope, honest trust/payment copy, MVP navigation, accessibility, and actual API-supported states authoritative. |

## 7. Recommended Order of Work

1. Hold a short decision review for market/legal/provider approval, amount unit, commission, cancellation/refund, release, age/policies, resource scope, and review eligibility. Record owners and evidence.
2. Update the PRD, architecture, database, tech-stack, and UI/UX documents to match the approved checklist. Resolve state-machine and ledger design before migrations or gateway code.
3. Build repository foundations and CI; validate migration, seed, config, and staging isolation.
4. Implement auth, profiles, and approved university directory, then add that phase's tests and report.
5. Implement tutoring ads and search, then add that phase's tests and report.
6. Implement booking and notifications, then add that phase's tests and report.
7. Implement payments only after external approval and ledger/reconciliation tests; then implement reviews, digital resources, and admin/launch gates with phase-specific tests and reports.

Do not begin live payment, escrow-like custody, or payout implementation based solely on a provider name in the checklist. The next practical step is the decision review, followed by document alignment; there is no application code in the current workspace yet.

## 8. Completion Notes

- Reviewed all six documents in the supplied documentation folder.
- This deliverable is a documentation review only. No application code was changed, so implementation test cases and staging verification are not applicable to this task.
- Commit could not be created in the current workspace: it contains only the `documentation/` directory, no visible Git metadata, and the available PowerShell environment cannot resolve the `git` command.