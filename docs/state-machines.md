# State machines

The pure machine modules under `api/src` are the source of truth for allowed
transitions, actors, and side-effect names. Existing service paths use the
machines when creating orders and payouts and when accepting/completing/
cancelling bookings or processing payments. Side effects for transitions that
do not yet have service endpoints are specified here but are not executed.
A repeated event by an allowed actor that already reached its target state is
an idempotent no-op; every other unlisted state/event/actor combination is
rejected.

The current booking table uses lowercase status values and `confirmed` for the
machine's `ACCEPTED` state. The payment table's `held`, `released`, and
`refunded` statuses correspond to successful, released, and refunded payment
attempt states.

## Booking

| From | Event | Actor | To | Side effects |
|---|---|---|---|---|
| PENDING | counter_propose | tutor | COUNTER_PROPOSED | record counter offer; notify learner |
| PENDING | accept | tutor | ACCEPTED | reserve slot; notify learner |
| PENDING | cancel | learner, tutor | CANCELLED | release slot |
| PENDING | decline | tutor | DECLINED | release slot; notify learner |
| PENDING | expire | system | EXPIRED | release slot |
| COUNTER_PROPOSED | accept | learner | ACCEPTED | reserve slot; notify tutor |
| COUNTER_PROPOSED | cancel | learner, tutor | CANCELLED | release slot |
| COUNTER_PROPOSED | decline | tutor | DECLINED | release slot; notify learner |
| COUNTER_PROPOSED | expire | system | EXPIRED | release slot |
| ACCEPTED | payment_pending | learner, system | PAYMENT_PENDING | create payment attempt |
| ACCEPTED | cancel | learner, tutor | CANCELLED | release slot |
| PAYMENT_PENDING | pay | provider, system | PAID | post payment ledger; hold funds |
| PAYMENT_PENDING | cancel | learner, tutor | CANCELLED | cancel payment; release slot |
| PAYMENT_PENDING | expire | system | EXPIRED | cancel payment; release slot |
| PAID | complete | learner, tutor, system | COMPLETED | release funds |
| PAID | dispute | learner, tutor | DISPUTED | hold funds; open report |
| PAID | cancel | moderator, system | CANCELLED | refund payment; release slot |
| COMPLETED | dispute | learner, tutor | DISPUTED | hold funds; open report |
| DISPUTED | resolve_complete | moderator | COMPLETED | release funds; close report |
| DISPUTED | resolve_cancel | moderator | CANCELLED | refund payment; close report |

`DECLINED`, `EXPIRED`, and `CANCELLED` are terminal. `DISPUTED` can only be
resolved by a moderator.

## Payment attempt

| From | Event | Actor | To | Side effects |
|---|---|---|---|---|
| new | start | buyer, system | pending | create provider attempt |
| pending | pay | provider, system | held | post payment ledger; hold funds |
| pending | fail | provider, system | failed | record failure |
| pending | cancel | buyer, provider, system | cancelled | cancel provider attempt |
| held | release | tutor, finance, system | released | move tutor balance to withdrawable |
| held | refund | buyer, finance, system | refunded | post reversal ledger |

`released`, `refunded`, `failed`, and `cancelled` are terminal.

## Payout request

| From | Event | Actor | To | Side effects |
|---|---|---|---|---|
| new | reserve | tutor | pending | reserve withdrawable balance |
| pending | approve | finance | approved | record approval |
| pending | reject | finance | rejected | return reserved balance |
| pending | cancel | tutor | cancelled | return reserved balance |
| approved | start | finance, system | processing | submit payout |
| processing | pay | finance, system | paid | record provider reference |

`paid`, `rejected`, and `cancelled` are terminal.

## Resource order

| From | Event | Actor | To | Side effects |
|---|---|---|---|---|
| new | create | buyer | pending | reserve stock; store snapshots |
| pending | pay | provider, system | paid | post payment ledger; grant entitlement |
| pending | cancel | buyer, system | cancelled | restore stock |
| paid | complete | seller, system | completed | settle seller balance |
| paid | refund | system | cancelled | reverse ledger; revoke entitlement |

`completed` and `cancelled` are terminal.
