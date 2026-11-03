import { ForbiddenException, BadRequestException } from '@nestjs/common';

export type AdStatus = 'draft' | 'published' | 'paused' | 'hidden' | 'rejected' | 'deleted';

export type AdAction =
  | 'publish'
  | 'pause'
  | 'resume'
  | 'hide'
  | 'reject'
  | 'restore'
  | 'soft-delete';

type Transition = {
  from: AdStatus[];
  to: AdStatus;
  allowedRoles: string[];
};

const TRANSITIONS: Record<AdAction, Transition> = {
  publish: {
    from: ['draft'],
    to: 'published',
    allowedRoles: ['user', 'moderator', 'finance-admin', 'super-admin'],
  },
  pause: {
    from: ['published'],
    to: 'paused',
    allowedRoles: ['user', 'moderator', 'finance-admin', 'super-admin'],
  },
  resume: {
    from: ['paused'],
    to: 'published',
    allowedRoles: ['user', 'moderator', 'finance-admin', 'super-admin'],
  },
  hide: {
    from: ['published', 'paused'],
    to: 'hidden',
    allowedRoles: ['moderator', 'super-admin'],
  },
  reject: {
    from: ['published', 'paused'],
    to: 'rejected',
    allowedRoles: ['moderator', 'super-admin'],
  },
  restore: {
    from: ['hidden', 'rejected'],
    to: 'published',
    allowedRoles: ['moderator', 'super-admin'],
  },
  'soft-delete': {
    from: ['draft', 'published', 'paused', 'hidden', 'rejected'],
    to: 'deleted',
    allowedRoles: ['user', 'moderator', 'finance-admin', 'super-admin'],
  },
};

export function getAllowedTransitions(status: AdStatus): AdAction[] {
  return Object.entries(TRANSITIONS).filter(
    ([, transition]) => transition.from.includes(status),
  ).map(([action]) => action as AdAction);
}

export function validateTransition(
  currentStatus: AdStatus,
  action: AdAction,
  userRoles: string[],
): { to: AdStatus; action: AdAction } {
  const transition = TRANSITIONS[action];
  if (!transition.from.includes(currentStatus)) {
    throw new BadRequestException(
      `Cannot ${action} an ad in ${currentStatus} state`,
    );
  }

  const hasRole = userRoles.some((role) =>
    transition.allowedRoles.includes(role),
  );
  if (!hasRole) {
    throw new ForbiddenException(
      `You are not allowed to ${action} ads`,
    );
  }

  return { to: transition.to, action };
}

export function isOwnerAction(action: AdAction): boolean {
  return ['publish', 'pause', 'resume', 'soft-delete'].includes(action);
}

export function isModeratorAction(action: AdAction): boolean {
  return ['hide', 'reject', 'restore'].includes(action);
}

export const AD_STATES: AdStatus[] = [
  'draft',
  'published',
  'paused',
  'hidden',
  'rejected',
  'deleted',
];

export const NEXT_ACTION_HINT: Record<AdStatus, string> = {
  draft: 'Publish this ad to make it visible',
  published: 'Pause or edit this ad',
  paused: 'Resume to publish again',
  hidden: 'Contact support or restore via admin',
  rejected: 'Contact support or revise and restore via admin',
  deleted: 'This ad has been removed',
};
