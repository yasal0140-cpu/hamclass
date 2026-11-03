-- Ad states and fields migration
-- Adds new optional ad fields, commission snapshot, view count, and changes default status to draft

ALTER TABLE "Ad" ADD COLUMN "normalizedCourseTitle" TEXT;
ALTER TABLE "Ad" ADD COLUMN "description" TEXT;
ALTER TABLE "Ad" ADD COLUMN "topics" TEXT;
ALTER TABLE "Ad" ADD COLUMN "city" TEXT;
ALTER TABLE "Ad" ADD COLUMN "availabilityText" TEXT;
ALTER TABLE "Ad" ADD COLUMN "level" TEXT;
ALTER TABLE "Ad" ADD COLUMN "commissionSnapshot" INTEGER NOT NULL DEFAULT 12;
ALTER TABLE "Ad" ADD COLUMN "viewCount" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Ad" ALTER COLUMN "status" SET DEFAULT 'draft';
