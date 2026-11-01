# Phase 1 — Discovery, Compliance, and Planning

Status: **Course-project scope only; no pilot or launch is planned.** Engineering groundwork and draft planning artifacts are documented. Participant research, business baselines, named operational owners, privacy/legal/provider/KYC evidence, and staging are outside the coursework scope and are not claimed.

## External evidence excluded from coursework scope

The table records evidence that would be needed only if the project later pursued a real pilot or live service. None is required for the current assignment; statuses below describe evidence not obtained and must not be interpreted as approvals.

| Checklist item | Current status | Required evidence / owner |
|---|---|---|
| University of Tehran pilot hypothesis, cohort, recruiting, incentives, owner, support hours | Draft hypothesis prepared; launch decisions not approved | Product owner to approve or revise the measurable hypothesis, cohort size, channel, incentive budget, launch owner, and staffed support window. |
| Five tutor and five learner interviews | Not conducted | Research owner to record consented notes and anonymized findings; do not treat seed data as research. |
| Metric baselines and owners | Not decided | Product/analytics owner to define numerator, denominator, baseline, target, reporting cadence, and access for each metric. |
| Privacy-reviewed event schema/dashboard | Draft schema implemented; review and dashboard pending | Privacy/legal reviewer must approve purpose, lawful basis, event linkage, retention, access, and consent before collection. |
| Risk register and owned/estimated epics | Draft likelihood/impact ratings, role owners, rough estimates, and delivery policy below; none accepted | Named product/engineering/finance/legal owners must validate ratings, accept ownership/estimates, and approve PR/release/incident policies. |
| Entity, tax, merchant documents, provider approval | Not verified | Legal/finance owner to attach documentary approval; no live collection, holding, transfer, refund, or payout until approved. |
| KYC, suspicious activity, support verification | Not decided | Compliance/support owner to define responsibility, thresholds, escalation and identity checks. |
| Policy versions, consent, retention exceptions | Not decided | Legal/privacy owner to approve and publish policy versions, consent records, deletion and retention schedule. |

No interviews, legal determinations, gateway approvals, KYC controls, policy sign-offs, baselines, owners, or staging evidence are claimed in this implementation.

## User-provided status and proposed next actions

Status recorded 2026-11-01 from the product owner:

- The product is intended for Iranian universities, and the instruction is to continue Phase 1.
- A draft pilot hypothesis is now recorded for review; cohort, recruitment, incentives, launch owner, staffed support hours, and approval remain undecided.
- At least five tutor and five learner interviews have not been conducted; they are out of scope for this classroom prototype and are not represented by seeded accounts.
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

## Proposed pilot hypothesis and decision record

**Course-project hypothesis:** A seeded tutor can publish a tutoring ad, a seeded learner can find it and submit a class request, and the same demo flow can reach its review step using mock payment states. This tests that the prototype's primary flow works; it does not validate learner demand or the PRD's market hypothesis.

The PRD proposes, but does not approve, these three-month targets: 200+ active tutoring ads, 5%+ ad-view-to-class-request conversion, 40%+ paid classes rated, 100+ successful transactions per month, and under three minutes average ad-posting time. These targets require review against interview findings and the actual pilot cohort. They are not baselines or commitments.

### Pilot decision record

- Hypothesis: Complete the seeded search → request → mock payment → review walkthrough without an application error.
- Pilot university: University of Tehran seed data.
- Cohort: two seeded demo accounts (one tutor and one learner); no external participants.
- Recruitment and incentives: none; this is a local classroom walkthrough.
- Course: seeded Calculus II listing.
- Owner and support: the student presenting the coursework runs the one-hour walkthrough during the class demonstration; no support outside the demo session.
- Stop/continue: stop and fix if the walkthrough cannot complete; otherwise use it as a software demonstration only.
- Review date: the course demonstration date, to be set by the course schedule.
- Acceptance: the local test/build and a walkthrough during the scheduled class demonstration; no market validation claimed.

### Interview protocol and anonymized capture

