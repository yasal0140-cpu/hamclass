-- Preserve university text while migrating ads to approved university IDs.
BEGIN;

INSERT INTO "University" (name, slug, city, country)
VALUES ('University of Tehran', 'university-of-tehran', 'Tehran', 'Iran')
ON CONFLICT DO NOTHING;

INSERT INTO "University" (name, slug, city, country)
SELECT DISTINCT ON (lower(trim(a.university)))
  trim(a.university),
  'legacy-' || substr(md5(lower(trim(a.university))), 1, 16),
  'Tehran',
  'Iran'
FROM "Ad" a
WHERE a.university IS NOT NULL
  AND trim(a.university) <> ''
  AND NOT EXISTS (
    SELECT 1 FROM "University" u WHERE lower(u.name) = lower(trim(a.university))
  )
ORDER BY lower(trim(a.university)), trim(a.university);

ALTER TABLE "Ad" ADD COLUMN "universityId" UUID;
UPDATE "Ad" a
SET "universityId" = u.id
FROM "University" u
WHERE lower(u.name) = lower(trim(a.university));

UPDATE "Ad" a
SET "universityId" = u.id
FROM "University" u
WHERE a."universityId" IS NULL
  AND u.slug = 'university-of-tehran';

ALTER TABLE "Ad"
  ALTER COLUMN university DROP NOT NULL,
  ALTER COLUMN "universityId" SET NOT NULL,
  ADD CONSTRAINT "Ad_universityId_fkey"
    FOREIGN KEY ("universityId") REFERENCES "University"(id);
CREATE INDEX "Ad_universityId_idx" ON "Ad"("universityId");

CREATE TABLE "UniversityAlias" (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "universityId" UUID NOT NULL REFERENCES "University"(id) ON DELETE CASCADE,
  name           VARCHAR(255) NOT NULL,
  "normalizedName" VARCHAR(255) NOT NULL UNIQUE,
  "createdAt"    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX "UniversityAlias_universityId_idx"
  ON "UniversityAlias"("universityId");

INSERT INTO "UniversityAlias" ("universityId", name, "normalizedName")
SELECT id, name, lower(trim(name))
FROM "University"
ON CONFLICT ("normalizedName") DO NOTHING;

CREATE TABLE "UniversitySuggestion" (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name                  VARCHAR(255) NOT NULL,
  "normalizedName"      VARCHAR(255) NOT NULL,
  city                  VARCHAR(255),
  country               VARCHAR(100) NOT NULL DEFAULT 'Iran',
  reason                TEXT,
  status                VARCHAR(50) NOT NULL DEFAULT 'pending',
  "reviewReason"        TEXT,
  "submittedById"       UUID NOT NULL REFERENCES "User"(id),
  "reviewedById"        UUID REFERENCES "User"(id),
  "approvedUniversityId" UUID REFERENCES "University"(id),
  "createdAt"           TIMESTAMPTZ NOT NULL DEFAULT now(),
  "updatedAt"           TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX "UniversitySuggestion_normalizedName_status_idx"
  ON "UniversitySuggestion"("normalizedName", status);
CREATE INDEX "UniversitySuggestion_status_createdAt_idx"
  ON "UniversitySuggestion"(status, "createdAt");

COMMIT;
