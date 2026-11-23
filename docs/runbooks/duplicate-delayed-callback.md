# Runbook: duplicate or delayed provider callback

## Trigger

The provider sends the same callback more than once, sends a callback hours
after the checkout window, or the platform shows two notifications for one
provider reference.

## Invariants

- `PaymentCallback` has an idempotency key and the payment confirmation path is
  safe to replay.
- A payment may be confirmed only once; stock, commission and ledger postings
  must not be duplicated.
- A delayed callback must never resurrect a cancelled/expired attempt or
  overwrite a refund/release decision.

## Duplicate callback

1. Find the callback by provider reference and idempotency key in the payment
   records. Do not create a manual callback.
2. Confirm the payment has one confirmation ledger transaction. If the second
   callback returned success without creating another transaction, this is the
   expected idempotent behaviour.
3. Verify the booking/order, entitlement and stock moved exactly once.
4. If a duplicate posting exists, stop. Do not delete rows. Escalate to finance
   and super-admin, preserve the evidence, and follow
   [reconciliation-variance.md](reconciliation-variance.md).

## Delayed callback

1. Compare the callback timestamp with the payment attempt and booking
   timestamps.
2. If the booking/order is still awaiting payment and the payment row is
   `pending`, the normal callback path may still apply. Let the service process
   it; do not confirm it manually.
3. If the attempt was cancelled, expired, refunded or released, do **not**
   change the state. Record the late callback in the incident notes and ask the
   provider to reconcile the settlement.
4. If funds were actually captured for a late/cancelled attempt, treat it as a
   finance incident: verify the provider settlement, then refund through the
   audited finance refund path once the provider confirms the capture.

## Evidence and escalation

Keep the callback idempotency key, provider reference, received time, payment
id and observed state transitions. Never store the raw callback payload if it
contains card or secret data. Escalate repeated duplicates or any duplicate
ledger posting to the finance-admin lead and super-admin (SEV-1 if the ledger is
unbalanced).
