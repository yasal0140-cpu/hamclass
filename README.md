# University Tutoring Course Project

This repository contains a small educational tutoring-platform demo.

## Assumptions

- The source checklist is `documentation/cheaklist.md` because no root `CHECKLIST.md` exists; this task maps PHASE 0/1 to checklist sections 0/1. Pilot research, business baselines, approvals, and operational evidence are outside this course-project scope.
- This is a local university course project, not a production service; payments are mock-only and no real money, provider credentials, KYC, legal review, or staging deployment are in scope.
- Users self-confirm that they are at least 18 when registering; the confirmation is stored with the account.
- The project policy page is informational coursework, not legal advice or legally approved policy.
- Accounts created before age confirmation was added can sign in only to record the confirmation at `POST /api/users/confirm-age`; all other authenticated API routes remain unavailable until then.
- Newly created demo resource listings start with stock 1 because the current create form has no stock field.
- Coursework acceptance uses local tests, builds, and code review; CI, staging proof, external owner sign-offs, and production runbooks are outside scope.
- No pilot or external recruitment is planned; any local demo using seeded accounts is a software walkthrough, not research or demand validation.
- No real tutor/learner interviews are conducted for this coursework; seeded accounts and automated tests are not research evidence.
