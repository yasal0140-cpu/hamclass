'use client';

import * as React from 'react';

type ChipProps = React.HTMLAttributes<HTMLSpanElement> & {
  variant?: 'neutral' | 'indigo-tint' | 'gold-tint' | 'teal-tint';
};

const Chip = React.forwardRef<HTMLSpanElement, ChipProps>(
  ({ className, variant = 'neutral', ...props }, ref) => {
    const variants: Record<string, string> = {
      neutral: 'bg-neutral-chip text-ink border border-hairline',
      'indigo-tint': 'bg-indigo-tint text-indigo border border-hairline',
      'gold-tint': 'bg-gold-tint text-gold-dark border border-hairline',
      'teal-tint': 'bg-teal-tint text-teal border border-hairline',
    };

    return (
      <span
        ref={ref}
        className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${variants[variant]} ${className || ''}`}
        {...props}
      />
    );
  },
);

Chip.displayName = 'Chip';

export { Chip };