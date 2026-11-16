/**
 * Base URL for the Hamclass API.
 *
 * Development default: same-origin. The browser calls relative `/api/v1/...`
 * URLs and the Next.js dev-server rewrite in `next.config.js` forwards them to
 * the API (default `http://127.0.0.1:3001`). This avoids cross-origin cookie
 * and CORS problems entirely ("Failed to fetch" in the university pickers was
 * caused by the API being down + cross-origin transport drift).
 *
 * If `NEXT_PUBLIC_API_URL` is set (e.g. pointing at a deployed API), it wins.
 * On the server (SSR/RSC), a relative URL cannot be fetched, so the absolute
 * local API origin is used.
 */
export function apiBase(): string {
  const configured = process.env.NEXT_PUBLIC_API_URL;
  if (configured && configured.trim() !== '') {
    return configured.replace(/\/+$/, '');
  }
  if (typeof window === 'undefined') {
    return 'http://127.0.0.1:3001';
  }
  return '';
}
