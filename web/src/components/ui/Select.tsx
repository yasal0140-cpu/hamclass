'use client';

import * as React from 'react';

type SelectProps = React.SelectHTMLAttributes<HTMLSelectElement> & {
  label?: string;
  error?: string;
  helper?: string;
};

const Select = React.forwardRef<HTMLSelectElement, SelectProps>(
  ({ className, label, error, helper, id, children, ...props }, ref) => {
    const selectId = id || React.useId();
    return (
      <div className="space-y-1">
        {label && (
          <label
            htmlFor={selectId}
            className="block text-sm font-semibold text-ink"
          >
            {label}
          </label>
        )}
        <select
          id={selectId}
          ref={ref}
          className={`flex h-12 w-full rounded-control border border-input bg-surface px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 ${error ? 'border-coral' : ''} min-h-48 ${className || ''}`}
          aria-invalid={error ? true : undefined}
          {...props}
        >
          {children}
        </select>
        {error && (
          <p id={`${selectId}-error`} className="text-xs text-coral-dark" role="alert">
            {error}
          </p>
        )}
        {helper && !error && (
          <p id={`${selectId}-helper`} className="text-xs text-muted-text">
            {helper}
          </p>
        )}
      </div>
    );
  },
);

Select.displayName = 'Select';

export { Select };
