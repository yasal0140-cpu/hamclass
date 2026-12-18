'use client';

import { useCallback, useRef, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { apiBase } from '@/lib/api-url';
import { parseApiError } from '@/lib/api-error';

/**
 * Sensitive admin actions require a password confirmation within the last
 * 15 minutes. A fresh login already satisfies that; when the API returns
 * "Recent password confirmation required", call requestReauth() and retry.
 */
export function useReauth() {
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const resolver = useRef<((confirmed: boolean) => void) | null>(null);

  const finish = useCallback((confirmed: boolean) => {
    setOpen(false);
    setPassword('');
    setError(null);
    resolver.current?.(confirmed);
    resolver.current = null;
  }, []);

  const requestReauth = useCallback(() => {
    setPassword('');
    setError(null);
    setOpen(true);
    return new Promise<boolean>((resolve) => {
      resolver.current = resolve;
    });
  }, []);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!password) return;
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`${apiBase()}/api/v1/users/reauthenticate`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      if (!response.ok) {
        const failure = await parseApiError(
          response,
          'تأیید رمز عبور ناموفق بود.',
        );
        setError(failure.message);
        return;
      }
      finish(true);
    } catch {
      setError('ارتباط با سرور برقرار نشد.');
    } finally {
      setBusy(false);
    }
  };

  /** Fetch wrapper that prompts once for a password and retries on 403. */
  const fetchWithReauth = useCallback(
    async (input: string, init: RequestInit): Promise<Response> => {
      let response = await fetch(input, init);
      if (response.status === 403) {
        const body = await response.clone().text();
        if (body.includes('Recent password')) {
          const confirmed = await requestReauth();
          if (confirmed) {
            response = await fetch(input, init);
          }
        }
      }
      return response;
    },
    [requestReauth],
  );

  const dialog = (
    <Modal
      open={open}
      onClose={() => finish(false)}
      title="تأیید هویت برای اقدام حساس"
    >
      <form onSubmit={submit} className="space-y-4">
        <p className="text-sm text-muted-foreground">
          برای انجام این اقدام، رمز عبور حساب خود را دوباره وارد کنید.
        </p>
        <Input
          label="رمز عبور"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          error={error ?? undefined}
        />
        <div className="flex gap-2">
          <Button type="submit" isLoading={busy} disabled={!password}>
            تأیید
          </Button>
          <Button type="button" variant="outline" onClick={() => finish(false)}>
            انصراف
          </Button>
        </div>
      </form>
    </Modal>
  );

  return { requestReauth, fetchWithReauth, dialog };
}
