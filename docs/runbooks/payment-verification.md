# Runbook: verify a payment or callback

## Trigger

A learner says a payment succeeded, a provider reports a settlement that is not
visible in the platform, or an operator needs to confirm the state of a single
payment before release or refund.

## Immediate checks

1. Sign in as finance-admin or super-admin. Do not use a shared account.
2. Open `Admin → Finance → Transactions` and copy the payment id, provider,
   provider reference, amount, status and timestamps. These are the only values
   needed; do not copy payout account data.
3. Check `Admin → Finance → Ledger` for the matching ledger transaction. A
   successful class/resource payment must have balanced entries (debits =
   credits) and must be linked to the payment.
4. Verify the browser return alone. A redirect to the return URL is **not**
   proof of payment. Only a server-verified callback may move a payment to
   `held`/`paid`.
5. Compare the provider reference and amount with the provider's own dashboard
   or settlement file. Treat a mismatch as a variance and follow
   [reconciliation-variance.md](reconciliation-variance.md).
6. For a resource payment, confirm the order, entitlement and stock decrement
   all reference the same payment and happened once.

## Recovery

- If the provider confirms success but the platform is still `pending`, check
  `PaymentCallback` for a stored callback and the idempotency key. Replayed
  callbacks are safe; do not insert a second callback by hand.
- If the platform shows `held` and the provider confirms settlement, no money
  action is needed. Release follows the normal booking/release path.
- If the provider says the payment failed, leave the platform state unchanged
  and let the learner retry with a new idempotency key. Never edit a payment row
  directly to force success.
- If the amounts disagree, stop and escalate. Do not "fix" the ledger by
  editing or deleting entries; post a documented adjusting entry if finance
  approves it.

## Evidence and escalation

Record the payment id, provider reference (not the full provider payload), the
observed ledger totals, and the operator's conclusion. Every finance view and
action already writes an audit event. Escalate a suspected double charge or
missing settlement to the on-call finance-admin lead and super-admin
immediately (SEV-1 if money is lost).