The ten-interview protocol below is retained as optional future research guidance. Interviews are out of scope for this local coursework demo and none are claimed. Explain the research purpose, request consent, allow participants to skip questions or stop, and do not collect credentials, payment details, or unnecessary identifiers if the protocol is ever used.

Ask each participant:

1. How do you currently find or offer tutoring for a specific university course? What is the last example?
2. Which course names, codes, aliases, and university terms do you actually use?
3. What makes a tutor/ad trustworthy enough to contact? What information is unsafe or unnecessary to publish?
4. What price range and availability expectations are realistic? Ask for context, not only a hypothetical maximum.
5. What would make you submit, accept, cancel, or decline a class request? How should late cancellation/no-show cases be handled?
6. What would prevent you from using a platform for discovery, booking, or payment?
7. (Tutors) How long does creating an ad take today, and which details are difficult to provide?
8. (Learners) What would make a search result relevant, and what information is needed before requesting a class?

Capture one anonymized row per interview: participant code, tutor/learner segment, consent recorded (yes/no; no consent details here), interview date, course aliases, current process, price/availability themes, trust/safety themes, cancellation expectations, blockers, and researcher confidence. Summarize themes only after the minimum sample; do not generalize ten convenience interviews as representative of all Iranian university students.

## Draft risk register

Ratings are initial planning estimates, not measured incident data or accepted risk. Likelihood and impact use 1 (low) to 5 (high); score is likelihood × impact. Re-score with the named risk owner before any pilot approval.

| Risk | L | I | Score | Mitigation / decision gate | Proposed owner role (unaccepted) | State |
|---|---:|---:|---:|---|---|---|
| Payment custody, delayed release, refunds, payouts, legal/tax exposure | 4 | 5 | 20 | No live money flows until qualified legal review and written provider approval cover the full flow; reconcile before payout. | Finance lead with qualified Iran counsel/provider | Open; launch blocker |
| Fraud, account abuse, KYC gaps, suspicious activity | 3 | 5 | 15 | Confirm provider/platform responsibility, limits, escalation, support identity checks, and evidence handling. | Compliance lead with provider | Open; launch blocker |
| Copyright-infringing or illegal resource content | 3 | 5 | 15 | Keep uploads disabled until rights, moderation, report/takedown, evidence, appeal, and escalation procedures are approved. | Trust/safety lead with counsel | Open; launch blocker for resources |
| Privacy, unlawful collection, or retention misuse | 3 | 5 | 15 | No analytics event ingestion until purpose, lawful basis, linkage, consent, access, retention, deletion exceptions, and dashboard audience are approved. | Privacy lead with qualified counsel | Open; telemetry blocker |
| Fake university identity / low trust | 3 | 3 | 9 | State directory membership is not identity verification; test trust expectations; retain university-ID validation for ads. | Product lead | Open; validate in research |
| Supply-demand imbalance and weak conversion | 4 | 4 | 16 | Recruit only after cohort/eligibility and supply-demand gates are approved; measure using validated definitions. | Product/growth lead | Open; pilot blocker |
| Provider outage or financial mismatch | 3 | 5 | 15 | Require idempotent verification, reconciliation, a checkout-pause procedure, and a staging rehearsal before payouts. | Engineering and finance leads | Open; launch blocker |
| Insufficient support capacity / mishandled disputes | 3 | 4 | 12 | Name staffed coverage, escalation owner, cancellation/dispute procedure, and response goals before inviting users. | Support operations lead | Open; pilot blocker |

### Draft epics, rough estimates, and delivery controls

Estimates are rough person-days for planning, exclude external review/provider lead time, and are not commitments. Product owner must assign named owners and re-estimate.

