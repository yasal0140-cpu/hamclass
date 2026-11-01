export function getRequiredJwtSecret(
  secret: string | undefined,
): string {
  if (!secret || secret.trim() !== secret || secret.length < 32) {
    throw new Error(
      'JWT_SECRET must be set to a randomly generated value of at least 32 characters.',
    );
  }

  return secret;
}
