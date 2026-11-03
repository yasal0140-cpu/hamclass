const protectedUsernames = new Set([
  'admin',
  'administrator',
  'support',
  'root',
  'system',
  'security',
  'help',
  'moderator',
  'finance',
  'api',
  'null',
  'undefined',
]);

export function normalizeUsername(value: string) {
  return value
    .normalize('NFKC')
    .trim()
    .toLocaleLowerCase('en-US')
    .replace(/[كڪ]/g, 'ک')
    .replace(/[يى]/g, 'ی')
    .replace(/[٠-٩۰-۹]/g, (digit) =>
      String.fromCharCode(
        digit >= '۰'
          ? digit.charCodeAt(0) - 0x06f0 + 48
          : digit.charCodeAt(0) - 0x0660 + 48,
      ),
    );
}

export function normalizeEmail(value: string) {
  return value.normalize('NFKC').trim().toLocaleLowerCase('en-US');
}

export function isProtectedUsername(value: string) {
  return protectedUsernames.has(normalizeUsername(value));
}

export function isValidUsername(value: string) {
  return /^[\p{L}\p{N}_.-]{3,32}$/u.test(normalizeUsername(value));
}

export function isStrongPassword(value: string) {
  return (
    value.length >= 12 &&
    /[a-z]/.test(value) &&
    /[A-Z]/.test(value) &&
    /\d/.test(value) &&
    /[^A-Za-z0-9]/.test(value)
  );
}
