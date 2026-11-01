# Phase 1 — Discovery, Compliance, and Planning

Status: **In progress; not launch-ready.** This record separates implemented groundwork from evidence that must come from the product owner, pilot participants, counsel, payment provider, and operations.

## Evidence and decisions still required

| Checklist item | Current status | Required evidence / owner |
|---|---|---|
| University of Tehran pilot hypothesis, cohort, recruiting, incentives, owner, support hours | Not decided | Product owner to approve a measurable hypothesis, cohort size, channel, incentive budget, launch owner, and staffed support window. |
| Five tutor and five learner interviews | Not conducted | Research owner to record consented notes and anonymized findings; do not treat seed data as research. |
| Metric baselines and owners | Not decided | Product/analytics owner to define numerator, denominator, baseline, target, reporting cadence, and access for each metric. |
| Privacy-reviewed event schema/dashboard | Draft schema implemented; review and dashboard pending | Privacy/legal reviewer must approve purpose, lawful basis, event linkage, retention, access, and consent before collection. |
| Risk register and owned/estimated epics | Initial risk register below; ownership and estimates pending | Product/engineering/finance/legal owners to accept owners, impact/likelihood, estimate, PR/release/incident policies. |
| Entity, tax, merchant documents, provider approval | Not verified | Legal/finance owner to attach documentary approval; no live collection, holding, transfer, refund, or payout until approved. |
| KYC, suspicious activity, support verification | Not decided | Compliance/support owner to define responsibility, thresholds, escalation and identity checks. |
| Policy versions, consent, retention exceptions | Not decided | Legal/privacy owner to approve and publish policy versions, consent records, deletion and retention schedule. |

No interviews, legal determinations, gateway approvals, KYC controls, policy sign-offs, baselines, owners, or staging evidence are claimed in this implementation.

## User-provided status and proposed next actions

Status recorded 2026-11-01 from the product owner:

- The product is intended for Iranian universities, and the instruction is to continue Phase 1.
- Pilot hypothesis, cohort, recruitment, incentives, launch owner, and staffed support hours remain undecided.
- At least five tutor and five learner interviews have not yet been conducted.
- Metric owners, baselines, targets, and reporting cadence remain TBD.
- Privacy review and retention/deletion decisions have not yet been completed.
- No legal, tax, merchant, payment-provider, or KYC approval evidence was supplied. The Iran-university context identifies the market; it does not establish legal compliance or provider approval.
- The product owner asked for risk ownership to be drafted. The functional roles below are recommendations only; a person must be assigned and accept each role before the item is considered owned.

### Proposed functional ownership (not approved assignments)

| Workstream | Proposed accountable role | Immediate next action | Completion evidence |
|---|---|---|---|
| Pilot hypothesis, cohort, recruitment, and support | Product/pilot lead | Decide the hypothesis and stop/continue threshold; size and eligibility; recruitment channels and incentive budget; owner and staffed support hours. | Dated approval by the named pilot lead and an operational support plan. |
| Tutor and learner research | Research lead | Recruit and interview at least five tutors and five learners; obtain consent and summarize findings without personal data. | Interview count, consent process, anonymized themes, and resulting product decisions. |
| Metric definitions and baselines | Product analytics lead | Define owner, numerator, denominator, cohort, period, baseline, target, cadence, and access for each metric. | Approved metric specification and baseline source; do not treat provisional API counts as validated baselines. |
| Analytics privacy and retention | Privacy lead with qualified counsel | Review purposes, lawful basis, linkage, consent, access, retention, deletion exceptions, and dashboard audience before any event collection. | Written review, data inventory, approved retention schedule, and recorded decision. |
| Entity, tax, payment model, and provider | Finance lead with qualified Iran counsel and payment provider | Verify entity/merchant prerequisites and obtain written approval for collection, delayed settlement, refund, and payout flows. | Current documentary approvals and an agreed reconciliation/control procedure. |
| KYC and suspicious activity | Compliance lead with the provider | Assign verification responsibility; define thresholds, limits, escalation, support identity checks, and record handling. | Approved operating procedure and provider responsibility confirmation. |
| Policies and consent | Legal/policy owner with product | Review and publish applicable Terms, Privacy, Content, Refund/Dispute, Seller, and Copyright-Takedown policies; version and record acceptance. | Published versions, approval record, and tested consent records. |
| Content safety and copyright | Trust/safety lead with counsel | Define report intake, evidence preservation, takedown, appeal, and escalation procedures for prohibited content. | Published policy and rehearsed moderation/takedown workflow. |
| Delivery and incident controls | Engineering/operations lead | Estimate epics and define PR, release, incident, pause, backup, and reconciliation procedures with accountable operators. | Named owners, estimates, approved runbooks, and staging exercise results. |

