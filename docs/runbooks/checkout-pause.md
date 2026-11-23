# Runbook: safe checkout pause

## Purpose

Stop new payments immediately during a provider outage, fraud wave, pricing
incident, or reconciliation alarm, while keeping browsing, search, ads, and
existing paid bookings available.

## Control

The versioned setting `checkout_paused` is the only supported switch.

- `true` → `PaymentService.createPayment` throws HTTP 503 before contacting the
  provider. No new payment row or provider request is created.
- `false` → new checkouts resume.
- Public reads (`GET /ads`, search, listings) are unaffected.
- Each change creates a new `SettingVersion`, is audited, and requires recent
  password confirmation.
- This is an emergency control, so it is intentionally not a finance setting
  requiring a second approver. A super-admin can set it alone; a second person
  should verify the effective state and the audit event.

## Procedure

1. Announce the incident and the reason in the incident channel.
2. Sign in as super-admin and confirm the password prompt is recent (login
   within 15 minutes or complete re-authentication).
3. Open `Admin → Settings`, choose `checkout_paused`, set `true`, and save.
4. Verify `GET /api/v1/admin/settings/effective` reports `checkout_paused=true`.
5. Verify public browsing still returns 200 and a new checkout returns 503.
6. Record the change id, actor, timestamp and reason in the incident notes.
7. When safe, set `checkout_paused=false`, verify the effective value, and
   confirm a test checkout path can reach the provider again.

## Failure modes

- If the API returns 403 "Recent password confirmation required", complete
  `POST /api/v1/users/reauthenticate` and retry once.
- If the setting change is not visible, refresh the effective view and check
  `Admin → Audit` for `settings.create`. Do not edit the database directly.
- If the setting service/database is unavailable, stop checkout at the reverse
  proxy/provider level and escalate to the super-admin; record the manual action
  and restore the normal control after recovery.

## Evidence

`settings.create` audit event, setting version id, effective value before/after,
and the incident id. Never include payment secrets or user personal data.
