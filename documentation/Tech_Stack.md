---
title: "Tech Stack"
subtitle: "Student Tutoring and Networking Platform (Phase 1 / MVP)"
---

# 1. Summary

A TypeScript-everywhere stack built around a modular monolith: one language for frontend and backend, one relational database, and managed services for everything that is not our core product (email, payments, hosting, monitoring).

| Layer | Choice |
|---|---|
| Frontend | Next.js (React) with TypeScript |
| Styling and UI | Tailwind CSS, Radix UI or shadcn/ui components |
| Backend | NestJS (Node.js) with TypeScript |
| API | REST with OpenAPI specification |
| Database | PostgreSQL |
| ORM and migrations | Prisma |
| Cache, sessions, queues | Redis with BullMQ |
| Search | PostgreSQL full-text search and pg_trgm (MVP), Meilisearch later |
| File storage | S3-compatible object storage with CDN |
| Email | Transactional email provider (Postmark or Amazon SES) |
| Payments | Gateway behind a provider interface (market dependent) |
| Hosting | Containers on a managed platform (Render, Fly.io, or AWS) |
| CI/CD | GitHub Actions |
| Monitoring | Sentry, structured logs, uptime checks |
| Testing | Vitest or Jest, Playwright |

# 2. Frontend

| Item | Choice | Why |
|---|---|---|
| Framework | Next.js with the App Router | Server-side rendering for SEO on ad and resource pages, file-based routing, good mobile performance |
| Language | TypeScript | Shared types with backend, fewer runtime bugs |
| Styling | Tailwind CSS | Fast, consistent, responsive utilities; CSS logical properties help RTL support |
| Components | shadcn/ui (built on Radix UI) | Accessible primitives, fully customizable |
| Forms and validation | React Hook Form with Zod | Same schemas can validate on client and server |
| Data fetching | TanStack Query for client-side data, server components for public pages | Caching, retries, optimistic updates |
| Internationalization | next-intl | Multiple languages, RTL layouts, date and currency formats |
| Icons and images | Lucide icons, next/image | Optimized assets |

Alternatives considered: Nuxt (Vue) and SvelteKit are good options if the team prefers them; React and Next.js were chosen for ecosystem size and hiring.

# 3. Backend

| Item | Choice | Why |
|---|---|---|
| Runtime | Node.js (current LTS) | One language across the stack |
| Framework | NestJS | Enforces module boundaries that match our domains, built-in dependency injection and validation |
| Validation | class-validator or Zod | Strict input validation on every endpoint |
| API docs | OpenAPI (Swagger) generated from code | Typed clients, easy testing |
| Authentication | Server-side sessions in httpOnly cookies, argon2 password hashing | Safer than tokens in local storage, easy revocation |
| Authorization | Role and ownership guards | Consistent permission checks |
| Background jobs | BullMQ on Redis | Retries, scheduling, dead-letter queues |
| Scheduling | BullMQ repeatable jobs | Expiring requests, reminders, escrow release |
| Email templating | React Email or MJML | Maintainable HTML emails |

Alternatives considered: Django (Python) is a strong choice if the team knows Python, with a built-in admin panel that could speed up the Phase 1 admin screens. Laravel and Rails are also viable.

# 4. Data Layer

| Item | Choice | Why |
|---|---|---|
| Primary database | PostgreSQL | Transactions, constraints, and relational integrity for bookings and money |
| ORM | Prisma | Typed queries, readable schema, versioned migrations |
| Search (MVP) | PostgreSQL full-text search with pg_trgm | Typo tolerance without another service |
| Search (later) | Meilisearch | Better relevance and speed when volume grows |
| Cache and sessions | Redis | Fast, shared across instances |
| Money handling | Integer minor units and an append-only ledger table | Auditability and no rounding errors |
| Backups | Managed daily backups with point-in-time recovery | Required for financial data |

# 5. Files and Media

| Item | Choice | Why |
|---|---|---|
| Object storage | S3-compatible (AWS S3, Cloudflare R2, or similar) | Cheap, durable, scalable |
| Delivery | CDN in front of public images | Fast loading |
| Paid digital files | Private bucket with short-lived signed URLs | Only buyers can download |
| Image processing | sharp | Resize and compress on upload |
| Malware scanning (optional) | ClamAV job on digital uploads | Safer marketplace |

# 6. Payments

