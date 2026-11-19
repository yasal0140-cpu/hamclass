-- Runs once when the named volume is initialized.
-- The trigram search indexes need pg_trgm; the Prisma migrations also create
-- it defensively with IF NOT EXISTS so an existing volume keeps working.
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS citext;
