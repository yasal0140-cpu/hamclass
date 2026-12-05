-- FinancialTransaction is finance audit evidence: application code only
-- inserts rows, and corrections are posted as new transactions. Prevent
-- updates and deletes at the database layer so an application bug or manual
-- SQL session cannot rewrite finance history. (LedgerPosting/LedgerTransaction
-- and AuditLog already have their own append-only triggers.)
CREATE OR REPLACE FUNCTION "hamclass_financial_transaction_immutable"()
RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'FinancialTransaction is append-only; post a reversal instead';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS "FinancialTransaction_append_only" ON "FinancialTransaction";
CREATE TRIGGER "FinancialTransaction_append_only"
BEFORE UPDATE OR DELETE ON "FinancialTransaction"
FOR EACH ROW EXECUTE FUNCTION "hamclass_financial_transaction_immutable"();
