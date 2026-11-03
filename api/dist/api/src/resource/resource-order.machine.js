"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.transitionResourceOrder = transitionResourceOrder;
const rules = [
    {
        from: 'new',
        event: 'create',
        actors: ['buyer'],
        to: 'pending',
        effects: ['reserve_stock', 'store_snapshots'],
    },
    {
        from: 'pending',
        event: 'pay',
        actors: ['provider', 'system'],
        to: 'paid',
        effects: ['post_payment_ledger', 'grant_entitlement'],
    },
    {
        from: 'pending',
        event: 'cancel',
        actors: ['buyer', 'system'],
        to: 'cancelled',
        effects: ['restore_stock'],
    },
    {
        from: 'paid',
        event: 'complete',
        actors: ['seller', 'system'],
        to: 'completed',
        effects: ['settle_seller_balance'],
    },
    {
        from: 'paid',
        event: 'refund',
        actors: ['system'],
        to: 'cancelled',
        effects: ['reverse_ledger', 'revoke_entitlement'],
    },
];
function transitionResourceOrder(state, event, actor) {
    const repeated = rules.find((rule) => rule.to === state && rule.event === event && rule.actors.includes(actor));
    if (repeated) {
        return { state, effects: [], idempotent: true };
    }
    const rule = rules.find((candidate) => candidate.from === state &&
        candidate.event === event &&
        candidate.actors.includes(actor));
    if (!rule) {
        throw new Error(`Forbidden resource order transition: ${state}/${event}/${actor}`);
    }
    return { state: rule.to, effects: [...rule.effects], idempotent: false };
}
//# sourceMappingURL=resource-order.machine.js.map