# Runbook: suspected account takeover

## Trigger

A user reports unauthorized access, a support agent notices changed payout
details, or the audit trail shows logins/actions the user did not make.

## Contain immediately

1. Suspend the account through the audited admin path. Suspension revokes all
   active sessions and blocks protected requests. Record a reason.
2. If the account has finance permissions, notify the super-admin and
   finance-admin lead before doing anything else. Suspend the admin account and
   revoke its sessions.
3. Freeze pending payouts and do not approve new payouts from the account.
4. If the account changed a payout destination, treat it as a finance incident
   and preserve the old/new payout account metadata. Do not expose full account
   numbers in tickets.

## Investigate

1. Use `Admin → Audit` (super-admin) to review `auth.login`,
   `auth.reauthenticate`, settings, role changes, exports, refunds, payouts and
   sensitive data views around the incident window.
2. Note source IP/user-agent from the login audit (only the fields already
   stored; do not add new personal data to logs).
3. Identify what changed: password, email, profile, ads, resources, payout
   accounts, roles.
4. Verify the legitimate owner using
   [support-identity-check.md](support-identity-check.md). Use the contact
   channel already on file, not a new phone number supplied by the attacker.

## Recover

1. Reset the password and revoke all sessions. A password reset does not
   restore a suspended account; activate only after identity verification.
2. Revert unauthorized profile/payout changes through the normal audited paths.
3. Restore roles only after a super-admin review. Do not restore an elevated
   role without a second super-admin confirmation.
4. Review and, if necessary, reverse fraudulent refunds/payouts with finance.
5. Notify the user with the confirmed facts and next steps. Do not speculate.

## Escalation

Super-admin + legal counsel immediately for admin/finance accounts or money
movement. If the takeover exposed other users' data, treat it as a data breach
and follow the privacy incident process. Preserve audit evidence; never edit or
delete it.
