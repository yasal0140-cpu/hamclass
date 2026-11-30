/** Normalizes recipient addresses for outbox dedupe/suppression lookups. */
export function normalizeRecipient(email: string): string {
  return email.trim().toLowerCase();
}

/** Safe display form for admin/API responses; never returns the full address. */
export function maskEmail(email: string): string {
  const [local, domain] = email.split('@');
  if (!domain) return '***';
  const visible = local.slice(0, 1);
  return `${visible}***@${domain}`;
}