These are role recommendations, not named owners, legal guidance, or evidence of acceptance. In particular, do not enable real-money flows or analytics event collection based only on this draft.

## Pilot hypothesis worksheet

Use this as a decision record, not as a pre-filled product claim:

- Hypothesis: `TBD — state the learner/tutor need and measurable outcome`
- Pilot cohort size and eligibility: `TBD`
- Recruitment channels and incentives: `TBD`
- Courses/aliases to validate: `TBD — confirm through interviews`
- Launch owner and support hours: `TBD`
- Stop/continue threshold and review date: `TBD`
- Approval and evidence link: `TBD`

## Initial risk register

| Risk | Existing mitigation / next action | Owner | Status |
|---|---|---|---|
| Payment custody, delayed release, refunds, payouts, legal/tax exposure | Obtain written provider and qualified legal approval; prohibit live financial operations until approved and reconciled. | Proposed: finance lead with qualified counsel; named owner/acceptance pending | Open |
| Fraud, account abuse, KYC gaps, suspicious activity | Define provider/platform responsibility, limits, escalation, and verified support workflow. | Proposed: compliance lead with provider; named owner/acceptance pending | Open |
| Copyright-infringing or illegal resource content | Restrict MVP to original/rights-cleared digital material; define reporting, evidence preservation, takedown SLA, and appeal. | Proposed: trust/safety lead with counsel; named owner/acceptance pending | Open |
| Privacy and retention misuse | Minimize event data; complete data inventory, lawful-purpose review, role access, retention/deletion exceptions, and consent review before telemetry is enabled. | Proposed: privacy lead with qualified counsel; named owner/acceptance pending | Open |
| Fake university identity / low trust | Require reviewed university IDs for ads; explain that names are not identity verification; validate trust expectations in interviews. | Proposed: product lead; named owner/acceptance pending | Open |
| Supply-demand imbalance and weak conversion | Recruit an initial tutor cohort and define measurable supply/demand gates only after research. | Proposed: product/growth lead; named owner/acceptance pending | Open |
| Provider outage or financial mismatch | Require idempotent verification and daily reconciliation before payouts; rehearse pause/escalation runbook in staging. | Proposed: engineering/finance leads; named owners/acceptance pending | Open |
| Support capacity and disputes | Set staffed support hours, cancellation/dispute procedure, queue ownership, and response SLAs before inviting users. | Proposed: support operations lead; named owner/acceptance pending | Open |

## Analytics event contract (draft; not approved for collection)

The shared Zod contract is in `packages/shared/src/analytics-events.ts`. It accepts a fixed event vocabulary, UTC timestamps, and a few bounded categorical dimensions. It rejects arbitrary fields including email, password, token, user ID, free-text search, session URL, and payment amount. The typed metric catalogue and safe aggregate-rate helper are in `packages/shared/src/analytics-metrics.ts`. These are definition/validation helpers only: no event ingestion, identity linkage, storage, dashboard UI, consent, or retention policy is enabled.

The fixed event names cover signup/verification/profile, ad publication and discovery, booking/payment/release/review, and resource listing/purchase/delivery. The initial schema intentionally has no user/session/ad identifier. Consequently it cannot reliably measure cross-event conversion (for example ad-view-to-request conversion) until privacy review approves an appropriate minimized linkage design. Do not bypass this limitation by adding identifiers ad hoc.

