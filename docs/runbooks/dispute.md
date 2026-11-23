# Runbook: dispute

## Trigger

A buyer or seller disputes a charge, a resource delivery, a cancellation, or a
payout. Disputes enter through the report flow and are visible to finance as
high-severity, fraud or copyright reports.

## Immediate safety

1. Do not delete the review, resource, listing, messages or payment evidence.
2. If the dispute involves a resource, preserve the listing metadata, order,
   entitlement and download audit events. Do not copy or redistribute the file
   unless legal explicitly requires it.
3. If fraud or account takeover is suspected, follow
   [account-takeover.md](account-takeover.md) and suspend the account.
4. Freeze any related payout if funds may need to be returned.

## Investigation

1. Assign one owner (support for communication, finance for money, moderator
   for content). Record the assignment in the report resolution note.
2. Gather: report id, order/payment id, amount, delivery/download timestamps,
   listing state, prior refunds, and the parties' statements.
3. Check the ledger and provider settlement for the payment.
4. Decide:
   - **Refund:** use the audited refund endpoint; revoke resource entitlements
     when the dispute is upheld.
   - **Release:** if delivery is proven, release the held funds normally.
   - **Partial:** document the split and obtain a second finance approval.
   - **No action:** dismiss the report with a clear reason.
5. Communicate the outcome to both parties without exposing personal data,
   internal notes, or the other party's private information.

## Resolution record

Resolve or dismiss the report through the admin console so the moderation
action and audit event are written. Keep messages factual and short. Do not
promise provider timelines that are unknown.

## Escalation

Unresolved high-value disputes, legal threats, or suspected fraud go to the
finance-admin lead, super-admin and legal counsel. A dispute involving illegal
content also follows [illegal-resource.md](illegal-resource.md).
