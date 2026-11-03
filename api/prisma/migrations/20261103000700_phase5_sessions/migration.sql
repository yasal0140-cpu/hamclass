ALTER TABLE "Session" RENAME COLUMN "token" TO "tokenHash";
ALTER INDEX "Session_token_key" RENAME TO "Session_tokenHash_key";

UPDATE "Session"
SET "tokenHash" = encode(digest("tokenHash", 'sha256'), 'hex');

ALTER TABLE "Session"
  ADD COLUMN "absoluteExpiresAt" TIMESTAMPTZ(6),
  ADD COLUMN "lastActivityAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ADD COLUMN "revokedAt" TIMESTAMPTZ(6);

UPDATE "Session" SET "absoluteExpiresAt" = "expiresAt";

ALTER TABLE "Session"
  ALTER COLUMN "absoluteExpiresAt" SET NOT NULL;

CREATE INDEX "Session_userId_revokedAt_idx"
  ON "Session"("userId", "revokedAt");
CREATE INDEX "Session_expiresAt_absoluteExpiresAt_idx"
  ON "Session"("expiresAt", "absoluteExpiresAt");
