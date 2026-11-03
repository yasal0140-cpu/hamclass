INSERT INTO "Role" ("id", "name")
VALUES
  ('00000000-0000-4000-8000-000000000101', 'user'),
  ('00000000-0000-4000-8000-000000000102', 'moderator'),
  ('00000000-0000-4000-8000-000000000103', 'finance-admin'),
  ('00000000-0000-4000-8000-000000000104', 'super-admin')
ON CONFLICT ("name") DO NOTHING;

UPDATE "User"
SET "status" = 'suspended', "role" = 'user'
WHERE "role" = 'suspended';

INSERT INTO "UserRole" ("id", "userId", "roleId")
SELECT
  gen_random_uuid(),
  "User"."id",
  "Role"."id"
FROM "User"
JOIN "Role" ON "Role"."name" = CASE
  WHEN "User"."role" = 'admin' THEN 'super-admin'
  WHEN "User"."role" IN ('moderator', 'finance-admin', 'super-admin')
    THEN "User"."role"
  ELSE 'user'
END
WHERE NOT EXISTS (
  SELECT 1
  FROM "UserRole"
  WHERE "UserRole"."userId" = "User"."id"
    AND "UserRole"."roleId" = "Role"."id"
);
