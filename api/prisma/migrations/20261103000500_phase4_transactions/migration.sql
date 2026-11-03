-- AlterTable
ALTER TABLE "ResourceOrder" ADD COLUMN "idempotencyKey" TEXT;

UPDATE "ResourceOrder"
SET "idempotencyKey" = 'resource-order:' || id::text
WHERE "idempotencyKey" IS NULL;

ALTER TABLE "ResourceOrder"
  ALTER COLUMN "idempotencyKey" SET NOT NULL;

-- CreateIndex
CREATE INDEX "Booking_tutorId_status_startTime_endTime_idx" ON "Booking"("tutorId", "status", "startTime", "endTime");

-- CreateIndex
CREATE UNIQUE INDEX "Booking_learnerId_adId_key" ON "Booking"("learnerId", "adId");

-- CreateIndex
CREATE UNIQUE INDEX "ResourceOrder_idempotencyKey_key" ON "ResourceOrder"("idempotencyKey");

-- CreateIndex
CREATE INDEX "ResourceOrder_resourceId_status_idx" ON "ResourceOrder"("resourceId", "status");

CREATE EXTENSION IF NOT EXISTS btree_gist;

ALTER TABLE "Booking"
  ADD CONSTRAINT "Booking_tutor_time_no_overlap"
  EXCLUDE USING gist (
    "tutorId" WITH =,
    tstzrange("startTime", "endTime", '[)') WITH &&
  )
  WHERE (
    upper(status) IN (
      'ACCEPTED', 'CONFIRMED', 'PAYMENT_PENDING', 'PAID',
      'COMPLETED', 'DISPUTED'
    )
  );
