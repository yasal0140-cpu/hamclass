# Runbook: reconciliation variance

## Trigger

`Admin → Finance → Reconciliation` reports a non-zero variance for a day, the
provider settlement file total differs from the ledger, or a payment cannot be
matched to a ledger posting.

## Understand the current metric

The built-in reconciliation view is a mock: it compares mock provider
transaction totals with the `provider_clearing` ledger postings for a UTC day.
A non-zero variance means the two sources disagree, not necessarily that money
is missing. The response includes the date, both totals, the variance and a
note that production must import the provider settlement file first.

## Triage

1. Sign in as finance-admin and open reconciliation for the affected date
   (UTC). Repeat once with the provider's own date definition if the provider
   uses a local timezone.
2. Export the capped payment list if needed, then match provider references to
   payment ids. Do not export payout account details.
3. Classify the cause:
   - callback not processed yet (delayed) → follow
     [duplicate-delayed-callback.md](duplicate-delayed-callback.md);
   - provider fee/rounding difference → document and adjust policy;
   - missing/duplicate ledger posting → finance incident;
   - refund or payout posted outside the day → check the effective timestamp;
   - provider settlement not yet imported → mock limitation, not a platform bug.
4. Verify each ledger transaction balances and references the expected
   payment/refund/payout.

## Correction

- Never `UPDATE` or `DELETE` ledger entries or audit rows.
- Post a new, documented adjusting transaction with a reason and the incident
  id. The correction must be auditable and signed off by a second finance-admin
  or super-admin.
- If the provider has not settled, do not create a balancing entry just to make
  the view green. Leave the variance open and escalate.

## Evidence and escalation

Record the date, provider total, ledger total, variance, matched/unmatched
counts, and the decision. Escalate an unexplained variance above the finance
threshold to the finance-admin lead and super-admin (SEV-1 if customer funds are
at risk). The on-call finance-admin owns follow-up; the super-admin owns
communication and any checkout pause.
