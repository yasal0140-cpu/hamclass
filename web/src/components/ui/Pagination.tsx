'use client';

import * as React from 'react';
import fa from '@/locales/fa';

type PaginationProps = {
  page: number;
  pageSize: number;
  total: number;
  onPageChange: (page: number) => void;
};

export function Pagination({
  page,
  pageSize,
  total,
  onPageChange,
}: PaginationProps) {
  const totalPages = Math.ceil(total / pageSize);
  if (totalPages <= 1) return null;

  return (
    <nav
      className="flex items-center justify-center gap-1"
      aria-label={fa.paginationAria ?? 'بندهایش'}
    >
      <button
        onClick={() => onPageChange(Math.max(1, page - 1))}
        disabled={page <= 1}
        aria-label={fa.paginationPrev ?? 'صفحه قبل'}
        className={`rounded-control border border-hairline bg-surface text-ink px-3 py-1.5 text-sm font-medium transition-colors ${
          page <= 1 ? 'opacity-50 cursor-not-allowed' : 'hover:border-indigo hover:text-indigo'
        }`}
      >
        ‹
      </button>
      {[...Array(totalPages)].map((_, i) => {
        const p = i + 1;
        const isActive = page === p;
        return (
          <button
            key={p}
            onClick={() => onPageChange(p)}
            aria-current={isActive ? 'page' : undefined}
            aria-label={`صفحه ${p}`}
            className={`rounded-control border min-w-[2.75rem] text-center px-3 py-1.5 text-sm font-medium transition-colors ${
              isActive
                ? 'border-indigo bg-indigo text-white shadow-[0_3px_0_hsl(var(--color-ink))]'
                : 'border-hairline bg-surface text-ink hover:border-indigo hover:text-indigo'
            }`}
          >
            {p}
          </button>
        );
      })}
      <button
        onClick={() => onPageChange(Math.min(totalPages, page + 1))}
        disabled={page >= totalPages}
        aria-label={fa.paginationNext ?? 'صفحه بعد'}
        className={`rounded-control border border-hairline bg-surface text-ink px-3 py-1.5 text-sm font-medium transition-colors ${
          page >= totalPages ? 'opacity-50 cursor-not-allowed' : 'hover:border-indigo hover:text-indigo'
        }`}
      >
        ›
      </button>
    </nav>
  );
}
