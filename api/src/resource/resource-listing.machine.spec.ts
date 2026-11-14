import {
  ResourceListingActor,
  ResourceListingEvent,
  ResourceListingState,
  transitionResourceListing,
} from './resource-listing.machine';

const states: ResourceListingState[] = [
  'draft',
  'published',
  'hidden',
  'rejected',
  'sold_out',
  'deleted',
];
const events: ResourceListingEvent[] = [
  'publish',
  'unpublish',
  'hide',
  'reject',
  'restore',
  'delete',
  'sell_out',
  'restock',
];
const actors: ResourceListingActor[] = ['owner', 'moderator', 'super_admin', 'system'];

describe('resource listing state machine', () => {
  it('allows every documented transition with its declared actors and effects', () => {
    const expectations: {
      from: ResourceListingState;
      event: ResourceListingEvent;
      actors: ResourceListingActor[];
      to: ResourceListingState;
      effects: string[];
    }[] = [
      { from: 'draft', event: 'publish', actors: ['owner'], to: 'published', effects: ['require_clean_files', 'set_published_at', 'refresh_preview'] },
      { from: 'published', event: 'unpublish', actors: ['owner'], to: 'draft', effects: [] },
      { from: 'published', event: 'hide', actors: ['moderator', 'super_admin'], to: 'hidden', effects: ['require_reason', 'moderation_record', 'revoke_entitlements_if_required'] },
      { from: 'published', event: 'reject', actors: ['moderator', 'super_admin'], to: 'rejected', effects: ['require_reason', 'moderation_record', 'revoke_entitlements_if_required'] },
      { from: 'draft', event: 'reject', actors: ['moderator', 'super_admin'], to: 'rejected', effects: ['require_reason', 'moderation_record'] },
      { from: 'hidden', event: 'restore', actors: ['moderator', 'super_admin'], to: 'published', effects: ['moderation_record', 'revalidate_files'] },
      { from: 'rejected', event: 'restore', actors: ['moderator', 'super_admin'], to: 'draft', effects: ['moderation_record'] },
      { from: 'draft', event: 'delete', actors: ['owner'], to: 'deleted', effects: ['soft_delete'] },
      { from: 'published', event: 'delete', actors: ['owner'], to: 'deleted', effects: ['soft_delete'] },
      { from: 'hidden', event: 'delete', actors: ['owner'], to: 'deleted', effects: ['soft_delete'] },
      { from: 'rejected', event: 'delete', actors: ['owner'], to: 'deleted', effects: ['soft_delete'] },
      { from: 'published', event: 'sell_out', actors: ['system'], to: 'sold_out', effects: [] },
      { from: 'sold_out', event: 'restock', actors: ['owner', 'system'], to: 'published', effects: [] },
    ];

    for (const expectation of expectations) {
      for (const actor of expectation.actors) {
        expect(transitionResourceListing(expectation.from, expectation.event, actor)).toEqual({
          state: expectation.to,
          effects: expectation.effects,
          idempotent: false,
        });
      }
    }
  });

  it('forbids every other state/event/actor combination', () => {
    for (const state of states) {
      for (const event of events) {
        for (const actor of actors) {
          const allowed = transitionSucceeds(state, event, actor);
          if (!allowed) {
            expect(() => transitionResourceListing(state, event, actor)).toThrow(
              'Forbidden resource listing transition',
            );
          }
        }
      }
    }
  });

  it('treats deletion as terminal', () => {
    for (const event of events) {
      for (const actor of actors) {
        expect(() => transitionResourceListing('deleted', event, actor)).toThrow(
          'Forbidden resource listing transition',
        );
      }
    }
  });

  it('treats a repeated non-terminal transition as idempotent', () => {
    expect(transitionResourceListing('draft', 'publish', 'owner')).toMatchObject({
      state: 'published',
      idempotent: false,
    });
    expect(transitionResourceListing('published', 'publish', 'owner')).toMatchObject({
      state: 'published',
      idempotent: true,
      effects: [],
    });
  });
});

function transitionSucceeds(
  state: ResourceListingState,
  event: ResourceListingEvent,
  actor: ResourceListingActor,
): boolean {
  try {
    transitionResourceListing(state, event, actor);
    return true;
  } catch {
    return false;
  }
}
