INSERT INTO "LedgerAccount" (id, code, type)
VALUES
  (gen_random_uuid(), 'provider_clearing', 'asset'),
  (gen_random_uuid(), 'tutor_pending', 'liability'),
  (gen_random_uuid(), 'tutor_withdrawable', 'liability'),
  (gen_random_uuid(), 'platform_commission', 'revenue'),
  (gen_random_uuid(), 'provider_costs', 'expense'),
  (gen_random_uuid(), 'refunds', 'liability'),
  (gen_random_uuid(), 'holds', 'liability'),
  (gen_random_uuid(), 'payouts', 'liability')
ON CONFLICT (code) DO NOTHING;

ALTER TABLE "LedgerAccount"
  ADD CONSTRAINT "LedgerAccount_type_check"
  CHECK (type IN ('asset', 'liability', 'revenue', 'expense', 'equity'));

ALTER TABLE "LedgerPosting"
  ADD CONSTRAINT "LedgerPosting_amounts_check"
  CHECK (
    debit >= 0
    AND credit >= 0
    AND ((debit > 0 AND credit = 0) OR (credit > 0 AND debit = 0))
  );

CREATE OR REPLACE FUNCTION prevent_ledger_mutation() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'Ledger records are append-only; post a reversal instead';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "LedgerPosting_append_only"
  BEFORE UPDATE OR DELETE ON "LedgerPosting"
  FOR EACH ROW EXECUTE FUNCTION prevent_ledger_mutation();

CREATE TRIGGER "LedgerEntry_append_only"
  BEFORE UPDATE OR DELETE ON "LedgerEntry"
  FOR EACH ROW EXECUTE FUNCTION prevent_ledger_mutation();

CREATE TRIGGER "LedgerTransaction_append_only"
  BEFORE UPDATE OR DELETE ON "LedgerTransaction"
  FOR EACH ROW EXECUTE FUNCTION prevent_ledger_mutation();

CREATE OR REPLACE FUNCTION enforce_balanced_ledger_transaction() RETURNS trigger AS $$
DECLARE
  transaction_id UUID;
  posting_count BIGINT;
  debit_total BIGINT;
  credit_total BIGINT;
BEGIN
  IF TG_TABLE_NAME = 'LedgerTransaction' THEN
    transaction_id := NEW.id;
  ELSE
    transaction_id := NEW."transactionId";
  END IF;

  SELECT count(*), COALESCE(sum(debit), 0), COALESCE(sum(credit), 0)
    INTO posting_count, debit_total, credit_total
    FROM "LedgerPosting"
    WHERE "transactionId" = transaction_id;

  IF posting_count < 2 OR debit_total <> credit_total THEN
    RAISE EXCEPTION 'Ledger transaction % is not balanced', transaction_id;
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE CONSTRAINT TRIGGER "LedgerPosting_transaction_balanced"
  AFTER INSERT ON "LedgerPosting"
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION enforce_balanced_ledger_transaction();

CREATE CONSTRAINT TRIGGER "LedgerTransaction_balanced"
  AFTER INSERT ON "LedgerTransaction"
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION enforce_balanced_ledger_transaction();
