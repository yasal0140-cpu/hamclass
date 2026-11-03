import {
  validateTransition,
  getAllowedTransitions,
  isOwnerAction,
  isModeratorAction,
  AD_STATES,
  NEXT_ACTION_HINT,
  type AdStatus,
  type AdAction,
} from './ad-state-machine';

describe('Ad state machine', () => {
  describe('AD_STATES', () => {
    it('lists all six ad states', () => {
      expect(AD_STATES).toEqual([
        'draft',
        'published',
        'paused',
        'hidden',
        'rejected',
        'deleted',
      ]);
    });
  });

  describe('getAllowedTransitions', () => {
    it('returns publish for draft', () => {
      expect(getAllowedTransitions('draft')).toContain('publish');
      expect(getAllowedTransitions('draft')).toContain('soft-delete');
    });

    it('returns pause and soft-delete for published', () => {
      expect(getAllowedTransitions('published')).toContain('pause');
      expect(getAllowedTransitions('published')).toContain('soft-delete');
      expect(getAllowedTransitions('published')).not.toContain('publish');
    });

    it('returns resume, hide, reject, soft-delete for paused', () => {
      expect(getAllowedTransitions('paused')).toContain('resume');
      expect(getAllowedTransitions('paused')).toContain('hide');
      expect(getAllowedTransitions('paused')).toContain('reject');
      expect(getAllowedTransitions('paused')).toContain('soft-delete');
    });

    it('returns restore for hidden', () => {
      expect(getAllowedTransitions('hidden')).toContain('restore');
      expect(getAllowedTransitions('hidden')).not.toContain('hide');
    });

    it('returns restore for rejected', () => {
      expect(getAllowedTransitions('rejected')).toContain('restore');
    });

    it('returns no transitions for deleted', () => {
      expect(getAllowedTransitions('deleted')).toEqual([]);
    });
  });

  describe('validateTransition', () => {
    it('allows owner to publish a draft', () => {
      const result = validateTransition('draft', 'publish', ['user']);
      expect(result.to).toBe('published');
      expect(result.action).toBe('publish');
    });

    it('allows owner to pause a published ad', () => {
      const result = validateTransition('published', 'pause', ['user']);
      expect(result.to).toBe('paused');
    });

    it('allows owner to resume a paused ad', () => {
      const result = validateTransition('paused', 'resume', ['user']);
      expect(result.to).toBe('published');
    });

    it('allows moderator to hide a published ad', () => {
      const result = validateTransition('published', 'hide', ['moderator']);
      expect(result.to).toBe('hidden');
    });

    it('allows moderator to reject a paused ad', () => {
      const result = validateTransition('paused', 'reject', ['moderator']);
      expect(result.to).toBe('rejected');
    });

    it('allows moderator to restore a hidden ad', () => {
      const result = validateTransition('hidden', 'restore', ['moderator']);
      expect(result.to).toBe('published');
    });

    it('allows moderator to restore a rejected ad', () => {
      const result = validateTransition('rejected', 'restore', ['moderator']);
      expect(result.to).toBe('published');
    });

    it('allows super-admin to hide', () => {
      const result = validateTransition('published', 'hide', ['super-admin']);
      expect(result.to).toBe('hidden');
    });

    it('rejects publishing a non-draft ad', () => {
      expect(() => validateTransition('published', 'publish', ['user'])).toThrow(
        'Cannot publish an ad in published state',
      );
    });

    it('rejects pausing a non-published ad', () => {
      expect(() => validateTransition('draft', 'pause', ['user'])).toThrow(
        'Cannot pause an ad in draft state',
      );
    });

    it('rejects resuming a non-paused ad', () => {
      expect(() => validateTransition('draft', 'resume', ['user'])).toThrow(
        'Cannot resume an ad in draft state',
      );
    });

    it('rejects hiding from draft', () => {
      expect(() => validateTransition('draft', 'hide', ['moderator'])).toThrow(
        'Cannot hide an ad in draft state',
      );
    });

    it('rejects rejecting from draft', () => {
      expect(() => validateTransition('draft', 'reject', ['moderator'])).toThrow(
        'Cannot reject an ad in draft state',
      );
    });

    it('rejects restoring from draft', () => {
      expect(() => validateTransition('draft', 'restore', ['moderator'])).toThrow(
        'Cannot restore an ad in draft state',
      );
    });

    it('rejects transitions on deleted ads', () => {
      expect(() => validateTransition('deleted', 'publish', ['user'])).toThrow(
        'Cannot publish an ad in deleted state',
      );
    });

    it('rejects non-owner from owner actions', () => {
      expect(() =>
        validateTransition('draft', 'publish', ['guest']),
      ).toThrow('You are not allowed to publish ads');
    });

    it('rejects non-moderator from moderator actions', () => {
      expect(() =>
        validateTransition('published', 'hide', ['user']),
      ).toThrow('You are not allowed to hide ads');
    });

    it('allows finance-admin to publish (assigned role)', () => {
      const result = validateTransition('draft', 'publish', ['finance-admin']);
      expect(result.to).toBe('published');
    });
  });

  describe('isOwnerAction', () => {
    it('returns true for owner actions', () => {
      expect(isOwnerAction('publish')).toBe(true);
      expect(isOwnerAction('pause')).toBe(true);
      expect(isOwnerAction('resume')).toBe(true);
      expect(isOwnerAction('soft-delete')).toBe(true);
    });

    it('returns false for moderator actions', () => {
      expect(isOwnerAction('hide')).toBe(false);
      expect(isOwnerAction('reject')).toBe(false);
      expect(isOwnerAction('restore')).toBe(false);
    });
  });

  describe('isModeratorAction', () => {
    it('returns true for moderator actions', () => {
      expect(isModeratorAction('hide')).toBe(true);
      expect(isModeratorAction('reject')).toBe(true);
      expect(isModeratorAction('restore')).toBe(true);
    });

    it('returns false for owner actions', () => {
      expect(isModeratorAction('publish')).toBe(false);
      expect(isModeratorAction('pause')).toBe(false);
      expect(isModeratorAction('resume')).toBe(false);
      expect(isModeratorAction('soft-delete')).toBe(false);
    });
  });

  describe('NEXT_ACTION_HINT', () => {
    it('provides a hint for every state', () => {
      for (const status of AD_STATES) {
        expect(NEXT_ACTION_HINT[status]).toBeDefined();
        expect(typeof NEXT_ACTION_HINT[status]).toBe('string');
        expect(NEXT_ACTION_HINT[status].length).toBeGreaterThan(0);
      }
    });
  });
});
