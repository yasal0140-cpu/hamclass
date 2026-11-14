export type ResourceListingState =
  | 'draft'
  | 'published'
  | 'hidden'
  | 'rejected'
  | 'sold_out'
  | 'deleted';

export type ResourceListingActor = 'owner' | 'moderator' | 'super_admin' | 'system';

export type ResourceListingEvent =
  | 'publish'
  | 'unpublish'
  | 'hide'
  | 'reject'
  | 'restore'
  | 'delete'
  | 'sell_out'
  | 'restock';

type Rule = {
  from: ResourceListingState;
  event: ResourceListingEvent;
  actors: ResourceListingActor[];
  to: ResourceListingState;
  effects: string[];
};

/**
 * Pure state machine for digital resource listings (phase 12).
 *
 * draft ──publish(owner)──▶ published ──sell_out(system)──▶ sold_out
 *   ▲  ▲                        │  │                          │
 *   │  └──restore(mod)─── hidden ◀┘  └── hide/reject(mod)      └──restock(owner/system)──▶ published
 *   └────restore(mod)──── rejected                      (unpublish(owner) → draft)
 * draft/published/hidden/rejected ──delete(owner)──▶ deleted (terminal)
 */
const rules: Rule[] = [
  {
    from: 'draft',
    event: 'publish',
    actors: ['owner'],
    to: 'published',
    effects: ['require_clean_files', 'set_published_at', 'refresh_preview'],
  },
  {
    from: 'published',
    event: 'unpublish',
    actors: ['owner'],
    to: 'draft',
    effects: [],
  },
  {
    from: 'published',
    event: 'hide',
    actors: ['moderator', 'super_admin'],
    to: 'hidden',
    effects: ['require_reason', 'moderation_record', 'revoke_entitlements_if_required'],
  },
  {
    from: 'published',
    event: 'reject',
    actors: ['moderator', 'super_admin'],
    to: 'rejected',
    effects: ['require_reason', 'moderation_record', 'revoke_entitlements_if_required'],
  },
  {
    from: 'draft',
    event: 'reject',
    actors: ['moderator', 'super_admin'],
    to: 'rejected',
    effects: ['require_reason', 'moderation_record'],
  },
  {
    from: 'hidden',
    event: 'restore',
    actors: ['moderator', 'super_admin'],
    to: 'published',
    effects: ['moderation_record', 'revalidate_files'],
  },
  {
    from: 'rejected',
    event: 'restore',
    actors: ['moderator', 'super_admin'],
    to: 'draft',
    effects: ['moderation_record'],
  },
  {
    from: 'draft',
    event: 'delete',
    actors: ['owner'],
    to: 'deleted',
    effects: ['soft_delete'],
  },
  {
    from: 'published',
    event: 'delete',
    actors: ['owner'],
    to: 'deleted',
    effects: ['soft_delete'],
  },
  {
    from: 'hidden',
    event: 'delete',
    actors: ['owner'],
    to: 'deleted',
    effects: ['soft_delete'],
  },
  {
    from: 'rejected',
    event: 'delete',
    actors: ['owner'],
    to: 'deleted',
    effects: ['soft_delete'],
  },
  {
    from: 'published',
    event: 'sell_out',
    actors: ['system'],
    to: 'sold_out',
    effects: [],
  },
  {
    from: 'sold_out',
    event: 'restock',
    actors: ['owner', 'system'],
    to: 'published',
    effects: [],
  },
];

export type ResourceListingTransition = {
  state: ResourceListingState;
  effects: string[];
  idempotent: boolean;
};

export function transitionResourceListing(
  state: ResourceListingState,
  event: ResourceListingEvent,
  actor: ResourceListingActor,
): ResourceListingTransition {
  const repeated = rules.find(
    (rule) =>
      rule.to === state &&
      rule.event === event &&
      rule.actors.includes(actor) &&
      // Terminal and moderation-target states must not be re-entered silently.
      !['deleted'].includes(state),
  );
  if (repeated) {
    return { state, effects: [], idempotent: true };
  }
  const rule = rules.find(
    (candidate) =>
      candidate.from === state &&
      candidate.event === event &&
      candidate.actors.includes(actor),
  );
  if (!rule) {
    throw new Error(
      `Forbidden resource listing transition: ${state}/${event}/${actor}`,
    );
  }
  return { state: rule.to, effects: [...rule.effects], idempotent: false };
}
