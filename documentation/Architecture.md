---
title: "Architecture Document"
subtitle: "Student Tutoring and Networking Platform (Phase 1 / MVP)"
---

# 1. Purpose and Scope

This document describes the technical architecture for Phase 1 of the platform: authentication, profiles, tutoring ads, search, class booking, in-app payments with commission, ratings, and a course-resource marketplace. It is a proposal for review. The payment layer in particular depends on the target market (see section 14).

# 2. Architecture Principles

1. **Modular monolith first.** One deployable backend with clear internal modules. This is the fastest and cheapest way to reach an MVP, and modules can be split into services later if needed.
2. **Server-rendered public pages.** Ad and resource pages must be indexable by search engines and fast on phones.
3. **Money is a first-class domain.** Every money movement is recorded in an append-only ledger and processed idempotently.
4. **Authorization on the server.** The frontend never decides who can do what.
5. **Gateway-agnostic payments.** Payment providers sit behind an interface so the gateway can be swapped per market.
6. **Mobile-first and localization-ready.** RTL support, configurable dates and currency from day one.

# 3. System Context

```
                      +-------------------+
   Guest / Student -->|   Web Browser     |
                      +---------+---------+
                                |  HTTPS
                      +---------v---------+
                      |   CDN / Edge      |  static assets, images, caching
                      +---------+---------+
                                |
              +-----------------v-------------------+
              |        Next.js Web App (SSR)        |
              |  public pages, user panel, admin UI |
              +-----------------+-------------------+
                                |  REST/JSON (HTTPS)
              +-----------------v-------------------+
              |        Backend API (modular)        |
              |  Auth | Users | Ads | Search |       |
              |  Booking | Payments | Reviews |      |
              |  Marketplace | Admin | Notifications|
              +----+-------+--------+--------+------+
                   |       |        |        |
          +--------v-+ +---v----+ +-v------+ +v-----------+
          |PostgreSQL| | Redis  | | Search | | Object     |
          | (primary)| |cache + | | engine | | storage    |
          |          | |queues  | |        | | (S3-compat)|
          +----------+ +---+----+ +--------+ +------------+
                           |
                    +------v-------+
                    | Background   |---> Email service
                    | workers      |---> Payment gateway (webhooks in)
                    +--------------+
```

External systems: payment gateway, transactional email provider, optional OAuth provider (Google), error monitoring.

# 4. Technology Stack

| Layer | Choice | Reason |
|---|---|---|
| Frontend | Next.js (React, TypeScript) | SSR and SEO, strong ecosystem, RTL support via CSS logical properties |
| Styling | Tailwind CSS plus a small component library | Fast, consistent, responsive |
| Backend | NestJS (Node.js, TypeScript) | Modular structure maps directly to our domains; shared types with frontend |
| API style | REST with OpenAPI spec | Simple, easy to test, easy to generate typed clients |
| Database | PostgreSQL | Relational integrity for money and bookings; built-in full-text search |
| ORM and migrations | Prisma or TypeORM | Typed queries, versioned migrations |
| Cache and queues | Redis with BullMQ | Sessions, rate limiting, background jobs |
| Search | PostgreSQL full-text search in MVP; Meilisearch when volume or typo tolerance demands | Avoids running another service early |
| File storage | S3-compatible object storage | Photos and digital resources; signed URLs |
| Email | Transactional provider (Postmark, SES, or similar) | Deliverability and templates |
| Payments | Provider behind a `PaymentProvider` interface | Market dependent |
| Hosting | Containers on a managed platform (for example Fly.io, Render, or AWS ECS) | Low ops overhead |
| CI/CD | GitHub Actions | Tests, lint, build, deploy |
| Monitoring | Sentry plus structured logs and uptime checks | Fast error discovery |

# 5. Backend Modules

| Module | Responsibility | Key rules |
|---|---|---|
| Auth | Sign-up, login, email verification, password reset, sessions | Unique email and username; unverified users cannot transact |
| Users and Profiles | Profile data, biography, avatar, public profile | Bio max 500 characters; never expose email |
| Universities | Searchable list, user suggestions, admin approval | Normalized names to prevent duplicates |
| Ads (Tutoring) | CRUD for tutoring ads | University required; price within configured limits |
| Search | Indexing and querying ads and resources | Typo tolerance, character normalization, filters, sorting |
| Booking | Class requests, accept/decline/counter-propose, status machine | No requests on own ad; no double booking |
| Payments | Checkout, webhooks, ledger, escrow, refunds, wallet, payouts | Idempotent, signature-verified, append-only ledger |
| Reviews | 1 to 5 star ratings and comments, aggregates | Only after paid or completed class; one per class |
| Marketplace | Resource listings, orders, digital delivery | Buying requires login; secure downloads |
| Reports and Moderation | User reports, admin queues | Soft delete, audit trail |
| Notifications | Email templates and sending via queue | Retries and bounce handling |
| Admin | Settings (commission, limits), user and content management | Strong authentication, action log |

