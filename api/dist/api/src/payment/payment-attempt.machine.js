"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.transitionPaymentAttempt = transitionPaymentAttempt;
const rules = [
    {
        from: 'new',
        event: 'start',
        actors: ['buyer', 'system'],
        to: 'pending',
        effects: ['create_provider_attempt'],
    },
    {
        from: 'pending',
        event: 'pay',
        actors: ['provider', 'system'],
        to: 'held',
        effects: ['post_payment_ledger', 'hold_funds'],
    },
    {
        from: 'pending',
        event: 'fail',
        actors: ['provider', 'system'],
        to: 'failed',
        effects: ['record_failure'],
    },
    {
        from: 'pending',
        event: 'cancel',
        actors: ['buyer', 'provider', 'system'],
        to: 'cancelled',
        effects: ['cancel_provider_attempt'],
    },
    {
        from: 'held',
        event: 'release',
        actors: ['tutor', 'finance', 'system'],
        to: 'released',
        effects: ['move_tutor_balance_to_withdrawable'],
    },
    {
        from: 'held',
        event: 'refund',
        actors: ['buyer', 'finance', 'system'],
        to: 'refunded',
        effects: ['post_reversal_ledger'],
    },
];
function transitionPaymentAttempt(state, event, actor) {
    const repeated = rules.find((rule) => rule.to === state && rule.event === event && rule.actors.includes(actor));
    if (repeated) {
        return { state, effects: [], idempotent: true };
    }
    const rule = rules.find((candidate) => candidate.from === state &&
        candidate.event === event &&
        candidate.actors.includes(actor));
    if (!rule) {
        throw new Error(`Forbidden payment transition: ${state}/${event}/${actor}`);
    }
    return { state: rule.to, effects: [...rule.effects], idempotent: false };
}
//# sourceMappingURL=payment-attempt.machine.js.map