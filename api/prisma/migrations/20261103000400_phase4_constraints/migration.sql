-- CreateTable
CREATE TABLE "PaymentCallback" (
    "id" UUID NOT NULL,
    "paymentId" UUID NOT NULL,
    "provider" TEXT NOT NULL,
    "providerRef" TEXT NOT NULL,
    "eventType" TEXT NOT NULL,
    "idempotencyKey" TEXT NOT NULL,
    "payloadHash" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'received',
    "receivedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "processedAt" TIMESTAMPTZ(6),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PaymentCallback_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PaymentCallback_idempotencyKey_key" ON "PaymentCallback"("idempotencyKey");

-- CreateIndex
CREATE INDEX "PaymentCallback_provider_providerRef_idx" ON "PaymentCallback"("provider", "providerRef");

-- CreateIndex
CREATE INDEX "PaymentCallback_status_createdAt_idx" ON "PaymentCallback"("status", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Payment_provider_providerRef_key" ON "Payment"("provider", "providerRef");

-- AddForeignKey
ALTER TABLE "PaymentCallback" ADD CONSTRAINT "PaymentCallback_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES "Payment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE UNIQUE INDEX "User_email_normalized_key"
  ON "User" (lower(btrim("email"::text)));
CREATE UNIQUE INDEX "User_username_normalized_key"
  ON "User" (lower(btrim("username"::text)));

ALTER TABLE "Ad"
  ADD CONSTRAINT "Ad_pricePerHour_positive_check"
  CHECK ("pricePerHour" > 0);

ALTER TABLE "Booking"
  ADD CONSTRAINT "Booking_money_check"
  CHECK (
    "priceTotal" > 0
    AND commission >= 0
    AND "tutorShare" >= 0
    AND "priceTotal" = commission + "tutorShare"
    AND ("refundAmount" IS NULL OR ("refundAmount" >= 0 AND "refundAmount" <= "priceTotal"))
    AND ("tutorRelease" IS NULL OR ("tutorRelease" >= 0 AND "tutorRelease" <= "priceTotal"))
  );

ALTER TABLE "Payment"
  ADD CONSTRAINT "Payment_money_check"
  CHECK (
    amount > 0
    AND commission >= 0
    AND "tutorShare" >= 0
    AND amount = commission + "tutorShare"
    AND ("gatewayFee" IS NULL OR "gatewayFee" >= 0)
  );

ALTER TABLE "Resource"
  ADD CONSTRAINT "Resource_price_stock_check"
  CHECK (price > 0 AND stock >= 0);

ALTER TABLE "ResourceOrder"
  ADD CONSTRAINT "ResourceOrder_price_positive_check"
  CHECK (price > 0);

ALTER TABLE "PayoutRequest"
  ADD CONSTRAINT "PayoutRequest_amount_positive_check"
  CHECK (amount > 0);

ALTER TABLE "FinancialTransaction"
  ADD CONSTRAINT "FinancialTransaction_amount_positive_check"
  CHECK (amount > 0);

ALTER TABLE "ReviewRevision"
  ADD CONSTRAINT "ReviewRevision_rating_range_check"
  CHECK (rating BETWEEN 1 AND 5);
