CREATE EXTENSION IF NOT EXISTS pgcrypto;

ALTER TABLE "EmailVerification" RENAME COLUMN "token" TO "tokenHash";
ALTER INDEX "EmailVerification_token_key"
  RENAME TO "EmailVerification_tokenHash_key";

UPDATE "EmailVerification"
SET "tokenHash" = encode(digest("tokenHash", 'sha256'), 'hex');
