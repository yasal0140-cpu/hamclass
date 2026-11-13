'use client';

import * as React from 'react';

type CardProps = React.HTMLAttributes<HTMLDivElement> & {
  withBorder?: boolean;
  hoverable?: boolean;
};

const Card = React.forwardRef<HTMLDivElement, CardProps>(
  ({ className, withBorder = true, hoverable = false, ...props }, ref) => {
    return (
      <div
        ref={ref}
        className={`rounded-card border min-w-0 ${
          withBorder ? 'border-hairline' : ''
        } bg-surface text-ink ${hoverable ? 'hover:border-indigo hover:shadow-md transition-all' : ''} ${
          className || ''
        }`}
        {...props}
      />
    );
  },
);

Card.displayName = 'Card';

export { Card };
