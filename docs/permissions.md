# Authorization permissions

Protected API requests require an active, verified session and at least one
assigned role. `guest` means no authenticated account and is never stored in
`UserRole`. The API returns 401 for a missing/expired session or an account
without an assigned role; permission failures return 403. A wrong-role request
must never reach a service method, and the admin smoke test asserts that
support, moderator, finance-admin and super-admin routes return 401/403 rather
than 500 for callers without the required permission.

## Roles (least privilege)

| Role | Intended use |
|---|---|
| `user` | Learners and tutors. Only their own profile, ads, bookings, resources, reports and account data. |
| `moderator` | Content safety: review ads/resources/reviews/reports, suspend and reactivate abusive accounts with a reason, add internal notes. Cannot read finance, change settings, or assign roles. |
| `support` | User support: search/read user profiles, add internal notes, read reports. Cannot suspend, moderate content, view finance, or change settings. |
| `finance-admin` | Finance operations: read finance views, manage commission/finance settings (subject to a second approver), refunds, releases, payouts and capped finance exports. Cannot moderate content, read the audit trail, or assign roles. |
| `super-admin` | Platform administration: all moderator/finance permissions plus role assignment, audit browsing, full (capped) exports, and university management. |

Roles live in `Role`/`UserRole`. The authorization migration maps legacy
`admin` accounts to `super-admin`, other legacy roles to `user`, and moves
legacy `suspended` status into `User.status`. The seed grants the demo admin
`super-admin`, the demo tutor/learner accounts `user`, and creates dedicated
`moderator`, `support` and `finance-admin` demo accounts. New sign-ups receive
the `user` role. Only `super-admin` can assign or replace the elevated roles
(`moderator`, `support`, `finance-admin`, `super-admin`), and an administrator
cannot change their own role.

## Permission matrix

`Y` = allowed, `–` = denied.

| Action | Guest | User | Moderator | Support | Finance admin | Super-admin |
|---|---:|---:|---:|---:|---:|---:|
| Public sign-up, login, verification, reset | Y | Y | Y | Y | Y | Y |
| Own profile, ads, bookings, resources, reports, account data | – | Y | Y | Y | Y | Y |
| Search/read user records | – | – | Y | Y | – | Y |
| Add internal user notes | – | – | Y | Y | – | Y |
| Suspend/reactivate users | – | – | Y | – | – | Y |
| Moderate ads/resources/reviews | – | – | Y | – | – | Y |
| Read/resolve user reports | – | – | Y | read only | – | Y |
| Read versioned settings | – | – | – | – | Y | Y |
| Create/change settings | – | – | – | – | Y | Y |
| Approve/reject finance settings (second approver) | – | – | – | – | Y | Y |
| Read finance (transactions, ledger, reconciliation, disputes, refunds, payouts) | – | – | – | – | Y | Y |
| Refund/release and manage payouts | – | – | – | – | Y | Y |
| Finance CSV export (capped) | – | – | – | – | Y | Y |
| User/audit CSV export | – | – | – | – | – | Y |
| Browse immutable audit events | – | – | – | – | – | Y |
| Assign elevated roles | – | – | – | – | – | Y |
| Create courses/universities; suggestions/merge/aliases | – | – | – | – | – | Y |

Admin controller routes require explicit `PermissionGuard` metadata. The
corresponding service methods repeat the permission check so direct service
calls cannot bypass the controller. Course and university management services
also require the super-admin permission. User-scoped services derive the actor
from the session and perform ownership checks.

## Sensitive actions and re-authentication

MFA for production administrators is **out of scope for this course project**
and is not implemented. Instead, the following sensitive actions require a
password confirmation inside the current session within the last 15 minutes
(`RecentAuthGuard`):

- suspend or reactivate a user;
- change, approve or reject a versioned setting (including `checkout_paused`);
- refund a payment or release a held payment;
- approve, reject, start, complete or cancel a payout;
- change an elevated user role;
- run any CSV export.

A successful login sets `Session.reauthenticatedAt`, so an administrator who
just signed in can act immediately. After 15 minutes the client calls
`POST /api/v1/users/reauthenticate` with the account password; a successful
confirmation updates the marker and writes `auth.reauthenticate` to the audit
log. The API and UI both handle the 403 response by prompting for the password
once and retrying the action. Users must still enable MFA at the hosting/reverse
proxy layer before a real production launch; that operational step is
documented as not implemented here.

## Immutable audit events

`AuditService` appends rows to `AuditLog`; the Phase 13 migration adds a
database trigger that rejects `UPDATE` and `DELETE`, so history cannot be
rewritten by an administrator or an application bug. The following categories
are recorded:

| Category | Example actions |
|---|---|
| Login/session | `auth.login`, `auth.reauthenticate` |
| Sensitive data view | `admin.user.view`, `admin.user.notes.view`, `admin.audit.view`, `admin.finance.*.view` |
| Moderation | `moderation.ad.disable`, `moderation.report.resolve`, `moderation.report.dismiss`, `moderation.review.*` |
| Suspension | `admin.user.suspend`, `admin.user.activate` |
| Settings | `settings.create`, `settings.approve`, `settings.reject` |
| Financial action | `finance.refund`, `finance.release`, `finance.payout.*`, `finance.reconciliation.view` |
| Export | `admin.export.<type>` |
| Role change | `admin.role.change` |

Audit details are deliberately small and non-secret. Passwords, tokens, session
links, private file contents, full payout account data and provider secrets are
never written to the audit log.

Suspension sets `User.status = suspended`, revokes active sessions, and records
a `ModerationAction`; it does not delete the user, role assignments, financial
history, reports, or evidence. The session strategy also blocks
suspended/deleted users on protected requests. Reactivation changes the status
and appends another moderation action.

Account export and deletion require the current password; deletion anonymizes
login/profile fields, revokes sessions and tokens, and hides the user's
listings and authored reviews. Historical bookings, payment/ledger entries,
payout records, and dispute evidence remain attached to the anonymized account.
