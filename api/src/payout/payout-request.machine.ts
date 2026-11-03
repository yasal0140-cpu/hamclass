export type PayoutState =
  | 'new'
  | 'pending'
  | 'approved'
  | 'processing'
  | 'paid'
  | 'rejected'
  | 'cancelled';
export type PayoutActor = 'tutor' | 'finance' | 'system';
export type PayoutEvent =
  'reserve' | 'approve' | 'start' | 'pay' | 'reject' | 'cancel';

type Rule = {
  from: PayoutState;
  event: PayoutEvent;
  actors: PayoutActor[];
  to: PayoutState;
  effects: string[];
};

const rules: Rule[] = [
  {
    from: 'new',
    event: 'reserve',
    actors: ['tutor'],
    to: 'pending',
    effects: ['reserve_withdrawable_balance'],
  },
  {
    from: 'pending',
    event: 'approve',
    actors: ['finance'],
    to: 'approved',
    effects: ['record_approval'],
  },
  {
    from: 'pending',
    event: 'reject',
    actors: ['finance'],
    to: 'rejected',
    effects: ['return_reserved_balance'],
  },
  {
    from: 'pending',
    event: 'cancel',
    actors: ['tutor'],
    to: 'cancelled',
    effects: ['return_reserved_balance'],
  },
  {
    from: 'approved',
    event: 'start',
    actors: ['finance', 'system'],
    to: 'processing',
    effects: ['submit_payout'],
  },
  {
    from: 'processing',
    event: 'pay',
    actors: ['finance', 'system'],
    to: 'paid',
    effects: ['record_provider_reference'],
  },
];

export function transitionPayoutRequest(
  state: PayoutState,
  event: PayoutEvent,
  actor: PayoutActor,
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
    throw new Error(`Forbidden payout transition: ${state}/${event}/${actor}`);
  }
  return { state: rule.to, effects: [...rule.effects], idempotent: false };
}
