'use client';

import * as React from 'react';

type SkeletonProps = React.HTMLAttributes<HTMLDivElement> & {
  className?: string;
};

export function Skeleton({ className }: SkeletonProps) {
  return (
    <div
      className={`rounded-card bg-neutral-chip shimmer-skeleton ${className || ''}`}
    />
  );
}
