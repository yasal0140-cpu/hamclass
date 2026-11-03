'use client';

import * as React from 'react';

type BadgeProps = React.HTMLAttributes<HTMLSpanElement> & {
  variant?: 'default' | 'secondary' | 'destructive' | 'outline';
  size?: 'sm' | 'md';
};

const Badge = React.forwardRef<HTMLSpanElement, BadgeProps>(
  ({ className, variant = 'default', size = 'md', ...props }, ref) => {
    const variants: Record<string, string> = {
      default: 'bg-primary text-primary-foreground',
      secondary: 'bg-secondary text-secondary-foreground',
      destructive: 'bg-destructive text-destructive-foreground',
      outline: 'border border-input bg-background',
    };

    const sizes: Record<string, string> = {
      sm: 'text-xs px-2.5 py-0.5',
      md: 'text-sm px-3 py-1',
    };

    return (
      <span
        ref={ref}
        className={`inline-flex items-center rounded-full border font-medium transition-colors ${variants[variant]} ${sizes[size]}${className ? ` ${className}` : ''}`}
        {...props}
      />
    );
  },
);

Badge.displayName = 'Badge';

export { Badge };
