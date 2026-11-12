'use client';

import { useEffect, useState } from 'react';
import fa from '../locales/fa';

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
  const [universities, setUniversities] = useState<UniversityOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();

    const fetchUniversities = async () => {
      setLoading(true);
      setError(null);
      try {
        const apiUrl =
          process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';
        const response = await fetch(`${apiUrl}/api/v1/universities`, {
          signal: controller.signal,
        });
        if (!response.ok) {
          throw new Error(fa.loadingError);
        }
        setUniversities((await response.json()) as UniversityOption[]);
      } catch (requestError) {
        if (!controller.signal.aborted) {
          setError(
            requestError instanceof Error
              ? requestError.message
              : fa.loadingError,
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    };

    fetchUniversities();

    return () => controller.abort();
  }, []);

  const selectedIsListed = universities.some(
    (university) => university.id === value,
  );

  return (
    <div className="space-y-2">
      <label htmlFor={id} className="block text-sm font-medium">
        {label} {required && <span aria-hidden="true">*</span>}
      </label>
      <select
        id={id}
        value={value}
        required={required}
        onChange={(event) => onChange(event.target.value)}
        aria-describedby={`${id}-help ${id}-error`}
        className="w-full rounded-lg border border-border bg-background p-2"
      >
        <option value="">{loading ? fa.loading : fa.selectUniversity}</option>
        {value && !selectedIsListed && (
          <option value={value}>{selectedName || fa.selectedUniversity}</option>
        )}
        {universities.map((university) => (
          <option key={university.id} value={university.id}>
            {university.name}
            {university.city ? ` — ${university.city}` : ''}
          </option>
        ))}
      </select>
      <p id={`${id}-help`} className="text-xs text-muted-foreground">
        {fa.universityHelp}
      </p>
      <p id={`${id}-error`} role="status" className="text-sm text-red-600">
        {error ||
          (!loading && universities.length === 0 ? fa.noUniversity : '')}
      </p>
    </div>
  );
}
