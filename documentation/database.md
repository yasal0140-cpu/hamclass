# Database Design

**Project:** Student Tutoring and Networking Platform (Phase 1 / MVP)
**Database:** PostgreSQL 15+
**Status:** Proposal for review

---

## 1. Overview

The database stores users, universities and courses, tutoring ads, class bookings, payments with an append-only ledger, ratings, and the course-resource marketplace. PostgreSQL is chosen for transactions, constraints, and relational integrity, which matter most for bookings and money.

### 1.1 Conventions

| Topic | Convention |
|---|---|
| Primary keys | `uuid` generated with `gen_random_uuid()` |
| Money | Integer in **minor units** (for example cents). Never floats. Currency stored as ISO 4217 code |
| Time | `timestamptz`, always stored in UTC |
| Soft delete | `deleted_at` on ads, listings, reviews, users. Money tables are never deleted |
| Naming | `snake_case`, plural table names, `*_id` foreign keys |
| Text matching | `citext` for email and username; normalized columns for search |
| Enums | PostgreSQL enum types for stable status sets |
| Audit | `created_at` and `updated_at` on all main tables; sensitive actions go to `audit_log` |
| Integrity | Foreign keys, `CHECK` constraints, and unique constraints enforce rules even if the app has a bug |

### 1.2 Module Ownership

| Module | Tables |
|---|---|
| Auth | `users`, `sessions`, `email_verifications`, `password_resets` |
| Universities and courses | `universities`, `courses` |
| Ads | `tutor_ads`, `tutor_availability` |
| Booking | `booking_requests` |
| Payments | `payments`, `webhook_events`, `wallets`, `ledger_entries`, `payout_requests` |
| Reviews | `reviews` |
| Marketplace | `resource_listings`, `resource_images`, `resource_orders` |
| Moderation | `reports`, `audit_log` |
| System | `settings`, `email_outbox` |

---

## 2. Entity Relationship Diagram

```mermaid
erDiagram
    universities ||--o{ users : "studies at"
    universities ||--o{ courses : "offers"
    users ||--o{ tutor_ads : "posts"
    courses ||--o{ tutor_ads : "about"
    universities ||--o{ tutor_ads : "tutor from"
    tutor_ads ||--o{ tutor_availability : "has"
    tutor_ads ||--o{ booking_requests : "receives"
    users ||--o{ booking_requests : "requests as learner"
    booking_requests ||--o{ payments : "paid by"
    booking_requests ||--o| reviews : "reviewed by"
    users ||--o| wallets : "owns"
    wallets ||--o{ ledger_entries : "records"
    payments ||--o{ ledger_entries : "creates"
    wallets ||--o{ payout_requests : "requests"
    users ||--o{ resource_listings : "sells"
    courses ||--o{ resource_listings : "for"
    resource_listings ||--o{ resource_images : "has"
    resource_listings ||--o{ resource_orders : "ordered as"
    users ||--o{ resource_orders : "buys"
    resource_orders ||--o{ payments : "paid by"
    users ||--o{ reports : "files"
    users ||--o{ sessions : "has"
```

---

## 3. Setup: Extensions and Types

```sql
-- Extensions
CREATE EXTENSION IF NOT EXISTS citext;      -- case-insensitive email/username
CREATE EXTENSION IF NOT EXISTS pg_trgm;     -- fuzzy / typo-tolerant search
CREATE EXTENSION IF NOT EXISTS btree_gist;  -- exclusion constraint for double booking
CREATE EXTENSION IF NOT EXISTS pgcrypto;    -- gen_random_uuid() on older versions

-- Enums
CREATE TYPE user_role        AS ENUM ('user', 'admin');
CREATE TYPE user_status      AS ENUM ('active', 'suspended', 'deleted');
CREATE TYPE approval_status  AS ENUM ('pending', 'approved', 'rejected');
CREATE TYPE delivery_mode    AS ENUM ('online', 'in_person', 'both');
CREATE TYPE study_level      AS ENUM ('bachelor', 'master', 'phd', 'other');
CREATE TYPE ad_status        AS ENUM ('active', 'paused', 'hidden', 'deleted');
CREATE TYPE booking_status   AS ENUM (
  'pending',      -- learner requested, tutor has not answered
  'countered',    -- tutor proposed another time, learner must answer
  'accepted',     -- tutor accepted, waiting for payment
  'paid',         -- payment held in escrow
  'completed',    -- class held, funds released or releasable
  'cancelled',
  'declined',
  'expired',
  'disputed'
);
CREATE TYPE payment_status   AS ENUM (
  'created', 'processing', 'succeeded', 'failed',
  'refunded', 'partially_refunded', 'disputed'
);
CREATE TYPE payment_kind     AS ENUM ('class', 'resource');
CREATE TYPE ledger_bucket    AS ENUM ('pending', 'available');
CREATE TYPE ledger_type      AS ENUM (
  'escrow_hold',      -- seller share held after payment
  'escrow_release',   -- moved from pending to available
  'commission',       -- platform fee
  'refund',           -- reversal after refund
  'payout',           -- withdrawal to the seller
  'adjustment'        -- manual admin correction (always with audit_log)
);
CREATE TYPE payout_status    AS ENUM ('requested', 'processing', 'paid', 'rejected', 'failed');
CREATE TYPE listing_type     AS ENUM ('physical', 'digital');
CREATE TYPE item_condition   AS ENUM ('new', 'like_new', 'good', 'worn');
CREATE TYPE listing_status   AS ENUM ('active', 'sold', 'hidden', 'deleted');
CREATE TYPE order_status     AS ENUM (
  'pending_payment', 'paid', 'shipped', 'delivered', 'completed', 'cancelled', 'refunded', 'disputed'
);
CREATE TYPE handover_method  AS ENUM ('in_person', 'shipping', 'download');
CREATE TYPE report_target    AS ENUM ('ad', 'review', 'user', 'resource');
CREATE TYPE report_status    AS ENUM ('open', 'reviewing', 'resolved', 'dismissed');
```

