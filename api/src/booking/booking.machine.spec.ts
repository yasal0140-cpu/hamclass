import {
  BookingActor,
  BookingEvent,
  BookingState,
  transitionBooking,
} from './booking.machine';

const states: BookingState[] = [
  'PENDING',
  'COUNTER_PROPOSED',
  'ACCEPTED',
  'PAYMENT_PENDING',
  'PAYMENT_SUBMITTED',
  'PAID',
  'COMPLETED',
  'CANCELLED',
  'DECLINED',
  'EXPIRED',
  'DISPUTED',
];
const events: BookingEvent[] = [
  'counter_propose',
  'accept',
  'payment_pending',
  'submit_payment',
  'reject_payment',
  'pay',
  'complete',
  'cancel',
  'decline',
  'expire',
  'dispute',
  'resolve_complete',
  'resolve_cancel',
];
const actors: BookingActor[] = [
  'learner',
  'tutor',
  'provider',
  'finance',
  'system',
  'moderator',
];
const rules: Array<{
  from: BookingState;
  event: BookingEvent;
  actor: BookingActor;
  to: BookingState;
}> = [
  {
    from: 'PENDING',
    event: 'counter_propose',
    actor: 'tutor',
    to: 'COUNTER_PROPOSED',
  },
  { from: 'PENDING', event: 'accept', actor: 'tutor', to: 'ACCEPTED' },
  { from: 'PENDING', event: 'cancel', actor: 'learner', to: 'CANCELLED' },
  { from: 'PENDING', event: 'cancel', actor: 'tutor', to: 'CANCELLED' },
  { from: 'PENDING', event: 'decline', actor: 'tutor', to: 'DECLINED' },
  { from: 'PENDING', event: 'expire', actor: 'system', to: 'EXPIRED' },
  {
    from: 'COUNTER_PROPOSED',
    event: 'accept',
    actor: 'learner',
    to: 'ACCEPTED',
  },
  {
    from: 'COUNTER_PROPOSED',
    event: 'cancel',
    actor: 'learner',
    to: 'CANCELLED',
  },
  {
    from: 'COUNTER_PROPOSED',
    event: 'cancel',
    actor: 'tutor',
    to: 'CANCELLED',
  },
  {
    from: 'COUNTER_PROPOSED',
    event: 'decline',
    actor: 'tutor',
    to: 'DECLINED',
  },
  { from: 'COUNTER_PROPOSED', event: 'expire', actor: 'system', to: 'EXPIRED' },
  {
    from: 'ACCEPTED',
    event: 'payment_pending',
    actor: 'learner',
    to: 'PAYMENT_PENDING',
  },
  {
    from: 'ACCEPTED',
    event: 'payment_pending',
    actor: 'system',
    to: 'PAYMENT_PENDING',
  },
  { from: 'ACCEPTED', event: 'cancel', actor: 'learner', to: 'CANCELLED' },
  { from: 'ACCEPTED', event: 'cancel', actor: 'tutor', to: 'CANCELLED' },
  {
    from: 'ACCEPTED',
    event: 'submit_payment',
    actor: 'learner',
    to: 'PAYMENT_SUBMITTED',
  },
  {
    from: 'PAYMENT_SUBMITTED',
    event: 'reject_payment',
    actor: 'finance',
    to: 'ACCEPTED',
  },
  {
    from: 'PAYMENT_SUBMITTED',
    event: 'pay',
    actor: 'finance',
    to: 'PAID',
  },
  {
    from: 'PAYMENT_SUBMITTED',
    event: 'pay',
    actor: 'system',
    to: 'PAID',
  },
  { from: 'PAYMENT_PENDING', event: 'pay', actor: 'provider', to: 'PAID' },
  { from: 'PAYMENT_PENDING', event: 'pay', actor: 'system', to: 'PAID' },
  {
    from: 'PAYMENT_PENDING',
    event: 'cancel',
    actor: 'learner',
    to: 'CANCELLED',
  },
  { from: 'PAYMENT_PENDING', event: 'cancel', actor: 'tutor', to: 'CANCELLED' },
  { from: 'PAYMENT_PENDING', event: 'expire', actor: 'system', to: 'EXPIRED' },
  { from: 'PAID', event: 'complete', actor: 'learner', to: 'COMPLETED' },
  { from: 'PAID', event: 'complete', actor: 'tutor', to: 'COMPLETED' },
  { from: 'PAID', event: 'complete', actor: 'system', to: 'COMPLETED' },
  { from: 'PAID', event: 'dispute', actor: 'learner', to: 'DISPUTED' },
  { from: 'PAID', event: 'dispute', actor: 'tutor', to: 'DISPUTED' },
  { from: 'PAID', event: 'cancel', actor: 'moderator', to: 'CANCELLED' },
  { from: 'PAID', event: 'cancel', actor: 'system', to: 'CANCELLED' },
  { from: 'COMPLETED', event: 'dispute', actor: 'learner', to: 'DISPUTED' },
  { from: 'COMPLETED', event: 'dispute', actor: 'tutor', to: 'DISPUTED' },
  {
    from: 'DISPUTED',
    event: 'resolve_complete',
    actor: 'moderator',
    to: 'COMPLETED',
  },
  {
    from: 'DISPUTED',
    event: 'resolve_cancel',
    actor: 'moderator',
    to: 'CANCELLED',
  },
];

describe('booking state machine', () => {
  it.each(rules)('allows $from --$event/$actor--> $to', (rule) => {
    expect(transitionBooking(rule.from, rule.event, rule.actor)).toMatchObject({
      state: rule.to,
      idempotent: false,
    });
  });

  it.each(rules)('treats repeated $event/$actor as idempotent', (rule) => {
    expect(transitionBooking(rule.to, rule.event, rule.actor)).toEqual({
      state: rule.to,
      effects: [],
      idempotent: true,
    });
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
            expect(() => transitionBooking(state, event, actor)).toThrow(
              /Forbidden booking transition/,
            );
          }
        }
      }
    }
  });
});