| Item | Choice | Why |
|---|---|---|
| Integration pattern | `PaymentProvider` interface with a gateway adapter | Gateway can change per market |
| Checkout | Hosted payment page of the gateway | No card data on our servers |
| Webhooks | Signature verification and idempotent handlers | Safe against duplicates and forgery |
| Candidate gateways | Stripe Connect, Adyen for Platforms, Mangopay, or a local provider | Depends on country, currency, and marketplace payout support |

The gateway decision depends on the target market and must support split payments or delayed settlement for escrow. This is the main open item in the stack.

# 7. Email and Notifications

| Item | Choice |
|---|---|
| Transactional email | Postmark or Amazon SES |
| Sender authentication | SPF, DKIM, DMARC on the sending domain |
| Phase 2 additions | Push notifications and SMS |

# 8. Infrastructure and DevOps

| Item | Choice | Why |
|---|---|---|
| Containers | Docker, with Docker Compose for local development | Same environment everywhere |
| Hosting | Render, Fly.io, or AWS ECS with managed PostgreSQL and Redis | Low operations overhead |
| Environments | Local, staging, production | Separate databases, buckets, and gateway keys |
| CI/CD | GitHub Actions: lint, test, build, deploy | Automated, simple |
| Infrastructure as code | Terraform (optional in MVP) | Reproducible infrastructure |
| Secrets | Platform secret manager | Never stored in the repository |
| DNS and edge | Cloudflare or the hosting provider's CDN | TLS, caching, basic DDoS protection |

### Local API secret setup

The API requires `JWT_SECRET` and does not provide a built-in fallback. Set it in the local, Git-ignored `api/.env` file or the deployment secret manager. Generate a fresh value for each environment with:

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

Use a value of at least 32 characters; do not reuse development secrets in staging or production. The API fails during startup when the value is missing, too short, or padded with whitespace. Never commit `.env` files or paste secrets into logs, issues, or chat.

Validate secret rules with `pnpm --filter api exec jest --runInBand src/config/jwt-secret.spec.ts`. Missing, short, and whitespace-padded values must fail; a value at the minimum length must pass. If startup reports an invalid `JWT_SECRET`, generate a fresh value and update only the local ignored file or deployment secret manager.

# 9. Observability and Security Tooling

| Item | Choice |
|---|---|
| Error tracking | Sentry (frontend and backend) |
| Logging | Structured JSON logs with request IDs, shipped to a log service |
| Metrics and alerts | Provider metrics or Grafana and Prometheus, alerts on payment failures and queue backlog |
| Uptime | External uptime monitor |
| Dependency scanning | Dependabot and `npm audit` in CI |
| Static analysis | ESLint, TypeScript strict mode, optional CodeQL |
| Security headers | Helmet and a strict content security policy |
| Rate limiting | NestJS throttler backed by Redis |

# 10. Testing

| Type | Tool | Focus |
|---|---|---|
| Unit | Vitest or Jest | Commission calculation, status machine, rating rules |
| Integration | Jest with a test database | Full flows: ad, request, payment, completion, rating |
| End-to-end | Playwright | Guest browsing, login redirect, booking and payment in sandbox |
| API contract | OpenAPI-based checks | Frontend and backend stay in sync |
| Load | k6 | List and search pages |
| Accessibility | axe | Keyboard and contrast checks |

# 11. Developer Experience

| Item | Choice |
|---|---|
| Repository | Monorepo (pnpm workspaces with Turborepo): web app, API, shared types and schemas |
| Code style | ESLint, Prettier, Husky pre-commit hooks |
| Commits and releases | Conventional commits, protected main branch, pull request reviews |
| Documentation | OpenAPI docs, README per package, architecture document |

# 12. Why This Stack

- **Speed to MVP:** one language, strong frameworks, and managed services mean a small team can ship in 8 to 12 weeks.
- **SEO and mobile performance:** server-rendered pages matter because most traffic will come from search and phones.
- **Correctness for money:** PostgreSQL transactions, constraints, and an append-only ledger protect financial data.
- **Flexibility:** the payment provider and search engine can be swapped without rewriting the application.
- **Room to grow:** modules can be extracted into services later, and Postgres search can be upgraded to Meilisearch.

# 13. Open Decisions

1. Payment gateway and country (drives escrow approach and currency).
2. Hosting provider and region (user location and data-protection rules).
3. Backend language if the team prefers Python (Django) or PHP (Laravel).
4. Login methods beyond email and password (Google, magic link).
5. Whether to adopt Meilisearch from the start or after launch.
