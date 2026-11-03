"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const resource_order_machine_1 = require("./resource-order.machine");
const states = [
    'new',
    'pending',
    'paid',
    'completed',
    'cancelled',
];
const events = [
    'create',
    'pay',
    'complete',
    'cancel',
    'refund',
];
const actors = ['buyer', 'seller', 'provider', 'system'];
const rules = [
    { from: 'new', event: 'create', actor: 'buyer', to: 'pending' },
    { from: 'pending', event: 'pay', actor: 'provider', to: 'paid' },
    { from: 'pending', event: 'pay', actor: 'system', to: 'paid' },
    { from: 'pending', event: 'cancel', actor: 'buyer', to: 'cancelled' },
    { from: 'pending', event: 'cancel', actor: 'system', to: 'cancelled' },
    { from: 'paid', event: 'complete', actor: 'seller', to: 'completed' },
    { from: 'paid', event: 'complete', actor: 'system', to: 'completed' },
    { from: 'paid', event: 'refund', actor: 'system', to: 'cancelled' },
];
describe('resource-order state machine', () => {
    it.each(rules)('allows $from --$event/$actor--> $to', (rule) => {
        expect((0, resource_order_machine_1.transitionResourceOrder)(rule.from, rule.event, rule.actor)).toMatchObject({ state: rule.to, idempotent: false });
    });
    it.each(rules)('treats repeated $event/$actor as idempotent', (rule) => {
        expect((0, resource_order_machine_1.transitionResourceOrder)(rule.to, rule.event, rule.actor)).toMatchObject({ state: rule.to, effects: [], idempotent: true });
    });
    it('rejects every forbidden state, event, and actor combination', () => {
        for (const state of states) {
            for (const event of events) {
                for (const actor of actors) {
                    const allowed = rules.some((rule) => rule.from === state &&
                        rule.event === event &&
                        rule.actor === actor);
                    const repeated = rules.some((rule) => rule.to === state && rule.event === event && rule.actor === actor);
                    if (!allowed && !repeated) {
                        expect(() => (0, resource_order_machine_1.transitionResourceOrder)(state, event, actor)).toThrow(/Forbidden resource order transition/);
                    }
                }
            }
        }
    });
});
//# sourceMappingURL=resource-order.machine.spec.js.map