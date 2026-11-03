'use client';

import * as React from 'react';

type SkeletonProps = React.HTMLAttributes<HTMLDivElement> & {
  className?: string;
};

export function Skeleton({ className }: SkeletonProps) {
  return (
    <div
      className={`skeleton rounded-card h-full w-full animate-pulse ${className || ''}`}
    />
  );
}
