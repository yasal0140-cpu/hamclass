'use client';

import * as React from 'react';

type InputProps = React.InputHTMLAttributes<HTMLInputElement> & {
  label?: string;
  error?: string;
  helper?: string;
  leftIcon?: React.ReactNode;
};

const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, label, error, helper, id, leftIcon, ...props }, ref) => {
    const inputId = id || React.useId();
    return (
      <div className="space-y-1">
        {label && (
          <label
            htmlFor={inputId}
            className="block text-sm font-semibold text-ink"
          >
            {label}
          </label>
        )}
        <div className="relative">
          {leftIcon && (
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-text">
              {leftIcon}
            </span>
          )}
          <input
            id={inputId}
            ref={ref}
            className={`flex h-12 w-full rounded-control border border-input bg-surface px-3 py-2 text-sm placeholder:text-muted-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 ${error ? 'border-coral' : ''} ${leftIcon ? 'pl-10' : ''} min-h-48 ${className || ''}`}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? `${inputId}-error` : helper ? `${inputId}-helper` : undefined}
            {...props}
          />
        </div>
        {error && (
          <p id={`${inputId}-error`} className="text-xs text-coral-dark" role="alert">
            {error}
          </p>
        )}
        {helper && !error && (
          <p id={`${inputId}-helper`} className="text-xs text-muted-text">
            {helper}
          </p>
        )}
      </div>
    );
  },
);

Input.displayName = 'Input';

export { Input };
