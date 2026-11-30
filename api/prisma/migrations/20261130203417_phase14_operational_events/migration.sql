-- CreateTable
CREATE TABLE "OperationalEvent" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "outcome" TEXT NOT NULL,
    "severity" TEXT NOT NULL DEFAULT 'warning',
    "value" INTEGER,
    "details" TEXT,
    "occurredAt" TIMESTAMPTZ(6) NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OperationalEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "OperationalEvent_name_occurredAt_idx" ON "OperationalEvent"("name", "occurredAt");

-- CreateIndex
CREATE INDEX "OperationalEvent_occurredAt_idx" ON "OperationalEvent"("occurredAt");