Each module owns its tables and exposes a service interface. Modules communicate through those interfaces or internal events, never by reading each other's tables directly.

# 6. Data Model

## 6.1 Entity Overview

```
User 1---* TutorAd *---1 University
User 1---* BookingRequest (as learner)
TutorAd 1---* BookingRequest
BookingRequest 1---0..1 Review
BookingRequest 1---* Payment
User 1---1 Wallet 1---* LedgerEntry
User 1---* ResourceListing 1---* ResourceOrder *---1 User (buyer)
User 1---* Report
```

## 6.2 Main Tables

| Table | Key columns |
|---|---|
| users | id, name, email (unique), username (unique), email_verified_at, university_id, major, bio, avatar_url, role (user/admin), status, created_at |
| universities | id, name, normalized_name (unique), city, country, status (approved/pending) |
| tutor_ads | id, tutor_id, university_id, course_title, course_normalized, description, hourly_price (integer, minor units), currency, delivery_mode, city, level, status, created_at |
| booking_requests | id, ad_id, learner_id, start_at, hours, message, status, session_link, proposed_start_at, expires_at, created_at |
| payments | id, booking_id or resource_order_id, payer_id, amount_total, commission_amount, seller_amount, currency, status, provider, provider_ref (unique), created_at |
| wallets | id, user_id, pending_balance, available_balance, currency |
| ledger_entries | id, wallet_id, payment_id, type, amount, balance_after, created_at (append-only) |
| payout_requests | id, wallet_id, amount, status, processed_by, processed_at |
| reviews | id, booking_id (unique), ad_id, learner_id, tutor_id, rating (1 to 5), comment, created_at, edited_at |
| resource_listings | id, seller_id, title, course, university_id, type (physical/digital), condition, price, stock, status, file_key |
| resource_orders | id, listing_id, buyer_id, payment_id, status, delivery_method, delivered_at |
| reports | id, reporter_id, target_type, target_id, reason, status, resolved_by |
| settings | key, value (commission percentages, price limits, escrow release hours) |
| audit_log | id, actor_id, action, target, data, created_at |

Conventions: money is stored as integers in minor units; all timestamps are UTC; soft delete for ads, listings, and reviews; foreign keys and check constraints enforce integrity (for example rating between 1 and 5).

## 6.3 Important Indexes

- users: unique on email and username
- tutor_ads: (university_id, status), (course_normalized), full-text index on course_title and description
- booking_requests: (ad_id, start_at) for double-booking checks, (learner_id), (status, expires_at)
- payments: unique on provider_ref
- reviews: unique on booking_id; (tutor_id) and (ad_id) for aggregates

# 7. Key Flows

## 7.1 Booking State Machine

```
 Pending --accept--> Accepted --payment succeeds--> Paid --class held--> Completed
    |                    |                            |
    |--decline--> Declined                            |--cancel--> Cancelled (refund per policy)
    |--expire---> Expired
    |--counter-propose--> Pending (new time, awaiting learner)
```

Transitions are enforced in one place in the Booking service. Invalid transitions are rejected and every transition triggers a notification event.

## 7.2 Class Payment and Escrow

```
Learner         Web/API            Gateway              Worker           Tutor wallet
  |  Pay         |                    |                    |                   |
  |------------->| create payment     |                    |                   |
  |              |  (status=created)  |                    |                   |
  |              |------------------->| hosted payment page|                   |
  |<-------------------------------- redirect -------------|                   |
  |  pays on gateway page             |                    |                   |
  |              |<---- webhook ------|                    |                   |
  |              | verify signature,  |                    |                   |
  |              | idempotent update  |                    |                   |
  |              | booking = Paid;    |                    |                   |
  |              | ledger: hold funds |                    |                   |
  |              |                    |                    |                   |
  |   (class happens; learner confirms OR N hours pass without dispute)       |
  |              |------------------------------ release job ----------------->|
  |              |                    |                    | commission to platform
  |              |                    |                    | seller share -> available
```

