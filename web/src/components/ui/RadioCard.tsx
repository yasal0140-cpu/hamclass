'use client';

import * as React from 'react';

type RadioCardProps = {
  id: string;
  label: string;
  value: string;
  checked: boolean;
  onChange: (value: string) => void;
  disabled?: boolean;
  className?: string;
};

function RadioCard({
  id,
  label,
  value,
  checked,
  onChange,
  disabled = false,
  className,
}: RadioCardProps) {
  return (
    <label
      className={`flex items-center gap-2 rounded-control border min-h-44 px-3 py-2 text-sm font-semibold transition-colors cursor-pointer ${
        checked
          ? 'border-indigo bg-indigo-tint text-indigo-dark shadow-[0_3px_0_hsl(var(--color-ink))]'
          : 'border-hairline bg-surface text-ink hover:border-indigo hover:bg-indigo/5'
      } ${disabled ? 'opacity-50 cursor-not-allowed' : ''} ${className || ''}`}
    >
      <input
        type="radio"
        id={id}
        name={id}
        value={value}
        checked={checked}
        onChange={() => onChange(value)}
        disabled={disabled}
        className="sr-only"
      />
      <span>{label}</span>
    </label>
  );
}

RadioCard.displayName = 'RadioCard';

export { RadioCard };