---

## 4. Tables

### 4.1 Universities and Courses

```sql
CREATE TABLE universities (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name             text NOT NULL,
  normalized_name  text NOT NULL UNIQUE,            -- lowercased, unified characters, no diacritics
  city             text,
  country_code     char(2),
  status           approval_status NOT NULL DEFAULT 'approved',
  suggested_by     uuid,                            -- FK added after users table
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX universities_name_trgm_idx ON universities USING gin (normalized_name gin_trgm_ops);

CREATE TABLE courses (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  university_id    uuid REFERENCES universities(id) ON DELETE RESTRICT,  -- NULL = generic course name
  title            text NOT NULL,
  normalized_title text NOT NULL,
  code             text,                                                 -- optional course code
  status           approval_status NOT NULL DEFAULT 'approved',
  created_at       timestamptz NOT NULL DEFAULT now(),
  UNIQUE (university_id, normalized_title)
);

CREATE INDEX courses_title_trgm_idx ON courses USING gin (normalized_title gin_trgm_ops);
```

### 4.2 Users and Authentication

```sql
CREATE TABLE users (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name               text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 100),
  email              citext NOT NULL UNIQUE,
  username           citext NOT NULL UNIQUE
                       CHECK (username ~ '^[A-Za-z0-9_.]{3,30}$'),
  password_hash      text,                                -- argon2; NULL if social login later
  email_verified_at  timestamptz,
  university_id      uuid REFERENCES universities(id),
  major              text,
  bio                text CHECK (char_length(bio) <= 500),
  avatar_key         text,                                -- object storage key
  role               user_role   NOT NULL DEFAULT 'user',
  status             user_status NOT NULL DEFAULT 'active',
  -- denormalized reputation (kept in sync by trigger, see section 6)
  tutor_rating_avg   numeric(3,2) NOT NULL DEFAULT 0,
  tutor_rating_count integer      NOT NULL DEFAULT 0,
  classes_taught     integer      NOT NULL DEFAULT 0,
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now(),
  deleted_at         timestamptz
);

ALTER TABLE universities
  ADD CONSTRAINT universities_suggested_by_fk FOREIGN KEY (suggested_by) REFERENCES users(id);

CREATE INDEX users_university_idx ON users (university_id);

CREATE TABLE sessions (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id        uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash     text NOT NULL UNIQUE,                    -- store only a hash of the session token
  user_agent     text,
  ip_address     inet,
  expires_at     timestamptz NOT NULL,
  created_at     timestamptz NOT NULL DEFAULT now(),
  revoked_at     timestamptz
);
CREATE INDEX sessions_user_idx ON sessions (user_id);
CREATE INDEX sessions_expires_idx ON sessions (expires_at);

CREATE TABLE email_verifications (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash  text NOT NULL UNIQUE,
  expires_at  timestamptz NOT NULL,
  used_at     timestamptz,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE password_resets (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash  text NOT NULL UNIQUE,
  expires_at  timestamptz NOT NULL,
  used_at     timestamptz,
  created_at  timestamptz NOT NULL DEFAULT now()
);
```

### 4.3 Tutoring Ads