| Epic | Scope / exit evidence | Proposed owner role | Estimate |
|---|---|---|---:|
| DISC-01 Pilot charter | Approve hypothesis, cohort/eligibility, recruitment, incentive budget, launch owner, support hours, and stop/continue decision. | Product/pilot lead | 1–2 days |
| DISC-02 User research | Consent process, 10 interviews minimum, anonymized themes, validated course vocabulary and resulting decisions. | Research lead | 3–5 days, plus scheduling |
| DATA-01 Metric specification | Approve definitions, owner, cohort, source, target, reporting cadence, and access for all five metrics. | Product analytics lead | 2–3 days |
| PRIV-01 Analytics and retention review | Data inventory, purpose/linkage review, consent/access/retention decisions, written counsel/privacy sign-off. | Privacy lead with counsel | 3–5 internal days, external review excluded |
| PAY-01 Entity/provider/KYC approval | Entity/tax/merchant verification, payment-flow approval, KYC responsibility and escalation, evidence archive. | Finance/compliance leads | 2–4 internal days, external/provider lead time excluded |
| TRUST-01 Policy and content operations | Publish/version policies, consent capture requirements, copyright report/takedown and appeal flow, support procedures. | Legal/policy and trust/safety leads | 3–5 internal days, counsel review excluded |
| OPS-01 Readiness controls | PR/release gates, payment pause/reconciliation and incident procedures, named operators, staging rehearsal. | Engineering/operations lead | 2–4 days |

**Draft PR/release policy:** every change links to its checklist/PRD criterion; requires review from the responsible code owner, focused automated tests, full relevant CI, schema/migration review where applicable, no secrets in source, and documented rollback. Financial, privacy, authorization, or moderation changes require the corresponding functional reviewer. Staging acceptance and owner sign-off are required before production. No live-payment release without the written legal/provider gate above.

**Draft incident policy:** anyone can report an incident through the designated internal channel (channel/contacts TBD); the incident lead records time, impact, decisions, and actions without putting credentials or unnecessary personal/payment data in logs. For payment mismatch/provider outage, pause checkout and payouts, preserve redacted references, reconcile, and require finance/provider approval before resuming. For suspected privacy/security exposure, stop affected collection/access, preserve minimal evidence, restrict access, and notify the designated security/privacy/legal owners to assess applicable obligations. For illegal/copyright content, restrict access while preserving only approved evidence and follow the counsel-reviewed takedown/appeal procedure. Severity matrix, contact tree, notification obligations, and recovery targets require named-owner approval before launch.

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

## Phase 1 test, debugging, and evidence closure

Automated schema, metric, guard, aggregate-preview, and JWT-secret tests are in `api/src/analytics/analytics-events.spec.ts`, `api/src/analytics/analytics-metrics.spec.ts`, `api/src/auth/admin.guard.spec.ts`, `api/src/admin/admin.service.spec.ts`, `api/src/admin/admin.controller.spec.ts`, and `api/src/config/jwt-secret.spec.ts`. The API suite last passed **90 tests across 13 suites**. Run:

```powershell
pnpm --filter api exec jest --runInBand src/analytics/analytics-events.spec.ts src/analytics/analytics-metrics.spec.ts src/auth/admin.guard.spec.ts src/admin/admin.service.spec.ts src/admin/admin.controller.spec.ts src/config/jwt-secret.spec.ts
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
10. Complete and consent the ten interview records using anonymized participant codes; verify findings are summarized and product decisions link to evidence.
11. Verify named owners accept risk/epic ownership, ratings, estimates, support hours, and incident responsibilities in a dated approval record.
12. Attach legal/tax/provider/KYC approval evidence and policy versions; until then, keep financial operations and event collection disabled.

For API metric failures, inspect the returned status/period and the Prisma count filters; do not log or return underlying payment records. For authorization failures, confirm the JWT strategy populated the request role and that both guards are active on the admin controller. For event validation failures, inspect the Zod issue path and event name, then compare the payload to the allowlisted schema. Never log the rejected payload because it may contain the sensitive field the schema is designed to block. Test results establish shape validation only; they do not prove lawful collection, anonymization, provider reconciliation, or production readiness.

### Phase 1 exit gate

For this course project, Phase 1 is complete when the in-scope engineering artifacts and automated tests pass and external evidence requirements are explicitly scoped out. No pilot, participant research, business baselines, legal/privacy review, provider approval, KYC, staging, or launch approval is asserted. Reopen these gates only if the project scope changes to a real pilot or service.
