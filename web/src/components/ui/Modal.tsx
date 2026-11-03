'use client';

import * as React from 'react';

type ModalProps = {
  open: boolean;
  onClose: () => void;
  title?: string;
  children: React.ReactNode;
};

export function Modal({ open, onClose, title, children }: ModalProps) {
  if (!open) return null;

  return (
    <>
      <div
        className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm"
        onClick={onClose}
      />
      <div
        className="fixed z-50 inset-0 flex items-center justify-center p-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="rounded-card border border-border bg-background text-foreground shadow-lg w-full max-w-md p-6 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          role="dialog"
          aria-modal="true"
          aria-label={title}
        >
          {title && (
            <h2 className="mb-4 text-xl font-bold">{title}</h2>
          )}
          <div className="space-y-4">{children}</div>
        </div>
      </div>
    </>
  );
}