```sql
CREATE TABLE tutor_ads (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tutor_id          uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  university_id     uuid NOT NULL REFERENCES universities(id),     -- REQUIRED by product rules
  course_id         uuid REFERENCES courses(id),
  course_title      text NOT NULL CHECK (char_length(course_title) BETWEEN 2 AND 150),
  course_normalized text NOT NULL,
  description       text CHECK (char_length(description) <= 3000),
  topics            text[] NOT NULL DEFAULT '{}',
  hourly_price      integer NOT NULL CHECK (hourly_price > 0),     -- minor units
  currency          char(3) NOT NULL,
  mode              delivery_mode NOT NULL,
  city              text,
  level             study_level,
  status            ad_status NOT NULL DEFAULT 'active',
  -- denormalized review aggregates (maintained by trigger)
  rating_avg        numeric(3,2) NOT NULL DEFAULT 0,
  rating_count      integer      NOT NULL DEFAULT 0,
  view_count        integer      NOT NULL DEFAULT 0,
  search_vector     tsvector GENERATED ALWAYS AS (
                      to_tsvector('simple',
                        coalesce(course_title, '') || ' ' || coalesce(description, ''))
                    ) STORED,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now(),
  deleted_at        timestamptz
);

CREATE INDEX tutor_ads_university_status_idx ON tutor_ads (university_id, status);
CREATE INDEX tutor_ads_tutor_idx             ON tutor_ads (tutor_id);
CREATE INDEX tutor_ads_course_idx            ON tutor_ads (course_id);
CREATE INDEX tutor_ads_price_idx             ON tutor_ads (hourly_price);
CREATE INDEX tutor_ads_rating_idx            ON tutor_ads (rating_avg DESC, rating_count DESC);
CREATE INDEX tutor_ads_created_idx           ON tutor_ads (created_at DESC);
CREATE INDEX tutor_ads_search_idx            ON tutor_ads USING gin (search_vector);
CREATE INDEX tutor_ads_course_trgm_idx       ON tutor_ads USING gin (course_normalized gin_trgm_ops);
-- Partial index for the public listing page (only visible ads)
CREATE INDEX tutor_ads_public_idx ON tutor_ads (created_at DESC)
  WHERE status = 'active' AND deleted_at IS NULL;

CREATE TABLE tutor_availability (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ad_id       uuid NOT NULL REFERENCES tutor_ads(id) ON DELETE CASCADE,
  weekday     smallint NOT NULL CHECK (weekday BETWEEN 0 AND 6),   -- 0 = Sunday
  start_time  time NOT NULL,
  end_time    time NOT NULL,
  CHECK (end_time > start_time)
);
CREATE INDEX tutor_availability_ad_idx ON tutor_availability (ad_id);
```

### 4.4 Bookings

```sql
CREATE TABLE booking_requests (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ad_id              uuid NOT NULL REFERENCES tutor_ads(id),
  tutor_id           uuid NOT NULL REFERENCES users(id),            -- copied from ad for fast queries
  learner_id         uuid NOT NULL REFERENCES users(id),
  start_at           timestamptz NOT NULL,
  hours              numeric(4,2) NOT NULL CHECK (hours > 0 AND hours <= 12),
  end_at             timestamptz GENERATED ALWAYS AS
                       (start_at + (hours * interval '1 hour')) STORED,
  message            text CHECK (char_length(message) <= 1000),
  status             booking_status NOT NULL DEFAULT 'pending',
  proposed_start_at  timestamptz,                                   -- tutor counter-proposal
  price_per_hour     integer NOT NULL CHECK (price_per_hour > 0),   -- snapshot at request time
  currency           char(3) NOT NULL,
  total_amount       integer NOT NULL CHECK (total_amount > 0),     -- snapshot, minor units
  session_link       text,                                          -- shown only after payment
  expires_at         timestamptz,
  confirmed_at       timestamptz,                                   -- learner confirmation
  completed_at       timestamptz,
  cancelled_by       uuid REFERENCES users(id),
  cancel_reason      text,
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now(),
  CHECK (tutor_id <> learner_id),                                   -- cannot book own ad
  -- A tutor cannot have two confirmed classes that overlap in time
  CONSTRAINT no_double_booking EXCLUDE USING gist (
    tutor_id WITH =,
    tstzrange(start_at, end_at) WITH &&
  ) WHERE (status IN ('accepted', 'paid'))
);

CREATE INDEX booking_requests_learner_idx ON booking_requests (learner_id, status);
CREATE INDEX booking_requests_tutor_idx   ON booking_requests (tutor_id, status);
CREATE INDEX booking_requests_ad_idx      ON booking_requests (ad_id, start_at);
CREATE INDEX booking_requests_expiry_idx  ON booking_requests (expires_at)
  WHERE status IN ('pending', 'countered', 'accepted');
```

### 4.5 Payments, Wallets, and Ledger

