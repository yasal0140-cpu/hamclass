'use client';

import * as React from 'react';

type LogoProps = {
  className?: string;
  wordmark?: boolean;
  width?: number | string;
  height?: number | string;
};

const MARK = (
  <svg
    width="48"
    height="48"
    viewBox="0 0 48 48"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
  >
    {/* Rounded square brand field in indigo */}
    <rect width="48" height="48" rx="10" fill="#3A3FBF" />
    {/* Mortarboard top: gold diamond (square cap) */}
    <path
      d="M 24 10 L 34 22 L 24 34 L 14 22 Z"
      fill="#F4B63F"
    />
    {/* White cap base under the mortarboard */}
    <rect x="14" y="28" width="20" height="8" rx="2" fill="#FFFFFF" />
    {/* Gold tassel hanging from the centre of the cap */}
    <line x1="24" y1="34" x2="24" y2="42" stroke="#F4B63F" strokeWidth="3" strokeLinecap="round" />
    <circle cx="24" cy="42" r="2" fill="#F4B63F" />
  </svg>
);

function Logo({
  className,
  wordmark = false,
  width = 48,
  height = 48,
}: LogoProps) {
  return (
    <div
      className={`inline-flex items-center gap-2 ${className || ''}`}
      aria-label="لوگوی همکلاس"
    >
      <div className="flex shrink-0" style={{ width, height }}>
        {MARK}
      </div>
      {wordmark && (
        <div className="flex flex-col leading-tight text-left">
          <span className="text-base font-bold text-ink">همکلاس</span>
          <span className="text-[12px] text-muted-text">تدریس هم‌دانشگاهی</span>
        </div>
      )}
    </div>
  );
}

Logo.displayName = 'Logo';

export { Logo, MARK };