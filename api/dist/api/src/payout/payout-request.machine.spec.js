"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const payout_request_machine_1 = require("./payout-request.machine");
const states = [
    'new',
    'pending',
    'approved',
    'processing',
    'paid',
    'rejected',
    'cancelled',
];
const events = [
    'reserve',
    'approve',
    'start',
    'pay',
    'reject',
    'cancel',
];
const actors = ['tutor', 'finance', 'system'];
const rules = [
    { from: 'new', event: 'reserve', actor: 'tutor', to: 'pending' },
    { from: 'pending', event: 'approve', actor: 'finance', to: 'approved' },
    { from: 'pending', event: 'reject', actor: 'finance', to: 'rejected' },
    { from: 'pending', event: 'cancel', actor: 'tutor', to: 'cancelled' },
    { from: 'approved', event: 'start', actor: 'finance', to: 'processing' },
    { from: 'approved', event: 'start', actor: 'system', to: 'processing' },
    { from: 'processing', event: 'pay', actor: 'finance', to: 'paid' },
    { from: 'processing', event: 'pay', actor: 'system', to: 'paid' },
];
describe('payout-request state machine', () => {
    it.each(rules)('allows $from --$event/$actor--> $to', (rule) => {
        expect((0, payout_request_machine_1.transitionPayoutRequest)(rule.from, rule.event, rule.actor)).toMatchObject({ state: rule.to, idempotent: false });
    });
    it.each(rules)('treats repeated $event/$actor as idempotent', (rule) => {
        expect((0, payout_request_machine_1.transitionPayoutRequest)(rule.to, rule.event, rule.actor)).toMatchObject({ state: rule.to, effects: [], idempotent: true });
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
                        expect(() => (0, payout_request_machine_1.transitionPayoutRequest)(state, event, actor)).toThrow(/Forbidden payout transition/);
                    }
                }
            }
        }
    });
});
//# sourceMappingURL=payout-request.machine.spec.js.map