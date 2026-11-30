/**
 * Central redaction for operational event details, error messages and logs.
 *
 * Storage and alerting must never receive passwords, tokens, emails, session
 * links, file URLs, card/IBAN data or free-form user notes. Callers should pass
 * only an error message or a short machine-generated reason here; the message
 * itself is treated as untrusted.
 */

const MAX_DETAIL_LENGTH = 400;

const RULES: Array<[RegExp, string]> = [
  // URLs (including signed download/session links) before any generic token rule.
  [/\bhttps?:\/\/[^\s"'<>]+/gi, '[url]'],
  // Email addresses.
  [/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, '[email]'],
  // Authorization headers and bearer/basic credentials.
  [/\b(bearer|basic)\s+[A-Z0-9._~+/=-]{8,}/gi, '$1 [redacted]'],
  // JWTs and long hex/base64 tokens.
  [/\beyJ[A-Z0-9_-]{8,}\.[A-Z0-9_-]{8,}\.[A-Z0-9_-]{8,}\b/gi, '[token]'],
  [/\b[A-F0-9]{32,}\b/gi, '[token]'],
  // key=value / key: value secrets, including query-string forms.
  [
    /\b(password|passwd|token|secret|session|sessionid|api[_-]?key|authorization|card(?:number)?|cvv|cvc)\b\s*[=:]\s*("[^"]*"|'[^']*'|[^\s&,;]+)/gi,
    '$1=[redacted]',
  ],
  // Iranian IBAN / SHEBA before generic digit/card rules.
  [/\bIR\d{24}\b/gi, '[iban]'],
  // Iranian bank card numbers (16 digits, optionally grouped).
  [/\b(?:\d[ -]?){15,19}\d\b/g, '[card]'],
];

export function sanitizeOperationalText(
  input: unknown,
  maxLength = MAX_DETAIL_LENGTH,
): string {
  if (input === null || input === undefined) return '';
  const text = input instanceof Error ? input.message : String(input);
  if (!text.trim()) return '';

  let sanitized = text;
  for (const [pattern, replacement] of RULES) {
    sanitized = sanitized.replace(pattern, replacement);
  }
  return sanitized.replace(/\s+/g, ' ').trim().slice(0, maxLength);
}

/** Sanitized one-line summary of any thrown value. */
export function safeOperationalError(error: unknown): string {
  return sanitizeOperationalText(
    error instanceof Error ? `${error.name}: ${error.message}` : error,
  );
}
