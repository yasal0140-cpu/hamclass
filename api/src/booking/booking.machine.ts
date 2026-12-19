export type BookingState =
  | 'PENDING'
  | 'COUNTER_PROPOSED'
  | 'ACCEPTED'
  | 'PAYMENT_PENDING'
  | 'PAYMENT_SUBMITTED'
  | 'PAID'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'DECLINED'
  | 'EXPIRED'
  | 'DISPUTED';

export type BookingActor =
  | 'learner'
  | 'tutor'
  | 'provider'
  | 'finance'
  | 'system'
  | 'moderator';
export type BookingEvent =
  | 'counter_propose'
  | 'accept'
  | 'payment_pending'
  | 'submit_payment'
  | 'reject_payment'
  | 'pay'
  | 'complete'
  | 'cancel'
  | 'decline'
  | 'expire'
  | 'dispute'
  | 'resolve_complete'
  | 'resolve_cancel';

type BookingRule = {
  from: BookingState;
  event: BookingEvent;
  actors: BookingActor[];
  to: BookingState;
  effects: string[];
};

export class BookingTransitionError extends Error {}

const rules: BookingRule[] = [
  {
    from: 'PENDING',
    event: 'counter_propose',
    actors: ['tutor'],
    to: 'COUNTER_PROPOSED',
    effects: ['record_counter_offer', 'notify_learner'],
  },
  {
    from: 'PENDING',
    event: 'accept',
    actors: ['tutor'],
    to: 'ACCEPTED',
    effects: ['reserve_slot', 'notify_learner'],
  },
  {
    from: 'PENDING',
    event: 'cancel',
    actors: ['learner', 'tutor'],
    to: 'CANCELLED',
    effects: ['release_slot'],
  },
  {
    from: 'PENDING',
    event: 'decline',
    actors: ['tutor'],
    to: 'DECLINED',
    effects: ['release_slot', 'notify_learner'],
  },
  {
    from: 'PENDING',
    event: 'expire',
    actors: ['system'],
    to: 'EXPIRED',
    effects: ['release_slot'],
  },
  {
    from: 'COUNTER_PROPOSED',
    event: 'accept',
    actors: ['learner'],
    to: 'ACCEPTED',
    effects: ['reserve_slot', 'notify_tutor'],
  },
  {
    from: 'COUNTER_PROPOSED',
    event: 'cancel',
    actors: ['learner', 'tutor'],
    to: 'CANCELLED',
    effects: ['release_slot'],
  },
  {
    from: 'COUNTER_PROPOSED',
    event: 'decline',
    actors: ['tutor'],
    to: 'DECLINED',
    effects: ['release_slot', 'notify_learner'],
  },
  {
    from: 'COUNTER_PROPOSED',
    event: 'expire',
    actors: ['system'],
    to: 'EXPIRED',
    effects: ['release_slot'],
  },
  {
    from: 'ACCEPTED',
    event: 'payment_pending',
    actors: ['learner', 'system'],
    to: 'PAYMENT_PENDING',
    effects: ['create_payment_attempt'],
  },
  {
    from: 'ACCEPTED',
    event: 'cancel',
    actors: ['learner', 'tutor'],
    to: 'CANCELLED',
    effects: ['release_slot'],
  },
  {
    from: 'ACCEPTED',
    event: 'submit_payment',
    actors: ['learner'],
    to: 'PAYMENT_SUBMITTED',
    effects: ['create_payment_attempt', 'notify_finance'],
  },
  {
    from: 'PAYMENT_SUBMITTED',
    event: 'reject_payment',
    actors: ['finance'],
    to: 'ACCEPTED',
    effects: ['cancel_payment'],
  },
  {
    from: 'PAYMENT_SUBMITTED',
    event: 'pay',
    actors: ['finance', 'system'],
    to: 'PAID',
    effects: ['post_payment_ledger', 'hold_funds'],
  },
  {
    from: 'PAYMENT_PENDING',
    event: 'pay',
    actors: ['provider', 'system'],
    to: 'PAID',
    effects: ['post_payment_ledger', 'hold_funds'],
  },
  {
    from: 'PAYMENT_PENDING',
    event: 'cancel',
    actors: ['learner', 'tutor'],
    to: 'CANCELLED',
    effects: ['cancel_payment', 'release_slot'],
  },
  {
    from: 'PAYMENT_PENDING',
    event: 'expire',
    actors: ['system'],
    to: 'EXPIRED',
    effects: ['cancel_payment', 'release_slot'],
  },
  {
    from: 'PAID',
    event: 'complete',
    actors: ['learner', 'tutor', 'system'],
    to: 'COMPLETED',
    effects: ['release_funds'],
  },
  {
    from: 'PAID',
    event: 'dispute',
    actors: ['learner', 'tutor'],
    to: 'DISPUTED',
    effects: ['hold_funds', 'open_report'],
  },
  {
    from: 'PAID',
    event: 'cancel',
    actors: ['moderator', 'system'],
    to: 'CANCELLED',
    effects: ['refund_payment', 'release_slot'],
  },
  {
    from: 'COMPLETED',
    event: 'dispute',
    actors: ['learner', 'tutor'],
    to: 'DISPUTED',
    effects: ['hold_funds', 'open_report'],
  },
  {
    from: 'DISPUTED',
    event: 'resolve_complete',
    actors: ['moderator'],
    to: 'COMPLETED',
    effects: ['release_funds', 'close_report'],
  },
  {
    from: 'DISPUTED',
    event: 'resolve_cancel',
    actors: ['moderator'],
    to: 'CANCELLED',
    effects: ['refund_payment', 'close_report'],
  },
];

export function bookingStateFromStatus(status: string): BookingState {
  const states: Record<string, BookingState> = {
    pending: 'PENDING',
    counter_proposed: 'COUNTER_PROPOSED',
    accepted: 'ACCEPTED',
    confirmed: 'ACCEPTED',
    payment_pending: 'PAYMENT_PENDING',
    payment_submitted: 'PAYMENT_SUBMITTED',
    paid: 'PAID',
    completed: 'COMPLETED',
    cancelled: 'CANCELLED',
    declined: 'DECLINED',
    expired: 'EXPIRED',
    disputed: 'DISPUTED',
  };
  const state = states[status.toLowerCase()];
  if (!state) throw new Error(`Unknown booking status: ${status}`);
  return state;
}

export function bookingStatusFromState(state: BookingState) {
  return state === 'ACCEPTED' ? 'confirmed' : state.toLowerCase();
}

export function transitionBooking(
  state: BookingState,
  event: BookingEvent,
  actor: BookingActor,
) {
  const repeated = rules.find(
    (rule) =>
      rule.to === state && rule.event === event && rule.actors.includes(actor),
  );
  if (repeated) {
    return { state, effects: [] as string[], idempotent: true };
  }

  const rule = rules.find(
    (candidate) =>
      candidate.from === state &&
      candidate.event === event &&
      candidate.actors.includes(actor),
  );
  if (!rule) {
    throw new BookingTransitionError(
      `Forbidden booking transition: ${state}/${event}/${actor}`,
    );
  }
  return { state: rule.to, effects: [...rule.effects], idempotent: false };
}
