export type PaymentAttemptState =
  'new' | 'pending' | 'held' | 'released' | 'refunded' | 'failed' | 'cancelled';

export type PaymentAttemptActor =
  'buyer' | 'provider' | 'tutor' | 'seller' | 'finance' | 'system';
export type PaymentAttemptEvent =
  'start' | 'pay' | 'fail' | 'cancel' | 'release' | 'refund';

type Rule = {
  from: PaymentAttemptState;
  event: PaymentAttemptEvent;
  actors: PaymentAttemptActor[];
  to: PaymentAttemptState;
  effects: string[];
};

const rules: Rule[] = [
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
    actors: ['tutor', 'seller', 'finance', 'system'],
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

export function transitionPaymentAttempt(
  state: PaymentAttemptState,
  event: PaymentAttemptEvent,
  actor: PaymentAttemptActor,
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
    throw new Error(`Forbidden payment transition: ${state}/${event}/${actor}`);
  }
  return { state: rule.to, effects: [...rule.effects], idempotent: false };
}
