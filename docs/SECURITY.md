# Security operations notes

This is a course-project baseline, not a production security program. These
notes record the controls the repository implements and the deployment steps
that still belong to the operator.

## Secret inventory

| Secret | Used for | Rotation impact |
| --- | --- | --- |
| `JWT_SECRET` | Session JWT signing and verification (minimum 32 random characters) | Rotating invalidates all existing sessions; users sign in again |
| `FIELD_ENCRYPTION_KEY` | AES-256-GCM encryption of payout account references (32-byte base64 or 64 hex chars) | Old payout references cannot be decrypted; rotate only with a re-encryption migration |
| `DATABASE_URL` | PostgreSQL credentials | Rotate the DB role password, then restart the API |
| `PAYMENT_WEBHOOK_SECRET` | `x-payment-webhook-secret` on payment callbacks | Update the provider and API together; missing configuration fails closed |
| `EMAIL_WEBHOOK_SECRET` | Bounce/complaint callback shared secret | Update the mail provider and API together |
| `EMAIL_UNSUBSCRIBE_SECRET` | HMAC for unsubscribe links (falls back to `JWT_SECRET`) | Existing unsubscribe links stop working; acceptable for a demo |
| `ANALYTICS_HASH_SALT` | HMAC of analytics actor ids | Old hashes no longer correlate; no user-visible impact |
| `S3_ACCESS_KEY_ID` / `S3_SECRET_ACCESS_KEY` | Private object storage | Rotate the access key and restart the API |
| `NEXTPAY_*` | Optional real gateway adapter (disabled by default) | Follow the provider's key-rotation procedure |

Rules:

- Keep secrets only in the deployment environment or a secret manager. Never
  commit `api/.env`, `web/.env.local` overrides, or provider keys.
- `api/.env.example` and the other `*.example` files contain development
  placeholders only.
- Run `pnpm scan:secrets` before every commit and in CI. It scans tracked files
  for private keys, cloud/provider token formats, and non-placeholder values in
  tracked environment files.
- If a secret was ever committed, rotate it. Deleting the line is not enough
  because Git history keeps it.
- CI/release pipelines should additionally run a history scanner
  (`gitleaks`/`trufflehog`) and an image scanner (for example Trivy) on the
  built API and web images. Those tools are not installed in this offline
  course environment.

## Log access

- The API request log stores only a request id, route, latency, and status. It
  does not log request bodies, cookies, authorization headers, passwords,
  tokens, or email content.
- Operational errors pass through the central sanitizer before storage or
  logging. Emails, URLs, bearer/JWT/hex tokens, secret-like key/value pairs,
  card numbers, and IBANs are redacted.
- Production log storage should be private, access-controlled, and retained on
  a short schedule. Do not expose the API log directory through the web server
  or object storage.
- The local `.dev-outbox.log` contains development email payloads (including
  verification tokens). Treat it as sensitive and never ship it with a build.

## Least-privilege deployment checklist

- Run the API with a database role that has only the DML privileges it needs;
  use a separate migration role for `prisma migrate deploy`.
- Keep object storage private. Resource files are served only through signed,
  short-lived download URLs; avatars are served through the API, not a public
  bucket.
- Inject secrets at runtime from a secret manager. Do not bake them into images,
  Compose files, or the repository.
- Run containers as a non-root user with a read-only root filesystem where the
  runtime permits it, and mount only the storage/log paths that need writes.
- Restrict PostgreSQL, Redis, and object-storage network access to the API
  subnet. Redis is optional and disabled by default.
- Keep TLS termination and `TRUST_PROXY=true` aligned, and set
  `ENFORCE_HTTPS=true` in production so plaintext requests redirect.
- Apply dependency and image updates through the release pipeline; this
  repository pins versions in `pnpm-lock.yaml` but does not schedule updates.

## Focused security review (Phase 15, 2026-12-14)

Scope: authentication/session handling, object-level authorization (IDOR),
upload/download paths, payment callbacks and buyer confirmation, refunds,
payout accounts/requests, and admin routes. This was a manual code review by
the project team, not a third-party penetration test.

Findings fixed in this review:

| Severity | Finding | Remediation |
| --- | --- | --- |
| High | A buyer could confirm any pending payment with an arbitrary `providerRef`, so a non-demo provider payment could be settled without its webhook. | Buyer confirmation is now restricted to the demo (`fake`) provider and must echo the `providerRef` issued when the payment was created. Real providers settle only through the shared-secret webhook. A browser-supplied `gatewayFee` is ignored; fees are trusted only from the authenticated callback. The web checkout sends the returned reference. |
| High | A payout-account owner could call the verification route and activate their own account, bypassing finance review. | `POST /payouts/accounts/:id/verify` now requires `FinanceAdminGuard` and the `payouts:manage` permission; owner self-verification is rejected. |
| High | A learner could refund a held class payment directly, bypassing the 24-hour/50% cancellation policy and the no-refund-after-start rule. | Buyer-initiated class refunds now enforce the same timing policy as booking cancellation: full refund before 24 hours, at most 50% inside 24 hours, and no direct refund after start (dispute path instead). Finance/system refunds remain available for resolutions. |
| Medium | `POST /bookings/expire-old` was available to any authenticated user and accepted malformed `hours` values. | The route now requires `AdminGuard` (super-admin) and validates `hours` as a whole number between 1 and 2160. |
| Medium | Ad edit accepted a free-form body; a client could poison `normalizedCourseTitle`, bypass the configured price bounds, or send malformed field types. | Added `UpdateAdDto` (owner-editable fields only), derive the normalized title server-side, and enforce the settings-based price policy in the service. |
| Low | Password-reset and email-verification failure logs included the account email address. | Logs now use an internal user id and never print the email. |

Accepted low risks and follow-ups:

- `POST /notifications` and `PATCH /resources/listings/:id` still use inline
  request-body types instead of DTO classes. Their services ignore unknown
  fields and enforce the important ownership/business rules, and the
  notification endpoint only creates a notification for the caller, so there
  is no privilege escalation. A future hardening pass should add DTOs for
  consistent type/length validation.
- The demo provider's buyer confirmation is self-attestation by design: there
  is no real money and no real provider verification. In production, a real
  provider must use the webhook path; buyer confirmation is rejected for
  non-`fake` payments.
- Rate limiting is in-process, and administrator MFA is not implemented. These
  remain deployment/product limitations documented in the README and
  `docs/RELIABILITY.md`.

## Incident response baseline

1. Disable the affected credential or provider key and rotate it.
2. Invalidate sessions (`JWT_SECRET`) if session integrity is in doubt.
3. Preserve sanitized audit/operational records; do not copy raw secrets or
   personal data into tickets.
4. Use the runbooks in `docs/runbooks/` for payment, account, moderation, and
   provider incidents.
5. Record the timeline, affected data, containment, and follow-up owner.
