import {
  PaymentAttemptActor,
  PaymentAttemptEvent,
  PaymentAttemptState,
  transitionPaymentAttempt,
} from './payment-attempt.machine';

const states: PaymentAttemptState[] = [
  'new',
  'pending',
  'held',
  'released',
  'refunded',
  'failed',
  'cancelled',
];
const events: PaymentAttemptEvent[] = [
  'start',
  'pay',
  'fail',
  'cancel',
  'release',
  'refund',
];
const actors: PaymentAttemptActor[] = [
  'buyer',
  'provider',
  'tutor',
  'finance',
  'system',
];
const rules: Array<{
  from: PaymentAttemptState;
  event: PaymentAttemptEvent;
  actor: PaymentAttemptActor;
  to: PaymentAttemptState;
}> = [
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
    expect(
      transitionPaymentAttempt(rule.from, rule.event, rule.actor),
    ).toMatchObject({ state: rule.to, idempotent: false });
  });

  it.each(rules)('treats repeated $event/$actor as idempotent', (rule) => {
    expect(
      transitionPaymentAttempt(rule.to, rule.event, rule.actor),
    ).toMatchObject({ state: rule.to, effects: [], idempotent: true });
  });

  it('rejects every forbidden state, event, and actor combination', () => {
    for (const state of states) {
      for (const event of events) {
        for (const actor of actors) {
          const allowed = rules.some(
            (rule) =>
              rule.from === state &&
              rule.event === event &&
              rule.actor === actor,
          );
          const repeated = rules.some(
            (rule) =>
              rule.to === state && rule.event === event && rule.actor === actor,
          );
          if (!allowed && !repeated) {
            expect(() => transitionPaymentAttempt(state, event, actor)).toThrow(
              /Forbidden payment transition/,
            );
          }
        }
      }
    }
  });
});
