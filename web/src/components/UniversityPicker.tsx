'use client';

import { useEffect, useState } from 'react';

type UniversityOption = {
  id: string;
  name: string;
  city?: string | null;
  aliases: { name: string }[];
};

type UniversityPickerProps = {
  id: string;
  label: string;
  value: string;
  onChange: (universityId: string) => void;
  required?: boolean;
  selectedName?: string;
};

export default function UniversityPicker({
  id,
  label,
  value,
  onChange,
  required = false,
  selectedName,
}: UniversityPickerProps) {
  const [query, setQuery] = useState('');
  const [universities, setUniversities] = useState<UniversityOption[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    const timeout = window.setTimeout(async () => {
      setLoading(true);
      setError(null);
      try {
        const apiUrl =
          process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';
        const response = await fetch(
          `${apiUrl}/api/v1/universities?search=${encodeURIComponent(query)}`,
          { signal: controller.signal },
        );
        if (!response.ok) {
          throw new Error('Could not load universities');
        }
        setUniversities((await response.json()) as UniversityOption[]);
      } catch (requestError) {
        if (!controller.signal.aborted) {
          setError(
            requestError instanceof Error
              ? requestError.message
              : 'Could not load universities',
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }, 200);

    return () => {
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [query]);

  const selectedIsListed = universities.some(
    (university) => university.id === value,
  );

  return (
    <div className="space-y-2">
      <label htmlFor={`${id}-search`} className="block text-sm font-medium">
        {label} {required && <span aria-hidden="true">*</span>}
      </label>
      <input
        id={`${id}-search`}
        type="search"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder="Search by university name or alias"
        autoComplete="off"
        aria-describedby={`${id}-help ${id}-error`}
        className="w-full rounded-lg border border-border p-2"
      />
      <select
        id={id}
        value={value}
        required={required}
        onChange={(event) => {
          onChange(event.target.value);
          const selected = universities.find(
            (university) => university.id === event.target.value,
          );
          if (selected) setQuery(selected.name);
        }}
        className="w-full rounded-lg border border-border p-2"
      >
        <option value="">Select an approved university</option>
        {value && !selectedIsListed && (
          <option value={value}>{selectedName || 'Selected university'}</option>
        )}
        {universities.map((university) => (
          <option key={university.id} value={university.id}>
            {university.name}
            {university.city ? ` — ${university.city}` : ''}
          </option>
        ))}
      </select>
      <p id={`${id}-help`} className="text-xs text-muted-foreground">
        Choose a result from the reviewed university list.
        {loading ? ' Searching…' : ''}
      </p>
      <p id={`${id}-error`} role="status" className="text-sm text-red-600">
        {error ||
          (!loading && query && universities.length === 0
            ? 'No approved university matched that search.'
            : '')}
      </p>
    </div>
  );
}