```sql
CREATE TABLE payments (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind                payment_kind NOT NULL,
  booking_id          uuid REFERENCES booking_requests(id),
  resource_order_id   uuid,                                          -- FK added after resource_orders
  payer_id            uuid NOT NULL REFERENCES users(id),
  payee_id            uuid NOT NULL REFERENCES users(id),            -- tutor or seller
  currency            char(3) NOT NULL,
  amount_total        integer NOT NULL CHECK (amount_total > 0),     -- what the payer paid
  commission_amount   integer NOT NULL CHECK (commission_amount >= 0),
  seller_amount       integer NOT NULL CHECK (seller_amount >= 0),
  commission_rate_bp  integer NOT NULL CHECK (commission_rate_bp BETWEEN 0 AND 10000), -- basis points
  status              payment_status NOT NULL DEFAULT 'created',
  provider            text NOT NULL,                                 -- gateway name
  provider_ref        text UNIQUE,                                   -- gateway transaction id
  idempotency_key     text UNIQUE,
  failure_reason      text,
  paid_at             timestamptz,
  refunded_amount     integer NOT NULL DEFAULT 0 CHECK (refunded_amount >= 0),
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now(),
  -- Exactly one subject per payment
  CHECK ((kind = 'class'    AND booking_id IS NOT NULL AND resource_order_id IS NULL) OR
         (kind = 'resource' AND resource_order_id IS NOT NULL AND booking_id IS NULL)),
  -- Money must add up
  CHECK (commission_amount + seller_amount = amount_total),
  CHECK (refunded_amount <= amount_total)
);

CREATE INDEX payments_booking_idx ON payments (booking_id);
CREATE INDEX payments_order_idx   ON payments (resource_order_id);
CREATE INDEX payments_payer_idx   ON payments (payer_id, created_at DESC);
CREATE INDEX payments_payee_idx   ON payments (payee_id, created_at DESC);
CREATE INDEX payments_status_idx  ON payments (status);

-- Raw gateway callbacks, stored for idempotency and debugging
CREATE TABLE webhook_events (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider      text NOT NULL,
  event_id      text NOT NULL,                       -- id from the provider
  event_type    text NOT NULL,
  payload       jsonb NOT NULL,
  signature_ok  boolean NOT NULL,
  processed_at  timestamptz,
  error         text,
  received_at   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (provider, event_id)                        -- the same event is never processed twice
);

-- user_id NULL + is_platform = true represents the platform's own commission account
CREATE TABLE wallets (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id            uuid UNIQUE REFERENCES users(id) ON DELETE RESTRICT,
  is_platform        boolean NOT NULL DEFAULT false,
  currency           char(3) NOT NULL,
  pending_balance    bigint NOT NULL DEFAULT 0 CHECK (pending_balance >= 0),
  available_balance  bigint NOT NULL DEFAULT 0 CHECK (available_balance >= 0),
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now(),
  CHECK ((is_platform AND user_id IS NULL) OR (NOT is_platform AND user_id IS NOT NULL))
);

-- Append-only: rows are never updated or deleted (enforced by trigger in section 6)
CREATE TABLE ledger_entries (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  wallet_id      uuid NOT NULL REFERENCES wallets(id),
  payment_id     uuid REFERENCES payments(id),
  payout_id      uuid,                                        -- FK added after payout_requests
  entry_type     ledger_type NOT NULL,
  bucket         ledger_bucket NOT NULL,
  amount         bigint NOT NULL CHECK (amount <> 0),         -- signed: positive credit, negative debit
  balance_after  bigint NOT NULL,                             -- balance of that bucket after this entry
  note           text,
  created_by     uuid REFERENCES users(id),                   -- set for manual adjustments
  created_at     timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ledger_wallet_idx  ON ledger_entries (wallet_id, created_at DESC);
CREATE INDEX ledger_payment_idx ON ledger_entries (payment_id);

CREATE TABLE payout_requests (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  wallet_id     uuid NOT NULL REFERENCES wallets(id),
  amount        bigint NOT NULL CHECK (amount > 0),
  currency      char(3) NOT NULL,
  destination   jsonb NOT NULL,                              -- bank or provider account reference (encrypted at rest)
  status        payout_status NOT NULL DEFAULT 'requested',
  provider_ref  text,
  processed_by  uuid REFERENCES users(id),
  processed_at  timestamptz,
  reject_reason text,
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX payout_requests_wallet_idx ON payout_requests (wallet_id, created_at DESC);
CREATE INDEX payout_requests_status_idx ON payout_requests (status);

ALTER TABLE ledger_entries
  ADD CONSTRAINT ledger_payout_fk FOREIGN KEY (payout_id) REFERENCES payout_requests(id);
```

### 4.6 Reviews

```sql
CREATE TABLE reviews (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id  uuid NOT NULL UNIQUE REFERENCES booking_requests(id),   -- one review per class
  ad_id       uuid NOT NULL REFERENCES tutor_ads(id),
  tutor_id    uuid NOT NULL REFERENCES users(id),
  learner_id  uuid NOT NULL REFERENCES users(id),
  rating      smallint NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment     text CHECK (char_length(comment) <= 2000),
  tutor_reply text CHECK (char_length(tutor_reply) <= 1000),
  status      text NOT NULL DEFAULT 'visible' CHECK (status IN ('visible', 'hidden', 'removed')),
  created_at  timestamptz NOT NULL DEFAULT now(),
  edited_at   timestamptz,
  deleted_at  timestamptz
);
CREATE INDEX reviews_ad_idx    ON reviews (ad_id, created_at DESC) WHERE status = 'visible';
CREATE INDEX reviews_tutor_idx ON reviews (tutor_id) WHERE status = 'visible';
```

### 4.7 Resource Marketplace

