import {
  ResourceOrderActor,
  ResourceOrderEvent,
  ResourceOrderState,
  transitionResourceOrder,
} from './resource-order.machine';

const states: ResourceOrderState[] = [
  'new',
  'pending',
  'paid',
  'completed',
  'cancelled',
];
const events: ResourceOrderEvent[] = [
  'create',
  'pay',
  'complete',
  'cancel',
  'refund',
];
const actors: ResourceOrderActor[] = ['buyer', 'seller', 'provider', 'system'];
const rules: Array<{
  from: ResourceOrderState;
  event: ResourceOrderEvent;
  actor: ResourceOrderActor;
  to: ResourceOrderState;
}> = [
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
    expect(
      transitionResourceOrder(rule.from, rule.event, rule.actor),
    ).toMatchObject({ state: rule.to, idempotent: false });
  });

  it.each(rules)('treats repeated $event/$actor as idempotent', (rule) => {
    expect(
      transitionResourceOrder(rule.to, rule.event, rule.actor),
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
            expect(() => transitionResourceOrder(state, event, actor)).toThrow(
              /Forbidden resource order transition/,
            );
          }
        }
      }
    }
  });
});
