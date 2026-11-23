# Runbook: refund, release or payout failure

## Trigger

A buyer refund, a tutor release, or a payout request fails, gets stuck, or the
provider reports a different result from the platform.

## Guardrails

- Refunds and releases require `payouts:manage` and a password confirmation
  within 15 minutes. Both are audited (`finance.refund`, `finance.release`).
- Payout state changes require the payout state machine. Never set a payout to
  `completed` without a provider reference.
- Never edit or delete ledger entries to make a state look correct.

## Refund failure

1. Open the payment and confirm its current status. A payment already
   `refunded` is not refunded twice.
2. Check the provider result:
   - provider rejected → fix the reason (invalid account, amount, provider
     outage) and retry once with the same idempotency intent;
   - provider accepted but platform shows pending → verify the provider
     reference and let the idempotent callback/retry path complete;
   - provider says already refunded → reconcile rather than retrying.
3. Refunds reverse the original ledger postings. If the provider confirms the
   refund but the ledger is incomplete, stop and escalate; do not manually edit
   the payment status.
4. For a resource purchase, confirm the entitlement and future download URLs
   are revoked when the refund is completed.

## Release failure

1. Confirm the payment is `held` (not already `released`/`refunded`) and the
   booking is in a releasable state.
2. Re-run the release through the audited endpoint. Release is idempotent; a
   second call must not double-credit the tutor.
3. If the ledger posting failed, the transaction should have rolled back. Check
   that no partial posting exists, then retry. If a partial posting exists,
   escalate to finance.

## Payout failure

1. Check the payout status and provider reference. Payout transitions are:
   requested → approved/rejected → processing → completed/failed/cancelled.
2. On failure, move the request to the correct failure state and return the
   reserved funds through the documented cancellation path. Do not leave funds
   reserved indefinitely.
3. Never retry a completed payout. A retry needs a new payout request.
4. Record the provider error code (not the raw secret payload), payout id and
   amount in the incident notes.

## Evidence and escalation

Audit events, the payout/refund state history and the ledger transaction are the
evidence. Escalate any duplicate credit, missing reversal or payout to the wrong
account to the finance-admin lead and super-admin immediately. If the provider
is down, use [provider-outage.md](provider-outage.md) and consider pausing
checkout.
