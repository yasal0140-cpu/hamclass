'use client';

import * as React from 'react';

type ToastProps = {
  message: string;
  type?: 'success' | 'error' | 'info';
  onClose: () => void;
  duration?: number;
};

export function Toast({ message, type = 'info', onClose, duration = 5000 }: ToastProps) {
  const variants: Record<string, string> = {
    success: 'bg-green-100 border-green-200 text-green-700',
    error: 'bg-red-100 border-red-200 text-red-700',
    info: 'bg-blue-100 border-blue-200 text-blue-700',
  };

  React.useEffect(() => {
    const timer = setTimeout(onClose, duration);
    return () => clearTimeout(timer);
  }, [onClose, duration]);

  return (
    <div
      className={`fixed top-4 right-4 z-50 rounded-card border px-4 py-3 shadow-lg flex items-center gap-3 ${variants[type]}`}
      role="alert"
    >
      <span>{message}</span>
      <button
        onClick={onClose}
        className="ml-auto text-sm hover:opacity-70"
        aria-label={faClose}
      >
        ×
      </button>
    </div>
  );
}

const faClose = 'بستن';