Rules:

- The webhook handler verifies the signature, looks up the payment by provider reference, and is idempotent so repeated callbacks do nothing.
- Commission is calculated from the setting active at payment time and stored on the payment row.
- Funds are held in a pending balance until release. A dispute freezes release and alerts an admin.
- Refunds create reversing ledger entries; nothing is ever edited or deleted.
- Card data never touches our servers.

## 7.3 Guest to Booking

1. Guest browses and searches ads (server-rendered, no login).
2. Guest clicks Request Class; the app redirects to login and stores a return URL.
3. After login the user lands back on the request form with their choices preserved.
4. Request is created; the tutor is notified by email.

## 7.4 Resource Purchase

1. Buyer logs in and pays through the same payment module (resource commission rate).
2. Digital resources: after payment confirmation, the buyer receives a short-lived signed download URL generated on demand.
3. Physical resources: the order records handover method; the buyer confirms receipt, which releases funds.

# 8. API Design

REST over HTTPS with JSON, documented by an OpenAPI specification. Versioned under `/api/v1`.

| Area | Example endpoints |
|---|---|
| Auth | POST /auth/register, POST /auth/login, POST /auth/verify-email, POST /auth/forgot-password, POST /auth/reset-password, POST /auth/logout |
| Users | GET /users/:username, GET /me, PATCH /me, POST /me/avatar |
| Universities | GET /universities?q=, POST /universities (suggest) |
| Ads | GET /ads, GET /ads/:id, POST /ads, PATCH /ads/:id, DELETE /ads/:id |
| Booking | POST /ads/:id/requests, GET /me/requests, POST /requests/:id/accept, /decline, /propose, /cancel |
| Payments | POST /requests/:id/pay, POST /webhooks/payment, GET /me/transactions, GET /me/wallet, POST /me/payouts |
| Reviews | POST /requests/:id/review, GET /ads/:id/reviews, POST /reviews/:id/report |
| Resources | GET /resources, GET /resources/:id, POST /resources, POST /resources/:id/buy, GET /me/purchases, GET /orders/:id/download |
| Admin | GET and PATCH on users, ads, resources, reviews, reports, settings, payouts |

Conventions: cursor pagination, consistent error format with codes, idempotency keys on payment-creating requests, and rate limits on all public endpoints.

# 9. Authentication and Authorization

- **Authentication:** email plus password (argon2 hashing) with mandatory email verification. Magic link or Google sign-in can be added behind the same session layer.
- **Sessions:** httpOnly, secure, SameSite cookies with server-side session storage in Redis; rotation on login; CSRF tokens on state-changing requests.
- **Authorization:** role check (user or admin) plus ownership checks in each service (for example only the ad owner can edit, only the learner of a paid booking can review).
- **Guests:** read-only endpoints are public. Any write endpoint returns 401 and the frontend redirects to login with a return URL.
- **Admin:** separate admin routes, optional two-factor authentication, and every action written to the audit log.

# 10. Search

- **MVP:** PostgreSQL full-text search over normalized course title and description, combined with filters (university, delivery mode, price range, minimum rating) and sorting.
- **Normalization:** unify equivalent characters and digit styles, strip diacritics, lowercase, and use trigram matching (pg_trgm) for typo tolerance.
- **Upgrade path:** index ads and resources in Meilisearch through an indexing job triggered by events, when volume or relevance requirements outgrow Postgres.
- **Performance target:** search responses under 500 ms; list pages under 2 seconds.

# 11. Files and Media

- Images and digital resources live in S3-compatible object storage, never on the application server.
- Uploads go through the API with type and size validation, then are stored under random keys.
- Public images are served through the CDN. Paid digital files are private and delivered only through short-lived signed URLs.
- Images are resized on upload into standard sizes.
- Optional malware scan on digital resource uploads.

# 12. Background Jobs and Notifications

| Job | Trigger |
|---|---|
| Send email | Any status change, verification, reset |
| Expire pending requests | Scheduled, based on expires_at |
| Class reminder | Scheduled before start_at |
| Rating reminder | After class completion |
| Release escrow | Learner confirmation or N hours after class end |
| Payment reconciliation | Daily comparison with gateway reports |
| Search index sync | On ad or resource change (once Meilisearch is added) |
| Database backups | Daily |