```sql
CREATE TABLE resource_listings (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  seller_id      uuid NOT NULL REFERENCES users(id),
  course_id      uuid REFERENCES courses(id),
  university_id  uuid REFERENCES universities(id),                -- optional
  title          text NOT NULL CHECK (char_length(title) BETWEEN 2 AND 150),
  description    text CHECK (char_length(description) <= 3000),
  type           listing_type NOT NULL,
  condition      item_condition,                                  -- required for physical items
  price          integer NOT NULL CHECK (price >= 0),
  currency       char(3) NOT NULL,
  stock          integer NOT NULL DEFAULT 1 CHECK (stock >= 0),
  status         listing_status NOT NULL DEFAULT 'active',
  file_key       text,                                            -- private object key for digital files
  city           text,
  search_vector  tsvector GENERATED ALWAYS AS (
                   to_tsvector('simple', coalesce(title, '') || ' ' || coalesce(description, ''))
                 ) STORED,
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now(),
  deleted_at     timestamptz,
  CHECK (type <> 'physical' OR condition IS NOT NULL),
  CHECK (type <> 'digital'  OR file_key IS NOT NULL)
);
CREATE INDEX resource_listings_seller_idx ON resource_listings (seller_id);
CREATE INDEX resource_listings_course_idx ON resource_listings (course_id);
CREATE INDEX resource_listings_search_idx ON resource_listings USING gin (search_vector);
CREATE INDEX resource_listings_title_trgm_idx ON resource_listings USING gin (title gin_trgm_ops);
CREATE INDEX resource_listings_public_idx ON resource_listings (created_at DESC)
  WHERE status = 'active' AND deleted_at IS NULL;

CREATE TABLE resource_images (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id  uuid NOT NULL REFERENCES resource_listings(id) ON DELETE CASCADE,
  object_key  text NOT NULL,
  position    smallint NOT NULL DEFAULT 0,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX resource_images_listing_idx ON resource_images (listing_id, position);

CREATE TABLE resource_orders (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id       uuid NOT NULL REFERENCES resource_listings(id),
  buyer_id         uuid NOT NULL REFERENCES users(id),
  seller_id        uuid NOT NULL REFERENCES users(id),
  quantity         integer NOT NULL DEFAULT 1 CHECK (quantity > 0),
  unit_price       integer NOT NULL CHECK (unit_price >= 0),         -- snapshot
  total_amount     integer NOT NULL CHECK (total_amount >= 0),
  currency         char(3) NOT NULL,
  status           order_status NOT NULL DEFAULT 'pending_payment',
  handover         handover_method NOT NULL,
  buyer_confirmed_at timestamptz,
  download_count   integer NOT NULL DEFAULT 0,
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now(),
  CHECK (buyer_id <> seller_id)
);
CREATE INDEX resource_orders_buyer_idx  ON resource_orders (buyer_id, created_at DESC);
CREATE INDEX resource_orders_seller_idx ON resource_orders (seller_id, created_at DESC);

ALTER TABLE payments
  ADD CONSTRAINT payments_resource_order_fk
  FOREIGN KEY (resource_order_id) REFERENCES resource_orders(id);
```

### 4.8 Moderation, Settings, and Notifications

```sql
CREATE TABLE reports (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id   uuid NOT NULL REFERENCES users(id),
  target_type   report_target NOT NULL,
  target_id     uuid NOT NULL,
  reason        text NOT NULL CHECK (char_length(reason) BETWEEN 3 AND 1000),
  status        report_status NOT NULL DEFAULT 'open',
  resolved_by   uuid REFERENCES users(id),
  resolution    text,
  created_at    timestamptz NOT NULL DEFAULT now(),
  resolved_at   timestamptz,
  UNIQUE (reporter_id, target_type, target_id)        -- one report per user per item
);
CREATE INDEX reports_status_idx ON reports (status, created_at);
CREATE INDEX reports_target_idx ON reports (target_type, target_id);

CREATE TABLE settings (
  key         text PRIMARY KEY,
  value       jsonb NOT NULL,
  updated_by  uuid REFERENCES users(id),
  updated_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE audit_log (
  id          bigserial PRIMARY KEY,
  actor_id    uuid REFERENCES users(id),
  action      text NOT NULL,                          -- for example 'ad.hide', 'settings.update'
  target_type text,
  target_id   text,
  data        jsonb,
  ip_address  inet,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX audit_log_actor_idx  ON audit_log (actor_id, created_at DESC);
CREATE INDEX audit_log_target_idx ON audit_log (target_type, target_id);

-- Outbox for reliable email sending by background workers
CREATE TABLE email_outbox (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  to_user_id   uuid REFERENCES users(id),
  to_email     citext NOT NULL,
  template     text NOT NULL,
  variables    jsonb NOT NULL DEFAULT '{}',
  status       text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'sent', 'failed')),
  attempts     smallint NOT NULL DEFAULT 0,
  last_error   text,
  send_after   timestamptz NOT NULL DEFAULT now(),
  sent_at      timestamptz,
  created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX email_outbox_queue_idx ON email_outbox (send_after) WHERE status = 'queued';
```

---

## 5. Default Settings (seed data)

