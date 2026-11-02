'use client';

import { useEffect, useState } from 'react';
import fa from '../locales/fa';
import { formatJalaliDate, jalaliDateToGregorian } from 'shared';

type JalaliDateInputProps = {
  id: string;
  label: string;
  value: string;
  onChange: (gregorianDate: string) => void;
};

export default function JalaliDateInput({
  id,
  label,
  value,
  onChange,
}: JalaliDateInputProps) {
  const [invalid, setInvalid] = useState(false);
  const [draft, setDraft] = useState('');
  const formattedValue = value
    ? formatJalaliDate(new Date(`${value}T12:00:00.000Z`))
    : '';

  useEffect(() => {
    setDraft(formattedValue);
  }, [formattedValue]);

  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-sm font-medium">
        {label}
      </label>
      <input
        id={id}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        placeholder={fa.dateFormat}
        value={draft}
        aria-invalid={invalid}
        aria-describedby={`${id}-hint ${id}-error`}
        onChange={(event) => {
          const next = event.target.value
            .replace(/[۰-۹]/g, (digit) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(digit)))
            .replace(/[٠-٩]/g, (digit) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit)));
          setDraft(event.target.value);
          try {
            onChange(jalaliDateToGregorian(next));
            setInvalid(false);
          } catch {
            setInvalid(next.length >= 8);
          }
        }}
        className="w-full rounded-lg border border-border p-2"
      />
      <p id={`${id}-hint`} className="mt-1 text-xs text-muted-foreground">
        {fa.timeZone}
      </p>
      <p id={`${id}-error`} role="alert" className="text-sm text-destructive">
        {invalid ? fa.dateInvalid : ''}
      </p>
    </div>
  );
}
