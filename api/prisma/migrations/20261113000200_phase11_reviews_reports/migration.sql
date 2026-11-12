-- Phase 11 reviews and reports migration
-- Adds the review course snapshot, review visibility index, and the full
-- report workflow fields (category/severity/snapshot/resolution/dedup)

ALTER TABLE "Review" ADD COLUMN "courseSnapshot" TEXT;

CREATE INDEX "Review_tutorId_status_idx" ON "Review"("tutorId", "status");

ALTER TABLE "Report" ADD COLUMN "category" TEXT NOT NULL DEFAULT 'other';
ALTER TABLE "Report" ADD COLUMN "severity" TEXT NOT NULL DEFAULT 'normal';
ALTER TABLE "Report" ADD COLUMN "explanation" TEXT;
ALTER TABLE "Report" ADD COLUMN "targetSnapshot" JSONB;
ALTER TABLE "Report" ADD COLUMN "resolvedAt" TIMESTAMPTZ(6);
ALTER TABLE "Report" ADD COLUMN "resolvedById" UUID;
ALTER TABLE "Report" ADD COLUMN "resolutionNote" TEXT;
ALTER TABLE "Report" ADD COLUMN "updatedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP;

CREATE UNIQUE INDEX "Report_reporterId_targetType_targetId_key" ON "Report"("reporterId", "targetType", "targetId");
CREATE INDEX "Report_status_severity_createdAt_idx" ON "Report"("status", "severity", "createdAt");
CREATE INDEX "Report_targetType_targetId_idx" ON "Report"("targetType", "targetId");