```sql
INSERT INTO settings (key, value) VALUES
  ('commission.class_bp',          '1000'),            -- 10.00 percent in basis points
  ('commission.resource_bp',       '500'),             -- 5.00 percent
  ('commission.paid_by',           '"seller"'),        -- seller | buyer | both
  ('currency.default',             '"USD"'),
  ('ads.price_min',                '300'),             -- minor units
  ('ads.price_max',                '20000'),
  ('booking.request_expiry_hours', '48'),
  ('booking.payment_expiry_hours', '24'),
  ('escrow.auto_release_hours',    '24'),              -- after class end, if no dispute
  ('reviews.edit_window_days',     '7'),
  ('cancellation.free_hours',      '24');
```

Values are examples; final numbers come from the open questions in the PRD.

---

## 6. Triggers and Functions

### 6.1 Keep `updated_at` current

```sql
CREATE OR REPLACE FUNCTION set_updated_at() RETURNS trigger AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END; $$ LANGUAGE plpgsql;

-- Apply to each table that has updated_at
CREATE TRIGGER trg_users_updated            BEFORE UPDATE ON users            FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_universities_updated     BEFORE UPDATE ON universities     FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_tutor_ads_updated        BEFORE UPDATE ON tutor_ads        FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_booking_requests_updated BEFORE UPDATE ON booking_requests FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_payments_updated         BEFORE UPDATE ON payments         FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_wallets_updated          BEFORE UPDATE ON wallets          FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_resource_listings_updated BEFORE UPDATE ON resource_listings FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_resource_orders_updated  BEFORE UPDATE ON resource_orders  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
```

### 6.2 Only paid or completed classes can be reviewed

```sql
CREATE OR REPLACE FUNCTION enforce_review_rules() RETURNS trigger AS $$
DECLARE
  b booking_requests%ROWTYPE;
BEGIN
  SELECT * INTO b FROM booking_requests WHERE id = NEW.booking_id;
  IF b.status NOT IN ('paid', 'completed') THEN
    RAISE EXCEPTION 'Only paid or completed classes can be reviewed';
  END IF;
  IF b.learner_id <> NEW.learner_id THEN
    RAISE EXCEPTION 'Only the learner of this class can review it';
  END IF;
  NEW.ad_id := b.ad_id;
  NEW.tutor_id := b.tutor_id;
  RETURN NEW;
END; $$ LANGUAGE plpgsql;

CREATE TRIGGER trg_reviews_rules BEFORE INSERT ON reviews
  FOR EACH ROW EXECUTE FUNCTION enforce_review_rules();
```

### 6.3 Maintain rating aggregates

```sql
CREATE OR REPLACE FUNCTION refresh_rating_aggregates() RETURNS trigger AS $$
DECLARE
  v_ad uuid;
  v_tutor uuid;
BEGIN
  v_ad    := COALESCE(NEW.ad_id,    OLD.ad_id);
  v_tutor := COALESCE(NEW.tutor_id, OLD.tutor_id);

  UPDATE tutor_ads a SET
    rating_avg   = COALESCE((SELECT round(avg(rating)::numeric, 2) FROM reviews
                             WHERE ad_id = v_ad AND status = 'visible' AND deleted_at IS NULL), 0),
    rating_count = (SELECT count(*) FROM reviews
                    WHERE ad_id = v_ad AND status = 'visible' AND deleted_at IS NULL)
  WHERE a.id = v_ad;

  UPDATE users u SET
    tutor_rating_avg   = COALESCE((SELECT round(avg(rating)::numeric, 2) FROM reviews
                                   WHERE tutor_id = v_tutor AND status = 'visible' AND deleted_at IS NULL), 0),
    tutor_rating_count = (SELECT count(*) FROM reviews
                          WHERE tutor_id = v_tutor AND status = 'visible' AND deleted_at IS NULL)
  WHERE u.id = v_tutor;

  RETURN NULL;
END; $$ LANGUAGE plpgsql;

CREATE TRIGGER trg_reviews_aggregate
  AFTER INSERT OR UPDATE OR DELETE ON reviews
  FOR EACH ROW EXECUTE FUNCTION refresh_rating_aggregates();
```

### 6.4 Ledger is append-only

```sql
CREATE OR REPLACE FUNCTION forbid_ledger_changes() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'ledger_entries is append-only';
END; $$ LANGUAGE plpgsql;

CREATE TRIGGER trg_ledger_no_update BEFORE UPDATE OR DELETE ON ledger_entries
  FOR EACH ROW EXECUTE FUNCTION forbid_ledger_changes();
```

### 6.5 Valid booking status transitions

