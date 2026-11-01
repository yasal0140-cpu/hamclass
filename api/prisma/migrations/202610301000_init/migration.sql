-- PostgreSQL extensions used by the initial schema.
CREATE EXTENSION IF NOT EXISTS citext;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Create tables in dependency order

CREATE TABLE "University" (
  id        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name      VARCHAR(255) NOT NULL UNIQUE,
  slug      VARCHAR(255) NOT NULL UNIQUE,
  city      VARCHAR(255),
  country   VARCHAR(100) NOT NULL DEFAULT 'Iran',
  isActive  BOOLEAN NOT NULL DEFAULT true,
  createdAt TIMESTAMPTZ NOT NULL DEFAULT now(),
  updatedAt TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE "User" (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name          VARCHAR(255),
  email         CITEXT NOT NULL UNIQUE,
  username      CITEXT NOT NULL UNIQUE,
  university    VARCHAR(255) DEFAULT 'University of Tehran',
  major         VARCHAR(255),
  biography     TEXT,
  photo         VARCHAR(500) DEFAULT '',
  role          VARCHAR(50) NOT NULL DEFAULT 'user',
  passwordHash  VARCHAR(255),
  emailVerified BOOLEAN NOT NULL DEFAULT false,
  universityId  UUID REFERENCES "University"(id),
  createdAt     TIMESTAMPTZ NOT NULL DEFAULT now(),
  updatedAt     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE "EmailVerification" (
  id        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  userId    UUID NOT NULL REFERENCES "User"(id),
  token     VARCHAR(255) NOT NULL UNIQUE,
  expiresAt TIMESTAMPTZ NOT NULL,
  used      BOOLEAN NOT NULL DEFAULT false,
  createdAt TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE "Course" (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title       VARCHAR(255) NOT NULL,
  code        VARCHAR(100),
  universityId UUID NOT NULL REFERENCES "University"(id),
  isActive    BOOLEAN NOT NULL DEFAULT true,
  createdAt   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updatedAt   TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (universityId, title)
);

CREATE TABLE "Ad" (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  userId      UUID NOT NULL REFERENCES "User"(id),
  university  VARCHAR(255) NOT NULL,
  courseTitle VARCHAR(255) NOT NULL,
  pricePerHour INTEGER NOT NULL,
  deliveryMode VARCHAR(50) NOT NULL,
  status      VARCHAR(50) NOT NULL DEFAULT 'active',
  createdAt   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updatedAt   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE "Booking" (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  learnerId    UUID NOT NULL REFERENCES "User"(id),
  tutorId      UUID NOT NULL REFERENCES "User"(id),
  adId         UUID NOT NULL REFERENCES "Ad"(id),
  status       VARCHAR(50) NOT NULL,
  startTime    TIMESTAMPTZ NOT NULL,
  endTime      TIMESTAMPTZ NOT NULL,
  priceTotal   INTEGER NOT NULL,
  commission   INTEGER NOT NULL,
  tutorShare   INTEGER NOT NULL,
  refundAmount INTEGER,
  tutorRelease INTEGER,
  createdAt    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updatedAt    TIMESTAMPTZ NOT NULL DEFAULT now(),
  reviewId     UUID UNIQUE
);

CREATE TABLE "Review" (
  id        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  bookingId UUID NOT NULL UNIQUE REFERENCES "Booking"(id),
  tutorId   UUID NOT NULL REFERENCES "User"(id),
  rating    INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
  comment   TEXT,
  createdAt TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE "Resource" (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sellerId    UUID NOT NULL REFERENCES "User"(id),
  title       VARCHAR(255) NOT NULL,
  course      VARCHAR(255) NOT NULL,
  type        VARCHAR(50) NOT NULL,
  condition   VARCHAR(50) NOT NULL,
  price       INTEGER NOT NULL,
  stock       INTEGER NOT NULL,
  description TEXT,
  isDigital   BOOLEAN NOT NULL DEFAULT true,
  createdAt   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updatedAt   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE "Payment" (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  bookingId    UUID UNIQUE REFERENCES "Booking"(id),
  type         VARCHAR(50) NOT NULL,
  amount       INTEGER NOT NULL,
  commission   INTEGER NOT NULL,
  tutorShare   INTEGER NOT NULL,
  status       VARCHAR(50) NOT NULL,
  gatewayFee   INTEGER,
  provider     VARCHAR(100) NOT NULL,
  providerRef  VARCHAR(255),
  createdAt    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updatedAt    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE "LedgerEntry" (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  userId     UUID NOT NULL REFERENCES "User"(id),
  type       VARCHAR(50) NOT NULL,
  amount     INTEGER NOT NULL,
  description TEXT NOT NULL,
  relatedId  UUID,
  relatedType VARCHAR(50),
  createdAt  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE "Notification" (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  userId     UUID NOT NULL REFERENCES "User"(id),
  type       VARCHAR(50) NOT NULL,
  title      VARCHAR(255) NOT NULL,
  message    TEXT NOT NULL,
  read       BOOLEAN NOT NULL DEFAULT false,
  createdAt  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE "Settings" (
  key   VARCHAR(255) PRIMARY KEY,
  value VARCHAR(255) NOT NULL
);

CREATE TABLE "Report" (
  id        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reporterId UUID NOT NULL REFERENCES "User"(id),
  targetType VARCHAR(50) NOT NULL,
  targetId   UUID NOT NULL,
  reason     TEXT NOT NULL,
  status     VARCHAR(50) NOT NULL DEFAULT 'open',
  createdAt  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE "ResourceOrder" (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  buyerId     UUID NOT NULL REFERENCES "User"(id),
  resourceId  UUID NOT NULL REFERENCES "Resource"(id),
  status      VARCHAR(50) NOT NULL DEFAULT 'pending',
  price       INTEGER NOT NULL,
  paymentId   UUID UNIQUE REFERENCES "Payment"(id),
  createdAt   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updatedAt   TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Indexes
CREATE INDEX idx_ledgerentry_userid_createdat ON "LedgerEntry"(userId, createdAt);
CREATE INDEX idx_ad_userid ON "Ad"(userId);
CREATE INDEX idx_booking_learnerid ON "Booking"(learnerId);
CREATE INDEX idx_booking_tutorid ON "Booking"(tutorId);
CREATE INDEX idx_booking_adid ON "Booking"(adId);
CREATE INDEX idx_review_bookingid ON "Review"(bookingId);
CREATE INDEX idx_resource_sellerid ON "Resource"(sellerId);
CREATE INDEX idx_payment_bookingid ON "Payment"(bookingId);
CREATE INDEX idx_notification_userid ON "Notification"(userId);
CREATE INDEX idx_user_email ON "User"(email);
CREATE INDEX idx_user_username ON "User"(username);
CREATE INDEX idx_emailverification_userid ON "EmailVerification"(userId);
CREATE INDEX idx_emailverification_token ON "EmailVerification"(token);
CREATE INDEX idx_report_reporterid ON "Report"(reporterId);
CREATE INDEX idx_report_target ON "Report"(targetType, targetId);
CREATE INDEX idx_resourceorder_buyerid ON "ResourceOrder"(buyerId);
CREATE INDEX idx_resourceorder_resourceid ON "ResourceOrder"(resourceId);
-- Create Session and PasswordReset tables (AUTH-4: password recovery)
CREATE TABLE "Session" (
  id        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  userId    UUID NOT NULL REFERENCES "User"(id),
  token     VARCHAR(255) NOT NULL UNIQUE,
  expiresAt TIMESTAMPTZ NOT NULL,
  createdAt TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE "PasswordReset" (
  id        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  userId    UUID NOT NULL REFERENCES "User"(id),
  token     VARCHAR(255) NOT NULL UNIQUE,
  expiresAt TIMESTAMPTZ NOT NULL,
  used      BOOLEAN NOT NULL DEFAULT false,
  createdAt TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_session_userid ON "Session"(userId);
CREATE INDEX idx_session_token ON "Session"(token);
CREATE INDEX idx_passwordreset_userid ON "PasswordReset"(userId);
CREATE INDEX idx_passwordreset_token ON "PasswordReset"(token);

-- Create AuditLog table for audit trail
CREATE TABLE "AuditLog" (
  id        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  userId    UUID NOT NULL REFERENCES "User"(id),
  action    VARCHAR(100) NOT NULL,
  targetType VARCHAR(100),
  targetId   UUID,
  details   TEXT,
  createdAt TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_auditlog_userid ON "AuditLog"(userId);
CREATE INDEX idx_auditlog_createdat ON "AuditLog"(createdAt);
CREATE INDEX idx_auditlog_target ON "AuditLog"(targetType, targetId);
