-- Phase 10 payment and payout fields migration
-- Adds the resource-order payment link and finance payout fields

ALTER TABLE "Payment" ADD COLUMN "resourceOrderId" UUID;

CREATE UNIQUE INDEX "Payment_resourceOrderId_key" ON "Payment"("resourceOrderId");

ALTER TABLE "PayoutRequest" ADD COLUMN "providerRef" TEXT;
ALTER TABLE "PayoutRequest" ADD COLUMN "moderationReason" TEXT;
