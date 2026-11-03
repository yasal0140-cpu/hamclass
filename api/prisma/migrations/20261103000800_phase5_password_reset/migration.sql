ALTER TABLE "PasswordReset" RENAME COLUMN "token" TO "tokenHash";
ALTER INDEX "PasswordReset_token_key"
  RENAME TO "PasswordReset_tokenHash_key";

UPDATE "PasswordReset"
SET "tokenHash" = encode(digest("tokenHash", 'sha256'), 'hex');
