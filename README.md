# University Tutoring Course Project

This repository contains a small educational tutoring-platform demo.

## Assumptions

- This is a local university course project, not a production service; payments are mock-only and no real money, provider credentials, KYC, legal review, or staging deployment are in scope.
- Users self-confirm that they are at least 18 when registering; the confirmation is stored with the account.
- The project policy page is informational coursework, not legal advice or legally approved policy.
- Accounts created before age confirmation was added can sign in only to record the confirmation at `POST /api/users/confirm-age`; all other authenticated API routes remain unavailable until then.
- Newly created demo resource listings start with stock 1 because the current create form has no stock field.
- Coursework acceptance uses local tests, builds, and code review; CI, staging proof, external owner sign-offs, and production runbooks are outside scope.
- The Phase 1 “pilot” is a one-hour local classroom walkthrough with the seeded tutor and learner accounts; it has no external recruitment, incentive budget, or support outside the demo session.