```sql
CREATE OR REPLACE FUNCTION enforce_booking_transition() RETURNS trigger AS $$
BEGIN
  IF OLD.status = NEW.status THEN RETURN NEW; END IF;
  IF NOT (
    (OLD.status = 'pending'   AND NEW.status IN ('accepted','countered','declined','cancelled','expired')) OR
    (OLD.status = 'countered' AND NEW.status IN ('accepted','declined','cancelled','expired')) OR
    (OLD.status = 'accepted'  AND NEW.status IN ('paid','cancelled','expired')) OR
    (OLD.status = 'paid'      AND NEW.status IN ('completed','cancelled','disputed')) OR
    (OLD.status = 'disputed'  AND NEW.status IN ('completed','cancelled'))
  ) THEN
    RAISE EXCEPTION 'Invalid booking transition % -> %', OLD.status, NEW.status;
  END IF;
  RETURN NEW;
END; $$ LANGUAGE plpgsql;

CREATE TRIGGER trg_booking_transition BEFORE UPDATE OF status ON booking_requests
  FOR EACH ROW EXECUTE FUNCTION enforce_booking_transition();
```

---

## 7. Money Flow in the Database

Example: a learner pays 100.00 USD for a class with a 10 percent commission (amounts in cents).

1. **Create payment:** `payments` row with `amount_total = 10000`, `commission_amount = 1000`, `seller_amount = 9000`, `commission_rate_bp = 1000`, status `created`.
2. **Webhook succeeds:** one transaction that
   - inserts into `webhook_events` (unique on provider and event id, so repeats fail safely),
   - sets payment status `succeeded` and booking status `paid`,
   - inserts ledger entry `escrow_hold`, wallet = tutor, bucket = `pending`, amount `+9000`,
   - increases `wallets.pending_balance` by 9000.
3. **Release after the class:** one transaction that
   - inserts `escrow_release` entries: `-9000` in `pending` and `+9000` in `available` for the tutor wallet,
   - inserts a `commission` entry `+1000` into the platform wallet (`available`),
   - updates wallet balances and sets booking status `completed`.
4. **Refund before release:** insert `refund` entries that reverse the hold, set payment to `refunded`, booking to `cancelled`.
5. **Payout:** the tutor creates a `payout_requests` row. An admin approves it, a `payout` ledger entry (`-amount`, `available`) is inserted, and the wallet balance is reduced. The `CHECK (available_balance >= 0)` prevents overdraw.

Every balance change and its ledger entry must happen in the **same database transaction**, with `SELECT ... FOR UPDATE` on the wallet row to prevent race conditions.

A consistency check that should always return zero rows:

```sql
SELECT w.id
FROM wallets w
LEFT JOIN (
  SELECT wallet_id,
         sum(amount) FILTER (WHERE bucket = 'pending')   AS pending_sum,
         sum(amount) FILTER (WHERE bucket = 'available') AS available_sum
  FROM ledger_entries GROUP BY wallet_id
) l ON l.wallet_id = w.id
WHERE w.pending_balance   <> COALESCE(l.pending_sum, 0)
   OR w.available_balance <> COALESCE(l.available_sum, 0);
```

---

## 8. Common Queries

### 8.1 Public ad search with filters

```sql
SELECT a.id, a.course_title, a.hourly_price, a.currency, a.mode,
       a.rating_avg, a.rating_count, u.name AS tutor_name, un.name AS university
FROM tutor_ads a
JOIN users u         ON u.id = a.tutor_id
JOIN universities un ON un.id = a.university_id
WHERE a.status = 'active' AND a.deleted_at IS NULL
  AND ($1::uuid IS NULL OR a.university_id = $1)
  AND ($2::delivery_mode IS NULL OR a.mode = $2 OR a.mode = 'both')
  AND ($3::int IS NULL OR a.hourly_price >= $3)
  AND ($4::int IS NULL OR a.hourly_price <= $4)
  AND ($5::numeric IS NULL OR a.rating_avg >= $5)
  AND ($6::text IS NULL
       OR a.search_vector @@ plainto_tsquery('simple', $6)
       OR a.course_normalized % $6)                    -- trigram match for typos
ORDER BY a.rating_avg DESC, a.rating_count DESC
LIMIT 20;
```

### 8.2 Rating distribution for an ad

```sql
SELECT rating, count(*) AS total
FROM reviews
WHERE ad_id = $1 AND status = 'visible' AND deleted_at IS NULL
GROUP BY rating ORDER BY rating DESC;
```

### 8.3 Requests waiting for a tutor

```sql
SELECT b.*, u.name AS learner_name
FROM booking_requests b
JOIN users u ON u.id = b.learner_id
WHERE b.tutor_id = $1 AND b.status = 'pending'
ORDER BY b.created_at;
```

### 8.4 Cross-link: books for the same course as a tutor ad

```sql
SELECT r.id, r.title, r.price, r.condition
FROM resource_listings r
JOIN tutor_ads a ON a.course_id = r.course_id
WHERE a.id = $1 AND r.status = 'active' AND r.deleted_at IS NULL AND r.stock > 0
LIMIT 6;
```

### 8.5 Jobs: expire stale requests

```sql
UPDATE booking_requests
SET status = 'expired'
WHERE status IN ('pending', 'countered', 'accepted')
  AND expires_at < now();
```

---

## 9. Constraints That Enforce Product Rules

