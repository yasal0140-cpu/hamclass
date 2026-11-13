'use client';

import * as React from 'react';

type CheckboxProps = React.InputHTMLAttributes<HTMLInputElement> & {
  label?: string;
  error?: string;
};

const Checkbox = React.forwardRef<HTMLInputElement, CheckboxProps>(
  ({ className, label, error, id, children, ...props }, ref) => {
    const boxId = id || React.useId();
    return (
      <div className="flex items-start gap-2 space-y-1">
        <input
          ref={ref}
          id={boxId}
          type="checkbox"
          className={`rounded-control border border-input bg-surface text-indigo focus-visible:ring-2 focus-visible:ring-indigo focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 min-h-[1.25rem] min-w-[1.25rem] shrink-0 ${error ? 'border-coral' : ''} ${className || ''}`}
          aria-invalid={error ? true : undefined}
          {...props}
        />
        <div className="flex flex-col leading-tight">
          {label && (
            <label htmlFor={boxId} className="block text-sm font-semibold text-ink">
              {label}
            </label>
          )}
          {children}
          {error && (
            <p className="text-xs text-coral-dark">{error}</p>
          )}
        </div>
      </div>
    );
  },
);

Checkbox.displayName = 'Checkbox';

export { Checkbox };