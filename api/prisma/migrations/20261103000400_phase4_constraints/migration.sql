-- Phase 4 database-level invariants that Prisma cannot express:
-- immutable primary keys, money/status CHECK constraints, normalized-case
-- uniqueness for login fields, and the fixed application roles.
-- All table/column names are quoted exactly as schema.prisma defines them.

-- ------------------------------------------------------------- immutable ids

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

-- ------------------------------------------------------- normalized uniqueness

CREATE UNIQUE INDEX "User_email_normalized_key"
  ON "User" (lower(btrim("email"::text)));
CREATE UNIQUE INDEX "User_username_normalized_key"
  ON "User" (lower(btrim("username"::text)));

-- -------------------------------------------------------------- CHECK rules

ALTER TABLE "Review"
  ADD CONSTRAINT "Review_rating_check"
  CHECK (rating >= 1 AND rating <= 5);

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

ALTER TABLE "PayoutRequest"
  ADD CONSTRAINT "PayoutRequest_amount_positive_check"
  CHECK (amount > 0);

ALTER TABLE "FinancialTransaction"
  ADD CONSTRAINT "FinancialTransaction_amount_positive_check"
  CHECK (amount > 0);

ALTER TABLE "ReviewRevision"
  ADD CONSTRAINT "ReviewRevision_rating_range_check"
  CHECK (rating BETWEEN 1 AND 5);

ALTER TABLE "Resource"
  ADD CONSTRAINT "Resource_status_check"
  CHECK ("status" IN ('draft', 'published', 'hidden', 'rejected', 'sold_out', 'deleted'));
ALTER TABLE "Resource"
  ADD CONSTRAINT "Resource_price_check"
  CHECK ("price" >= 1000 AND "price" <= 10000000);
ALTER TABLE "Resource"
  ADD CONSTRAINT "Resource_stock_check"
  CHECK ("stock" IS NULL OR "stock" >= 0);
ALTER TABLE "Resource"
  ADD CONSTRAINT "Resource_commission_check"
  CHECK ("commissionSnapshot" >= 0 AND "commissionSnapshot" <= 100);

ALTER TABLE "ResourceFile"
  ADD CONSTRAINT "ResourceFile_status_check"
  CHECK ("status" IN ('quarantined', 'clean', 'rejected'));
ALTER TABLE "ResourceFile"
  ADD CONSTRAINT "ResourceFile_size_check"
  CHECK ("sizeBytes" >= 0);

ALTER TABLE "ResourceOrder"
  ADD CONSTRAINT "ResourceOrder_status_check"
  CHECK ("status" IN ('new', 'pending', 'paid', 'completed', 'cancelled'));
ALTER TABLE "ResourceOrder"
  ADD CONSTRAINT "ResourceOrder_price_positive_check"
  CHECK (price > 0);
ALTER TABLE "ResourceOrder"
  ADD CONSTRAINT "ResourceOrder_money_check"
  CHECK ("commission" >= 0 AND "sellerShare" >= 0);

ALTER TABLE "Entitlement"
  ADD CONSTRAINT "Entitlement_status_check"
  CHECK ("status" IN ('active', 'revoked'));

-- ------------------------------------------------------------- fixed roles

INSERT INTO "Role" ("id", "name")
VALUES
  ('00000000-0000-4000-8000-000000000101', 'user'),
  ('00000000-0000-4000-8000-000000000102', 'moderator'),
  ('00000000-0000-4000-8000-000000000103', 'finance-admin'),
  ('00000000-0000-4000-8000-000000000104', 'super-admin')
ON CONFLICT ("name") DO NOTHING;