Jobs run on BullMQ workers with retries, backoff, and a dead-letter queue. Failures alert through monitoring.

# 13. Security

- HTTPS everywhere with HSTS; secure headers and a strict content security policy.
- Input validation on every endpoint, parameterized queries, output escaping to prevent injection and XSS.
- CSRF protection, rate limiting, and brute-force protection on auth endpoints.
- Secrets in a managed secret store, never in the repository.
- Least-privilege database and storage credentials.
- Hide tutor contact details until payment to reduce platform bypass.
- Personal data minimized; public profiles show only what the user chooses; support for data export and deletion.
- Dependency scanning in CI; periodic security review of auth and payment code.
- Financial tables protected by append-only ledger design and audit logging.

# 14. Payment Provider Abstraction

The payment layer depends on the target country, which is still an open decision. To keep that choice cheap to change, all provider logic implements one interface:

```
interface PaymentProvider {
  createCheckout(payment): { redirectUrl, providerRef }
  verifyWebhook(headers, body): VerifiedEvent
  refund(providerRef, amount): RefundResult
  payout(wallet, amount): PayoutResult
}
```

Selection criteria for the provider: supports split payments or delayed settlement, supports the local currency and cards or wallets used by students, provides signed webhooks and a sandbox, and its terms permit marketplace payouts. If the provider cannot hold funds, escrow is implemented as a platform-held balance with manual payouts in Phase 1, subject to legal advice.

# 15. Deployment and Environments

```
 Developer -> GitHub -> CI (lint, tests, build) -> Container registry
                                                   |
                             +---------------------+--------------------+
                             |                                          |
                        Staging env                              Production env
                   (sandbox gateway, test data)          (live gateway, real data)
```

- **Environments:** local (Docker Compose), staging, production, each with separate databases, buckets, and gateway keys.
- **Runtime:** stateless web and API containers behind a load balancer, one or more worker containers, managed PostgreSQL and Redis.
- **Releases:** automated deployment on merge, database migrations run before rollout, simple rollback to the previous image.
- **Backups:** daily automated database backups with periodic restore tests; object storage versioning.

# 16. Observability

- Structured JSON logs with request IDs, shipped to a central log service.
- Error tracking with Sentry on frontend and backend.
- Metrics: request latency, error rate, queue depth, payment success rate, webhook failures.
- Alerts on payment failures, webhook backlog, error spikes, and failed backups.
- Product analytics for the success metrics (active ads, request conversion, rated classes, transactions).

# 17. Scalability Path

| Stage | Change |
|---|---|
| MVP | Single region, one API instance plus a worker, Postgres full-text search |
| Growth | Horizontal scaling of API containers, read replica for listing queries, Redis caching of hot listings, Meilisearch |
| Scale | Extract Payments and Notifications into separate services, queue-based events between services, multi-region CDN |

Premature microservices are avoided. The module boundaries in section 5 are the seams along which splitting would happen.

# 18. Key Architecture Decisions

| Decision | Choice | Alternative considered | Reason |
|---|---|---|---|
| Deployment style | Modular monolith | Microservices | Speed and simplicity for MVP |
| Rendering | Server-side rendering | Client-only SPA | SEO and speed on mobile |
| Database | PostgreSQL | MongoDB | Strong relational integrity for bookings and money |
| Search | Postgres FTS first | Elasticsearch from day one | Fewer moving parts early |
| Money storage | Integer minor units plus append-only ledger | Decimal balances edited in place | Auditability and correctness |
| Payments | Provider interface | Hard-coded gateway | Market is undecided |
| Auth | Server-side sessions in cookies | JWT in local storage | Safer against token theft, easy revocation |

# 19. Open Items

1. Target market and payment gateway (drives currency, regulations, escrow approach).
2. Final commission rule and who pays it.
3. Refund and cancellation windows.
4. Whether Phase 1 includes physical resource shipping or only in-person handover.
5. Hosting provider and region, based on where users are and data-protection rules.
6. Login method beyond email and password.

# 20. Suggested Build Order

1. Project setup, CI, environments, design system.
2. Auth, profiles, universities.
3. Tutoring ads, browsing, and search.
4. Booking flow and notifications.
5. Payments, ledger, escrow, wallet, payouts.
6. Reviews and ratings.
7. Resource marketplace.
8. Admin panel.
9. Security review, load testing, soft launch.
