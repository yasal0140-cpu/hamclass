export function getSafeReturnTo(
  returnTo: string | null | undefined,
  origin: string,
): string | null {
  if (
    !returnTo ||
    !returnTo.startsWith('/') ||
    returnTo.startsWith('//') ||
    returnTo.includes('\\')
  ) {
    return null;
  }

  try {
    const target = new URL(returnTo, origin);
    if (target.origin !== new URL(origin).origin) return null;
    return `${target.pathname}${target.search}${target.hash}`;
  } catch {
    return null;
  }
}
