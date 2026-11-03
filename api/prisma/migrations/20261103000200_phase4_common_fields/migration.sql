-- AlterTable
ALTER TABLE "User" ADD COLUMN     "deletedAt" TIMESTAMPTZ(6),
ADD COLUMN     "moderationReason" TEXT;

-- AlterTable
ALTER TABLE "University" ADD COLUMN     "moderationReason" TEXT;

-- AlterTable
ALTER TABLE "Ad" ADD COLUMN     "deletedAt" TIMESTAMPTZ(6),
ADD COLUMN     "moderationReason" TEXT;

-- AlterTable
ALTER TABLE "Booking"
  ADD COLUMN "adSnapshot" JSONB,
  ADD COLUMN "commissionPolicySnapshot" JSONB,
  ADD COLUMN "learnerSnapshot" JSONB,
  ADD COLUMN "priceSnapshot" JSONB,
  ADD COLUMN "tutorSnapshot" JSONB;

UPDATE "Booking" b
SET "adSnapshot" = jsonb_build_object(
      'id', a.id, 'courseTitle', a."courseTitle", 'universityId', a."universityId",
      'deliveryMode', a."deliveryMode", 'pricePerHour', a."pricePerHour"
    ),
    "commissionPolicySnapshot" = jsonb_build_object(
      'version', 'mvp-12-percent-v1', 'rateBps', 1200, 'currency', 'IRR'
    ),
    "learnerSnapshot" = jsonb_build_object(
      'id', learner.id, 'name', learner.name, 'username', learner.username
    ),
    "priceSnapshot" = jsonb_build_object(
      'currency', 'IRR', 'amount', b."priceTotal",
      'commission', b.commission, 'tutorShare', b."tutorShare"
    ),
    "tutorSnapshot" = jsonb_build_object(
      'id', tutor.id, 'name', tutor.name, 'username', tutor.username
    )
FROM "Ad" a, "User" learner, "User" tutor
WHERE b."adId" = a.id
  AND b."learnerId" = learner.id
  AND b."tutorId" = tutor.id;

ALTER TABLE "Booking"
  ALTER COLUMN "adSnapshot" SET NOT NULL,
  ALTER COLUMN "commissionPolicySnapshot" SET NOT NULL,
  ALTER COLUMN "learnerSnapshot" SET NOT NULL,
  ALTER COLUMN "priceSnapshot" SET NOT NULL,
  ALTER COLUMN "tutorSnapshot" SET NOT NULL;

-- AlterTable
ALTER TABLE "Review" ADD COLUMN     "deletedAt" TIMESTAMPTZ(6),
ADD COLUMN     "moderationReason" TEXT,
ADD COLUMN     "status" TEXT NOT NULL DEFAULT 'visible';

-- AlterTable
ALTER TABLE "Resource" ADD COLUMN     "deletedAt" TIMESTAMPTZ(6),
ADD COLUMN     "moderationReason" TEXT,
ADD COLUMN     "status" TEXT NOT NULL DEFAULT 'pending';

-- AlterTable
ALTER TABLE "Payment" ADD COLUMN     "createdById" UUID,
ADD COLUMN     "idempotencyKey" TEXT,
ADD COLUMN     "payloadHash" TEXT;

-- AlterTable
ALTER TABLE "ResourceOrder"
  ADD COLUMN "buyerSnapshot" JSONB,
  ADD COLUMN "commissionPolicySnapshot" JSONB,
  ADD COLUMN "createdById" UUID,
  ADD COLUMN "priceSnapshot" JSONB,
  ADD COLUMN "resourceSnapshot" JSONB,
  ADD COLUMN "sellerSnapshot" JSONB;

UPDATE "ResourceOrder" o
SET "buyerSnapshot" = jsonb_build_object(
      'id', buyer.id, 'name', buyer.name, 'username', buyer.username
    ),
    "commissionPolicySnapshot" = jsonb_build_object(
      'version', 'resource-v1', 'rateBps', 0, 'currency', 'IRR'
    ),
    "priceSnapshot" = jsonb_build_object(
      'currency', 'IRR', 'amount', o.price
    ),
    "resourceSnapshot" = jsonb_build_object(
      'id', r.id, 'title', r.title, 'course', r.course, 'type', r.type
    ),
    "sellerSnapshot" = jsonb_build_object(
      'id', seller.id, 'name', seller.name, 'username', seller.username
    )
FROM "Resource" r, "User" buyer, "User" seller
WHERE o."resourceId" = r.id
  AND o."buyerId" = buyer.id
  AND r."sellerId" = seller.id;

ALTER TABLE "ResourceOrder"
  ALTER COLUMN "buyerSnapshot" SET NOT NULL,
  ALTER COLUMN "commissionPolicySnapshot" SET NOT NULL,
  ALTER COLUMN "priceSnapshot" SET NOT NULL,
  ALTER COLUMN "resourceSnapshot" SET NOT NULL,
  ALTER COLUMN "sellerSnapshot" SET NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "Payment_idempotencyKey_key" ON "Payment"("idempotencyKey");

-- AddForeignKey
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ResourceOrder" ADD CONSTRAINT "ResourceOrder_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE OR REPLACE FUNCTION prevent_id_mutation() RETURNS trigger AS $$
BEGIN
  IF NEW."id" IS DISTINCT FROM OLD."id" THEN
    RAISE EXCEPTION 'Primary identifiers are immutable';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DO $$
DECLARE
  table_name TEXT;
BEGIN
  FOREACH table_name IN ARRAY ARRAY[
    'University', 'UniversityAlias', 'UniversitySuggestion', 'User',
    'EmailVerification', 'Course', 'Ad', 'Booking', 'Review', 'Resource',
    'Payment', 'LedgerEntry', 'Notification', 'Report', 'ResourceOrder',
    'Session', 'PasswordReset', 'AuditLog', 'Role', 'UserRole', 'Consent',
    'ModerationAction', 'PaymentAttempt', 'FinancialTransaction',
    'LedgerAccount', 'LedgerTransaction', 'LedgerPosting', 'PayoutAccount',
    'PayoutRequest', 'ReviewRevision', 'ResourceFile', 'Entitlement'
  ]
  LOOP
    EXECUTE format(
      'CREATE TRIGGER %I BEFORE UPDATE OF "id" ON %I FOR EACH ROW EXECUTE FUNCTION prevent_id_mutation()',
      'immutable_' || table_name || '_id',
      table_name
    );
  END LOOP;
END;
$$;
