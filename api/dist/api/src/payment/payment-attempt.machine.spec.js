"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const payment_attempt_machine_1 = require("./payment-attempt.machine");
const states = [
    'new',
    'pending',
    'held',
    'released',
    'refunded',
    'failed',
    'cancelled',
];
const events = [
    'start',
    'pay',
    'fail',
    'cancel',
    'release',
    'refund',
];
const actors = [
    'buyer',
    'provider',
    'tutor',
    'finance',
    'system',
];
const rules = [
    { from: 'new', event: 'start', actor: 'buyer', to: 'pending' },
    { from: 'new', event: 'start', actor: 'system', to: 'pending' },
    { from: 'pending', event: 'pay', actor: 'provider', to: 'held' },
    { from: 'pending', event: 'pay', actor: 'system', to: 'held' },
    { from: 'pending', event: 'fail', actor: 'provider', to: 'failed' },
    { from: 'pending', event: 'fail', actor: 'system', to: 'failed' },
    { from: 'pending', event: 'cancel', actor: 'buyer', to: 'cancelled' },
    { from: 'pending', event: 'cancel', actor: 'provider', to: 'cancelled' },
    { from: 'pending', event: 'cancel', actor: 'system', to: 'cancelled' },
    { from: 'held', event: 'release', actor: 'tutor', to: 'released' },
    { from: 'held', event: 'release', actor: 'finance', to: 'released' },
    { from: 'held', event: 'release', actor: 'system', to: 'released' },
    { from: 'held', event: 'refund', actor: 'buyer', to: 'refunded' },
    { from: 'held', event: 'refund', actor: 'finance', to: 'refunded' },
    { from: 'held', event: 'refund', actor: 'system', to: 'refunded' },
];
describe('payment-attempt state machine', () => {
    it.each(rules)('allows $from --$event/$actor--> $to', (rule) => {
        expect((0, payment_attempt_machine_1.transitionPaymentAttempt)(rule.from, rule.event, rule.actor)).toMatchObject({ state: rule.to, idempotent: false });
    });
    it.each(rules)('treats repeated $event/$actor as idempotent', (rule) => {
        expect((0, payment_attempt_machine_1.transitionPaymentAttempt)(rule.to, rule.event, rule.actor)).toMatchObject({ state: rule.to, effects: [], idempotent: true });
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
                        expect(() => (0, payment_attempt_machine_1.transitionPaymentAttempt)(state, event, actor)).toThrow(/Forbidden payment transition/);
                    }
                }
            }
        }
    });
});
//# sourceMappingURL=payment-attempt.machine.spec.js.map