| Product rule | Database enforcement |
|---|---|
| University name is required to post an ad | `tutor_ads.university_id NOT NULL` with foreign key |
| Unique username and email | `UNIQUE` on `citext` columns |
| Biography up to 500 characters | `CHECK (char_length(bio) <= 500)` |
| Cannot book your own ad | `CHECK (tutor_id <> learner_id)` on `booking_requests` |
| No double booking of the same tutor | `EXCLUDE USING gist` on tutor and time range |
| Rating is 1 to 5 stars | `CHECK (rating BETWEEN 1 AND 5)` |
| One review per class | `UNIQUE (booking_id)` on `reviews` |
| Only paid or completed classes can be reviewed | `trg_reviews_rules` trigger |
| Commission plus seller amount equals total | `CHECK (commission_amount + seller_amount = amount_total)` |
| Same gateway event never processed twice | `UNIQUE (provider, event_id)` on `webhook_events` |
| Wallet can never go negative | `CHECK (... >= 0)` on balances |
| Ledger cannot be edited | `trg_ledger_no_update` trigger |
| Valid class status flow | `trg_booking_transition` trigger |
| Physical resources need a condition, digital need a file | `CHECK` constraints on `resource_listings` |
| One report per user per item | `UNIQUE (reporter_id, target_type, target_id)` |

---

## 10. Search Strategy

- **Normalization (done in the app before saving):** lowercase, unify equivalent letter variants (for example Arabic and Persian forms of the same letter), unify digit styles, strip diacritics and extra spaces. Store the result in `normalized_name`, `normalized_title`, and `course_normalized`.
- **Full-text:** `search_vector` with the `simple` configuration works across languages without stemming surprises.
- **Typo tolerance:** `pg_trgm` GIN indexes with the `%` operator and similarity ranking.
- **Upgrade path:** when volume grows, index ads and resources in Meilisearch from the same tables; the schema does not change.

---

## 11. Security and Privacy

- Store only **hashes** of session, verification, and reset tokens.
- Passwords hashed with argon2 in the application; never stored in plain text.
- `payout_requests.destination` is sensitive: encrypt at the application level or with a managed key service.
- No card data in the database. The gateway holds it; only the gateway reference is stored.
- Use separate database roles: application role (no `DROP`, no superuser), read-only analytics role, migration role.
- Optional row-level security for per-user data if direct database access is ever exposed.
- Public APIs must never return `email`, `password_hash`, or raw `destination` data.
- Support data export and account deletion: set `users.status = 'deleted'`, anonymize personal fields, keep financial records required by law.

---

## 12. Operations

| Topic | Plan |
|---|---|
| Migrations | Versioned, forward-only migrations (Prisma Migrate or similar), reviewed in pull requests |
| Backups | Daily automated backups with point-in-time recovery; restore test every month |
| Connection pooling | PgBouncer or the platform's built-in pooler |
| Maintenance | Autovacuum tuned for `ledger_entries`, `sessions`, and `webhook_events` |
| Retention | Delete expired sessions and tokens weekly; archive old `webhook_events` after 90 days; keep ledger and payments permanently |
| Monitoring | Slow query log, index usage, table bloat, replication lag, and the ledger consistency query from section 7 |
| Scaling path | Read replica for listing and search queries; partition `ledger_entries` and `audit_log` by month when large |

---

## 13. Table Summary

| Table | Purpose | Approx. growth |
|---|---|---|
| `universities` | University list | Hundreds |
| `courses` | Normalized course names per university | Thousands |
| `users` | Accounts and profiles | Thousands to millions |
| `sessions`, `email_verifications`, `password_resets` | Authentication support | High churn; purge regularly |
| `tutor_ads`, `tutor_availability` | Tutoring listings | Thousands |
| `booking_requests` | Class requests and bookings | Grows with usage |
| `payments`, `webhook_events` | Payments and gateway callbacks | Grows with usage |
| `wallets`, `ledger_entries`, `payout_requests` | Balances, append-only ledger, withdrawals | Ledger grows fastest |
| `reviews` | Ratings and comments | Grows with completed classes |
| `resource_listings`, `resource_images`, `resource_orders` | Marketplace | Thousands |
| `reports`, `audit_log` | Moderation and accountability | Moderate |
| `settings`, `email_outbox` | Configuration and reliable email | Small / high churn |

---

## 14. Open Items

1. **Currency model:** single currency in Phase 1, or multi-currency from day one? The schema stores currency on every money row so either works.
2. **Commission payer:** deducted from the seller, added to the buyer, or split. This changes how `amount_total`, `commission_amount`, and `seller_amount` are computed, not the schema.
3. **Gateway capabilities:** if the provider can hold funds natively, the escrow ledger mirrors it; if not, the platform wallet model above is the source of truth.
4. **Course catalog:** pre-seeded per university, or created by users on demand with moderation (`courses.status`).
5. **Learner reviews of tutors only, or both directions?** Phase 1 supports learner to tutor only.
6. **Retention and legal requirements** for financial and personal data in the target country.
7. **Verification (Phase 2):** add `users.university_email`, `users.verified_student_at`, and a `verification_requests` table.
