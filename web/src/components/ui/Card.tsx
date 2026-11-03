'use client';

import * as React from 'react';

type CardProps = React.HTMLAttributes<HTMLDivElement> & {
  withBorder?: boolean;
};

const Card = React.forwardRef<HTMLDivElement, CardProps>(
  ({ className, withBorder = true, ...props }, ref) => {
    return (
      <div
        ref={ref}
        className={`rounded-card border bg-background text-foreground shadow-sm ${withBorder ? 'border-border' : ''} ${className || ''}`}
        {...props}
      />
    );
  },
);

Card.displayName = 'Card';

export { Card };
