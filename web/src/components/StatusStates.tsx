import * as React from 'react';
import fa from '../locales/fa';

type StateKind =
  | 'loading'
  | 'empty'
  | 'error'
  | 'deleted'
  | 'suspended'
  | 'no-permission'
  | 'coming-soon';

type StatusStatesProps = {
  kind: StateKind;
  title?: string;
  description?: string;
  action?: React.ReactNode;
};

const defaults: Record<StateKind, string> = {
  loading: fa.loading,
  empty: fa.noResults,
  error: fa.loadingError,
  deleted: fa.deleted,
  suspended: fa.suspended,
  'no-permission': fa.noPermission,
  'coming-soon': fa.comingSoon ?? 'به‌زودی',
};

export function StatusStates({
  kind,
  title,
  description,
  action,
}: StatusStatesProps) {
  return (
    <section
      className="rounded-card border border-hairline bg-surface text-ink p-6 text-center shadow-sm"
      role={
        kind === 'loading' ? 'status' : kind === 'error' ? 'alert' : 'region'
      }
      aria-live={kind === 'loading' ? 'polite' : undefined}
      aria-label={title || defaults[kind]}
    >
      <h2 className="text-lg font-semibold">{title || defaults[kind]}</h2>
      {description && <p className="text-muted-text mt-2">{description}</p>}
      {action}
    </section>
  );
}

export const LoadingState = (props: Omit<StatusStatesProps, 'kind'>) => (
  <StatusStates kind="loading" {...props} />
);
export const EmptyState = (props: Omit<StatusStatesProps, 'kind'>) => (
  <StatusStates kind="empty" {...props} />
);
export const ErrorState = (props: Omit<StatusStatesProps, 'kind'>) => (
  <StatusStates kind="error" {...props} />
);
export const DeletedState = (props: Omit<StatusStatesProps, 'kind'>) => (
  <StatusStates kind="deleted" {...props} />
);
export const SuspendedState = (props: Omit<StatusStatesProps, 'kind'>) => (
  <StatusStates kind="suspended" {...props} />
);
export const NoPermissionState = (props: Omit<StatusStatesProps, 'kind'>) => (
  <StatusStates kind="no-permission" {...props} />
);
export const ComingSoonState = (props: Omit<StatusStatesProps, 'kind'>) => (
  <StatusStates kind="coming-soon" {...props} />
);

export const statusLabels = fa.stateStatus;
