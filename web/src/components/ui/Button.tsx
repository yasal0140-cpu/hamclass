'use client';

import * as React from 'react';

type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'outline' | 'gold';
  size?: 'sm' | 'md' | 'lg';
  isLoading?: boolean;
  asChild?: boolean;
};

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      className,
      variant = 'primary',
      size = 'md',
      isLoading,
      children,
      disabled,
      asChild,
      ...props
    },
    ref,
  ) => {
    const variants: Record<string, string> = {
      primary:
        'bg-indigo text-white shadow-[0_3px_0_hsl(var(--color-ink))] hover:bg-indigo/90 active:shadow-[0_0_0_hsl(var(--color-ink))] active:translate-y-[3px] transition-all',
      outline:
        'border border-hairline bg-surface text-ink hover:bg-neutral-chip hover:text-ink',
      gold:
        'bg-gold text-ink shadow-[0_3px_0_hsl(var(--color-ink))] hover:bg-gold/90 active:shadow-[0_0_0_hsl(var(--color-ink))] active:translate-y-[3px] transition-all',
    };

    const sizes: Record<string, string> = {
      sm: 'px-3 py-1.5 text-xs',
      md: 'px-4 py-2 text-sm',
      lg: 'px-6 py-3 text-base',
    };

    const baseClassName =
      'inline-flex items-center justify-center gap-2 rounded-control border min-h-44 font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50';

    if (asChild && React.isValidElement(children)) {
      const child = children as React.ReactElement<{ className?: string }>;
      const composedClassName = [
        baseClassName,
        variants[variant],
        sizes[size],
        className,
        child.props.className,
      ]
        .filter(Boolean)
        .join(' ');

      return React.cloneElement(child, {
        ...props,
        className: composedClassName,
      } as React.HTMLAttributes<HTMLElement>);
    }

    return (
      <button
        ref={ref}
        className={[
          baseClassName,
          variants[variant],
          sizes[size],
          className,
        ]
          .filter(Boolean)
          .join(' ')}
        disabled={disabled || isLoading}
        {...props}
      >
        {isLoading ? (
          <svg
            className="animate-spin -ml-1 mr-2 h-4 w-4"
            xmlns="http://www.w3.org/2000/svg"
            fill="none"
            viewBox="0 0 24 24"
          >
            <circle
              className="opacity-25"
              cx="12"
              cy="12"
              r="10"
              stroke="currentColor"
              strokeWidth="4"
            ></circle>
            <path
              className="opacity-75"
              fill="currentColor"
              d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
            ></path>
          </svg>
        ) : (
          children
        )}
      </button>
    );
  },
);

Button.displayName = 'Button';

export { Button };
