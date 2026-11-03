'use client';

import * as React from 'react';

type AvatarProps = React.ImgHTMLAttributes<HTMLImageElement> & {
  src?: string;
  alt?: string;
  size?: 'sm' | 'md' | 'lg';
  fallback?: React.ReactNode;
};

export function Avatar({
  src,
  alt,
  size = 'md',
  fallback,
  className,
  ...props
}: AvatarProps) {
  const sizes: Record<string, string> = {
    sm: 'w-8 h-8',
    md: 'w-12 h-12',
    lg: 'w-16 h-16',
  };

  const initials = alt ? alt.split(' ').map((n) => n[0]).join('').toUpperCase() : '?';

  if (!src) {
    return (
      <div
        className={`rounded-full bg-muted flex items-center justify-center text-muted-foreground font-medium ${sizes[size]} ${className || ''}`}
        {...props}
      >
        {fallback || initials}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt || 'Avatar'}
      className={`rounded-full object-cover ${sizes[size]} ${className || ''}`}
      {...props}
    />
  );
}
