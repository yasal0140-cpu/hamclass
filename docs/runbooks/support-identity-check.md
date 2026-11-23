# Runbook: support identity check

## When to use

Before changing a user's password/email, reactivating a suspended account,
discussing payment or booking details, restoring an admin role, or acting on an
account-takeover report.

Support agents can read profiles and add internal notes. They cannot suspend,
change roles, view finance, or change settings.

## Allowed verification methods

Use the strongest available method and record which one was used (never record
the secret itself):

1. **Existing contact channel** — reply to the email address already on the
   account or call the phone number already on file. Do not use a new number or
   address supplied by the caller.
2. **Account possession** — ask the user to sign in and read back a non-secret
   profile detail (username, university, last booking date). Do not ask for a
   password, session cookie, verification token, or full payment data.
3. **Recent payment proof** — last four digits of a provider reference or the
   non-sensitive booking id, not card numbers or full provider payloads.
4. **Elevated case** — for admin/finance accounts or high-value payouts, a
   super-admin must approve the identity decision before recovery.

## Steps

1. Create a support ticket with the request and the account username.
2. Verify identity through one of the methods above.
3. Add an internal note: `Identity verified via <method> on <date>; ticket
   <id>`. Do not put ID documents, passwords or full payment data in the note.
4. If verification fails, do not reveal whether the account exists, do not
   reset anything, and escalate to the support lead.
5. For account takeover, follow
   [account-takeover.md](account-takeover.md) instead of a normal reset.

## Prohibited

- Asking for a password, one-time code, session cookie or API token.
- Accepting a screenshot of an email as sole proof without checking the
  existing contact channel.
- Changing account data on the basis of a social-media message alone.
- Recording identity documents or secrets in notes, audit details or chat.

## Escalation

Support lead for failed/ambiguous verification; super-admin for admin/finance
accounts, payout changes, legal requests or suspected impersonation.
