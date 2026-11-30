'use client';

import * as React from 'react';

type StatusBadgeProps = {
  status: string;
  size?: 'sm' | 'md';
};

export function StatusBadge({ status, size = 'md' }: StatusBadgeProps) {
  const sizes: Record<string, string> = {
    sm: 'px-2.5 py-0.5 text-xs',
    md: 'px-3 py-1 text-sm',
  };

  // Status badges use the design tints only; never color cards per subject.
  const variants: Record<string, string> = {
    pending: 'bg-gold-tint text-gold-ink border border-hairline',
    accepted: 'bg-teal-tint text-teal-dark border border-hairline',
    success: 'bg-teal-tint text-teal-dark border border-hairline',
    payment: 'bg-indigo-tint text-indigo-dark border border-hairline',
    info: 'bg-indigo-tint text-indigo-dark border border-hairline',
    paid: 'bg-teal-tint text-teal-dark border border-hairline',
    completed: 'bg-teal-tint text-teal-dark border border-hairline',
    published: 'bg-teal-tint text-teal-dark border border-hairline',
    active: 'bg-teal-tint text-teal-dark border border-hairline',
    draft: 'bg-neutral-chip text-ink border border-hairline',
    paused: 'bg-neutral-chip text-ink border border-hairline',
    hidden: 'bg-neutral-chip text-ink border border-hairline',
    rejected: 'bg-coral/10 text-coral border border-coral/30',
    declined: 'bg-coral/10 text-coral border border-coral/30',
    cancelled: 'bg-coral/10 text-coral border border-coral/30',
    expired: 'bg-neutral-chip text-ink border border-hairline',
    disputed: 'bg-coral/10 text-coral border border-coral/30',
    held: 'bg-gold-tint text-gold-ink border border-hairline',
    released: 'bg-teal-tint text-teal-dark border border-hairline',
    refunded: 'bg-indigo-tint text-indigo-dark border border-hairline',
    failed: 'bg-coral/10 text-coral border border-coral/30',
    dead: 'bg-coral/10 text-coral border border-coral/30',
    suppressed: 'bg-neutral-chip text-ink border border-hairline',
    skipped: 'bg-neutral-chip text-ink border border-hairline',
    sending: 'bg-indigo-tint text-indigo-dark border border-hairline',
    sent: 'bg-teal-tint text-teal-dark border border-hairline',
    suspended: 'bg-neutral-chip text-ink border border-hairline',
    deleted: 'bg-neutral-chip text-ink border border-hairline',
  };

  return (
    <span
      className={`inline-flex items-center rounded-full border font-medium ${variants[status] || variants.pending} ${sizes[size]}`}
    >
      {status}
    </span>
  );
}
