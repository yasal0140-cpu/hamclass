-- Phase 12 digital resource marketplace
-- Extends the resource module for digital-only listings: university link,
-- rights attestation, commission snapshot, safe preview metadata, quarantine
-- file scanning, order money split, and revocable entitlements.

-- Resource: digital listing fields
ALTER TABLE "Resource" ALTER COLUMN "stock" DROP NOT NULL;
ALTER TABLE "Resource" ALTER COLUMN "status" SET DEFAULT 'draft';
ALTER TABLE "Resource" ADD COLUMN "universityId" UUID;
ALTER TABLE "Resource" ADD COLUMN "commissionSnapshot" INTEGER NOT NULL DEFAULT 12;
ALTER TABLE "Resource" ADD COLUMN "rightsAttestedAt" TIMESTAMPTZ(6);
ALTER TABLE "Resource" ADD COLUMN "rightsPolicyVersion" TEXT;
ALTER TABLE "Resource" ADD COLUMN "previewMeta" JSONB;
ALTER TABLE "Resource" ADD COLUMN "publishedAt" TIMESTAMPTZ(6);
ALTER TABLE "Resource" DROP COLUMN "condition";
ALTER TABLE "Resource" DROP COLUMN "isDigital";

-- Migrate legacy statuses to the phase 12 state machine names.
UPDATE "Resource" SET "status" = 'draft' WHERE "status" = 'pending';
UPDATE "Resource" SET "status" = 'deleted' WHERE "status" = 'archived';

ALTER TABLE "Resource" ADD CONSTRAINT "Resource_universityId_fkey"
  FOREIGN KEY ("universityId") REFERENCES "University"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "Resource" ADD CONSTRAINT "Resource_status_check"
  CHECK ("status" IN ('draft', 'published', 'hidden', 'rejected', 'sold_out', 'deleted'));
ALTER TABLE "Resource" ADD CONSTRAINT "Resource_price_check"
  CHECK ("price" >= 1000 AND "price" <= 10000000);
ALTER TABLE "Resource" ADD CONSTRAINT "Resource_stock_check"
  CHECK ("stock" IS NULL OR "stock" >= 0);
ALTER TABLE "Resource" ADD CONSTRAINT "Resource_commission_check"
  CHECK ("commissionSnapshot" >= 0 AND "commissionSnapshot" <= 100);

CREATE INDEX "Resource_sellerId_status_idx" ON "Resource"("sellerId", "status");
CREATE INDEX "Resource_status_createdAt_idx" ON "Resource"("status", "createdAt");
CREATE INDEX "Resource_universityId_status_idx" ON "Resource"("universityId", "status");

-- ResourceFile: quarantine/scan metadata
ALTER TABLE "ResourceFile" ADD COLUMN "fileName" TEXT NOT NULL DEFAULT '';
ALTER TABLE "ResourceFile" ADD COLUMN "mimeType" TEXT NOT NULL DEFAULT 'application/octet-stream';
ALTER TABLE "ResourceFile" ADD COLUMN "sizeBytes" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "ResourceFile" ADD COLUMN "scanVendor" TEXT;
ALTER TABLE "ResourceFile" ADD COLUMN "scanReason" TEXT;
ALTER TABLE "ResourceFile" ADD COLUMN "pageCount" INTEGER;
ALTER TABLE "ResourceFile" ADD COLUMN "checksumSha256" TEXT;
ALTER TABLE "ResourceFile" ALTER COLUMN "status" SET DEFAULT 'quarantined';

ALTER TABLE "ResourceFile" ADD CONSTRAINT "ResourceFile_status_check"
  CHECK ("status" IN ('quarantined', 'clean', 'rejected'));
ALTER TABLE "ResourceFile" ADD CONSTRAINT "ResourceFile_size_check"
  CHECK ("sizeBytes" >= 0);

-- ResourceOrder: immutable money split snapshot
ALTER TABLE "ResourceOrder" ADD COLUMN "commission" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "ResourceOrder" ADD COLUMN "sellerShare" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "ResourceOrder" ADD COLUMN "paidAt" TIMESTAMPTZ(6);

ALTER TABLE "ResourceOrder" ADD CONSTRAINT "ResourceOrder_status_check"
  CHECK ("status" IN ('new', 'pending', 'paid', 'completed', 'cancelled'));
ALTER TABLE "ResourceOrder" ADD CONSTRAINT "ResourceOrder_money_check"
  CHECK ("commission" >= 0 AND "sellerShare" >= 0);

CREATE INDEX "ResourceOrder_buyerId_status_createdAt_idx"
  ON "ResourceOrder"("buyerId", "status", "createdAt");

-- Entitlement: revocable access
ALTER TABLE "Entitlement" ADD COLUMN "revokedAt" TIMESTAMPTZ(6);
ALTER TABLE "Entitlement" ADD COLUMN "revokedReason" TEXT;

ALTER TABLE "Entitlement" ADD CONSTRAINT "Entitlement_status_check"
  CHECK ("status" IN ('active', 'revoked'));
ALTER TABLE "Entitlement" ADD CONSTRAINT "Entitlement_orderId_key" UNIQUE ("orderId");
CREATE INDEX "Entitlement_orderId_idx" ON "Entitlement"("orderId");
