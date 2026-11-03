# Authorization permissions

Protected API requests require an active, verified session and at least one
assigned role. `guest` means no authenticated account and is never stored in
`UserRole`. The API returns 401 for a missing/expired session or an account
without an assigned role; permission failures return 403.

| Action | Guest | User | Moderator | Finance admin | Super-admin |
|---|---:|---:|---:|---:|---:|
| Public sign-up, login, verification, reset | Yes | Yes | Yes | Yes | Yes |
| Own profile, ads, bookings, resources, reports, account data | No | Yes | Yes | Yes | Yes |
| Read user records | No | No | Yes | No | Yes |
| Read moderation reports | No | No | Yes | No | Yes |
| Suspend/reactivate users | No | No | Yes | No | Yes |
| Moderate ads | No | No | Yes | No | Yes |
| Read bookings and payments; view metrics | No | No | No | Yes | Yes |
| Change commission settings | No | No | No | Yes | Yes |
| Create courses/universities; review university suggestions | No | No | No | No | Yes |

Admin controller routes require explicit `PermissionGuard` metadata. The
corresponding `AdminService` methods repeat the permission check so direct
service calls cannot bypass the controller. Course and university management
services also require the super-admin permission. User-scoped services derive
the actor from the session and perform ownership checks. Account export and
deletion require the current password; deletion anonymizes login/profile fields,
revokes sessions and tokens, and hides the user's listings and authored reviews.
Historical bookings, payment/ledger entries, payout records, and dispute
evidence remain attached to the anonymized account.

Roles live in `Role`/`UserRole`. The authorization migration maps legacy
`admin` accounts to `super-admin`, other legacy roles to `user`, and moves
legacy `suspended` status into `User.status`. The seed grants the demo admin
`super-admin` and demo learner/tutor accounts `user`. New sign-ups receive the
`user` role. Role changes are intentionally limited to migration/seed work for
this course project.

Suspension sets `User.status = suspended`, revokes active sessions, and records
a `ModerationAction`; it does not delete the user, role assignments, financial
history, reports, or evidence. The session strategy also blocks
suspended/deleted users on protected requests. Reactivation changes the status
and appends another moderation action.