Draft metric definitions in `packages/shared/src/analytics-metrics.ts` (approve before use):

| Metric | Proposed calculation | Decision needed |
|---|---|---|
| Active tutoring ads | Daily count of published, visible ads | Define active-state semantics and date window. |
| Ad-view-to-request conversion | Eligible ad views followed by a request in the approved attribution window | Privacy-safe attribution and repeat-view denominator remain undecided. |
| Paid classes rated | Eligible paid/completed classes with a submitted review / eligible paid/completed classes | Define cohort and treatment of disputes/refunds. |
| Successful transactions | Provider-verified and non-reversed class/resource payments per calendar month | Define reversals, refunds, and resource pilot scope. |
| Ad-posting time | Time from authenticated start to successful publication | Define start, abandoned drafts, and privacy-safe aggregation. |

`calculateRate` validates safe non-negative integer counts, rejects numerator > denominator, returns `null` for a zero denominator, and does not impose a display-rounding policy. Metric baselines, targets, owners, cohort rules, and publication remain undecided.

### Provisional aggregate API preview

`GET /api/admin/metrics/pilot` is protected by both the JWT authentication guard and the admin-role guard. It returns aggregate-only values for active ads, current-month class payments in `held`/`released` status with and without a linked review, and all current-month payments in those statuses. The month is calculated in UTC and the response labels itself `provisional`. It does not expose row identifiers or personal/payment details; ad-view conversion and ad-posting time remain explicitly blocked with `null` values pending privacy review.

This endpoint is a code/test milestone, not an approved dashboard or dependable finance report. The current payment model does not independently reconcile provider events, historical daily snapshots are absent, and product owners still need to approve cohort definitions, baselines, targets, reporting cadence, and metric access. Do not use these numbers to trigger financial operations or claim business outcomes.

## Phase 1 test and debugging plan

Automated schema, metric, guard, and aggregate-preview tests are in `api/src/analytics/analytics-events.spec.ts`, `api/src/analytics/analytics-metrics.spec.ts`, `api/src/auth/admin.guard.spec.ts`, and `api/src/admin/admin.service.spec.ts`. Run:

```powershell
pnpm --filter api exec jest --runInBand src/analytics/analytics-events.spec.ts src/analytics/analytics-metrics.spec.ts src/auth/admin.guard.spec.ts src/admin/admin.service.spec.ts
pnpm --filter api test
pnpm --filter shared build
```

Expected cases:

1. A registered event with a valid UTC timestamp and allowed categorical dimension parses successfully.
2. Timestamps with offsets or local wall-clock time are rejected; callers must convert to UTC before validation.
3. Unknown event names and out-of-range dimension values are rejected.
4. Adding email, password, token, user/account ID, free-text query, payment amount, session URL, or any unrecognized key causes strict validation failure.
5. Verify metric IDs are unique, all five PRD metrics exist, and metrics requiring event linkage stay marked blocked.
6. Verify rate helper behavior for valid counts, zero denominators, fractional/negative/unsafe counts, and numerator greater than denominator.
7. Verify the pilot preview uses current-month UTC boundaries, emits aggregate values only, leaves privacy-dependent metrics blocked, and returns a null rate for an empty denominator.
8. Verify non-admin requests are rejected and database errors do not produce partial/success-shaped metrics.
9. Before any ingestion is added, obtain privacy review for purpose, identity/linkage model, consent, retention, deletion, role access, and dashboard aggregation. Validate the approved design with privacy counsel and the product owner; do not infer approval from unit tests.

For API metric failures, inspect the returned status/period and the Prisma count filters; do not log or return underlying payment records. For authorization failures, confirm the JWT strategy populated the request role and that both guards are active on the admin controller. For event validation failures, inspect the Zod issue path and event name, then compare the payload to the allowlisted schema. Never log the rejected payload because it may contain the sensitive field the schema is designed to block. Test results establish shape validation only; they do not prove lawful collection, anonymization, provider reconciliation, or production readiness.
