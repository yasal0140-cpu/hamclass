'use client';

import * as React from 'react';

type StatusBadgeProps = {
  status: string;
  size?: 'sm' | 'md';
};

export function StatusBadge({ status, size = 'md' }: StatusBadgeProps) {
  const variants: Record<string, string> = {
    active: 'bg-green-100 text-green-700 border-green-200',
    draft: 'bg-yellow-100 text-yellow-700 border-yellow-200',
    published: 'bg-green-100 text-green-700 border-green-200',
    paused: 'bg-amber-100 text-amber-700 border-amber-200',
    hidden: 'bg-slate-100 text-slate-700 border-slate-200',
    rejected: 'bg-red-100 text-red-700 border-red-200',
    deleted: 'bg-red-100 text-red-700 border-red-200',
    confirmed: 'bg-green-100 text-green-700 border-green-200',
    accepted: 'bg-blue-100 text-blue-700 border-blue-200',
    pending: 'bg-amber-100 text-amber-700 border-amber-200',
    paid: 'bg-green-100 text-green-700 border-green-200',
    completed: 'bg-green-100 text-green-700 border-green-200',
    cancelled: 'bg-red-100 text-red-700 border-red-200',
    declined: 'bg-red-100 text-red-700 border-red-200',
    expired: 'bg-slate-100 text-slate-700 border-slate-200',
    disputed: 'bg-orange-100 text-orange-700 border-orange-200',
    held: 'bg-amber-100 text-amber-700 border-amber-200',
    released: 'bg-green-100 text-green-700 border-green-200',
    refunded: 'bg-blue-100 text-blue-700 border-blue-200',
    failed: 'bg-red-100 text-red-700 border-red-200',
    suspended: 'bg-red-100 text-red-700 border-red-200',
  };

  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium border ${variants[status] || variants.pending}`}
    >
      {status}
    </span>
  );
}
