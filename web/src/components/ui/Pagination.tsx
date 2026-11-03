'use client';

import * as React from 'react';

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
      className="flex items-center justify-center gap-2"
      aria-label={faPagination}
    >
      <button
        onClick={() => onPageChange(Math.max(1, page - 1))}
        disabled={page <= 1}
        className={`rounded-card px-3 py-1.5 text-sm ${page <= 1 ? 'opacity-50 cursor-not-allowed' : 'hover:bg-accent'}`}
        aria-label={faPrev}
      >
        ‹
      </button>
      {[...Array(totalPages)].map((_, i) => {
        const p = i + 1;
        return (
          <button
            key={p}
            onClick={() => onPageChange(p)}
            className={`rounded-card px-3 py-1.5 text-sm font-medium ${page === p ? 'bg-primary text-primary-foreground' : 'hover:bg-accent'}`}
          >
            {p}
          </button>
        );
      })}
      <button
        onClick={() => onPageChange(Math.min(totalPages, page + 1))}
        disabled={page >= totalPages}
        className={`rounded-card px-3 py-1.5 text-sm ${page >= totalPages ? 'opacity-50 cursor-not-allowed' : 'hover:bg-accent'}`}
        aria-label={faNext}
      >
        ›
      </button>
    </nav>
  );
}

const faPagination = 'بندهایش';
const faPrev = 'صفحه قبل';
const faNext = 'صفحه بعد';
