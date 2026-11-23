-- Phase 13: admin operations foundations.
--
-- * recent re-authentication marker for sensitive admin actions
-- * append-only internal user notes
-- * versioned settings with finance dual confirmation
-- * support role
-- * database-level immutability for AuditLog

ALTER TABLE "Session" ADD COLUMN "reauthenticatedAt" TIMESTAMPTZ(6);

CREATE TABLE "UserNote" (
  "id" UUID NOT NULL,
  "userId" UUID NOT NULL,
  "authorId" UUID NOT NULL,
  "body" TEXT NOT NULL,
  "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "UserNote_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "UserNote_userId_createdAt_idx" ON "UserNote"("userId", "createdAt");

ALTER TABLE "UserNote"
  ADD CONSTRAINT "UserNote_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "UserNote"
  ADD CONSTRAINT "UserNote_authorId_fkey"
  FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "SettingVersion" (
  "id" UUID NOT NULL,
  "key" TEXT NOT NULL,
  "value" TEXT NOT NULL,
  "version" INTEGER NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'pending',
  "effectiveAt" TIMESTAMPTZ(6) NOT NULL,
  "createdById" UUID,
  "approvedById" UUID,
  "approvedAt" TIMESTAMPTZ(6),
  "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "SettingVersion_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "SettingVersion_key_version_key" ON "SettingVersion"("key", "version");
CREATE INDEX "SettingVersion_key_status_effectiveAt_idx" ON "SettingVersion"("key", "status", "effectiveAt");
CREATE INDEX "SettingVersion_status_createdAt_idx" ON "SettingVersion"("status", "createdAt");

ALTER TABLE "SettingVersion"
  ADD CONSTRAINT "SettingVersion_createdById_fkey"
  FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "SettingVersion"
  ADD CONSTRAINT "SettingVersion_approvedById_fkey"
  FOREIGN KEY ("approvedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

INSERT INTO "Role" ("id", "name")
VALUES ('00000000-0000-4000-8000-000000000105', 'support')
ON CONFLICT ("name") DO NOTHING;

-- Audit events are append-only. Keep evidence even if an administrator
-- account or application bug tries to rewrite history.
CREATE OR REPLACE FUNCTION "hamclass_audit_log_immutable"()
RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'AuditLog is append-only; % is not allowed', TG_OP;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS "AuditLog_append_only" ON "AuditLog";
CREATE TRIGGER "AuditLog_append_only"
BEFORE UPDATE OR DELETE ON "AuditLog"
FOR EACH ROW EXECUTE FUNCTION "hamclass_audit_log_immutable"();
