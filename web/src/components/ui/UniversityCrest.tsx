'use client';

import * as React from 'react';

type UniversityCrestProps = {
  className?: string;
  size?: 'sm' | 'md';
};

function UniversityCrest({ className, size = 'sm' }: UniversityCrestProps) {
  const sizes: Record<string, string> = {
    sm: 'w-5 h-5',
    md: 'w-6 h-6',
  };

  return (
    <svg
      className={`${sizes[size]} flex-shrink-0 ${className || ''}`}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      {/* Shield outline */}
      <path
        d="M12 22 L2 12 C2 7 6 4 12 4 S22 7 22 12 L22 22 Z"
        stroke="#14213D"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      {/* Gold mark / open book inside the shield */}
      <path
        d="M8 9 L12 13 L16 9 M12 13 L12 17"
        stroke="#F4B63F"
        strokeWidth="1.5"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
    </svg>
  );
}

UniversityCrest.displayName = 'UniversityCrest';

export { UniversityCrest };