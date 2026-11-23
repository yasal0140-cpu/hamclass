# Runbook: payment provider outage

## Trigger

Payment creation or callback verification fails broadly, the provider status
page reports an outage, or timeouts/5xx responses rise above the normal rate.

## Immediate action

1. Confirm the outage is provider-wide, not a single payment. Check the
   provider status page and the platform's provider-error rate.
2. Decide whether to pause checkout. If payments may be captured but not
   confirmed, pause new checkouts immediately:
   - Super-admin opens `Admin → Settings → توقف فروش` and sets
     `checkout_paused=true`.
   - Confirm the effective value and that the change was audited.
   - Do not use direct database writes.
3. Keep browsing, search, ads and existing bookings available. Only new payment
   creation should return 503.
4. Do not start payouts or refunds while the provider is unavailable unless the
   provider explicitly accepts them; queue or hold them instead.
5. Communicate a short status message to support: new checkouts are paused,
   existing paid bookings are unaffected, and no one should retry repeatedly.

## During the outage

- Watch for delayed callbacks. When the provider recovers, callbacks must still
  be idempotent; follow
  [duplicate-delayed-callback.md](duplicate-delayed-callback.md).
- Preserve pending payments. Do not mark them failed solely because the
  provider is down; use the payment-expiry policy after recovery.
- If funds may have been captured without confirmation, record the affected
  provider references and reconcile first.

## Recovery

1. Verify a small number of real callbacks and ledger postings after the
   provider says it is healthy.
2. Set `checkout_paused=false` and confirm the effective value.
3. Run reconciliation for the outage window.
4. Process queued refunds/payouts one at a time, watching for provider errors.
5. Write a short incident note with start/end time, affected payments, and any
   money still unresolved.

## Escalation

Super-admin owns the checkout pause. Finance-admin lead owns money recovery.
Open a provider support ticket using the account owner; never paste provider
secrets. Escalate to SEV-1 if funds are captured without a matching ledger
entry or if the outage lasts beyond the business threshold.
