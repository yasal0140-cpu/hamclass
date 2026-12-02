# Privacy notes: notice, data inventory, access matrix, processors, and retention

This is a course-project privacy baseline, not a legal opinion or a
production-ready privacy program. The public notice is the Persian
`/policies#privacy` page; this document records the matching internal inventory
and operating rules.

## Privacy notice (summary)

Hamclass stores the account and marketplace data needed to run tutoring ads,
requests, bookings, simulated payments, digital resources, reviews, reports, and
support. Public profiles show only the display name, username, university,
major, biography, avatar, published ads, and visible reviews; email addresses,
password hashes, session tokens, payment secrets, and payout references are not
public. Analytics events contain no user id, IP address, query text, token,
payment, or file data. Account data can be exported or deleted from account
settings after password confirmation, and those requests are written to the
audit log. Payout references are encrypted at rest with AES-256-GCM. The
Persian notice is the authoritative user-facing text at `/policies#privacy`.

Assumption for this course project: the operator is the data controller and
uses the deployment only for coursework/demo data. Real personal, payment, or
payout data must not be entered.

## Data inventory

| Data                     | Examples                                                                                                    | Purpose                                     | Classification                                     | Storage                                                        | Retention                                                                                              |
| ------------------------ | ----------------------------------------------------------------------------------------------------------- | ------------------------------------------- | -------------------------------------------------- | -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| Account                  | name, email, username, university, major, biography, avatar key, adult/verification flags, status           | Sign-in, profile, eligibility               | Personal; email and credentials sensitive          | PostgreSQL; avatar file in private app storage                 | Active account; anonymized on deletion                                                                 |
| Authentication           | password hash (Argon2id), session token hash, reset/verification token hashes, expiry/revocation timestamps | Authenticate and recover accounts           | Sensitive                                          | PostgreSQL                                                     | Session idle 30 min / absolute 7 days; verification 24 h; reset 1 h; expired rows rejected immediately |
| Consent                  | policy name/version, accepted timestamp                                                                     | Prove terms/privacy acceptance              | Personal                                           | PostgreSQL                                                     | Life of account plus audit retention                                                                   |
| Ads, bookings, messages  | course, price, delivery mode, proposed time, message, snapshots                                             | Marketplace and scheduling                  | Personal/contractual                               | PostgreSQL                                                     | Life of account/listing; archived or hidden on deletion                                                |
| Payments and ledger      | amount, commission, status, provider reference, ledger postings, idempotency keys                           | Simulated checkout, refunds, reconciliation | Financial; sensitive                               | PostgreSQL                                                     | 7 years target for finance records                                                                     |
| Payout accounts/requests | provider, encrypted account reference, amount, status, provider payout reference                            | Simulated tutor payouts                     | Sensitive; reference encrypted                     | PostgreSQL (reference AES-256-GCM)                             | 7 years target for finance records                                                                     |
| Resources and uploads    | listing metadata, sanitized file name, MIME, size, checksum, scan verdict, private storage key              | Digital resource delivery                   | Personal/business; files may contain personal data | Private local disk or private S3 bucket; never web root        | Life of listing; rejected/quarantined files 30 days target                                             |
| Reviews and revisions    | rating, comment, moderation status, revision history                                                        | Trust and moderation                        | Public content + personal author link              | PostgreSQL                                                     | Life of listing/account; hidden on deletion                                                            |
| Reports and moderation   | reporter, target, reason, snapshot, resolution, notes                                                       | Safety and disputes                         | Sensitive                                          | PostgreSQL                                                     | 2 years target                                                                                         |
| Support/admin audit      | actor, action, target, timestamp, sanitized details                                                         | Accountability and request log              | Sensitive                                          | PostgreSQL `AuditLog`; request log in API logs (metadata only) | 2 years target; append-only target                                                                     |
| Email outbox/suppression | recipient, template, status, message id, bounce/complaint                                                   | Transactional email and suppression         | Personal                                           | PostgreSQL; console outbox file in dev                         | 30 days after sent/dead target; suppression while needed                                               |
| Analytics                | event name, time bucket, allow-listed dimensions, HMAC actor bucket                                         | Funnel counts                               | De-identified                                      | PostgreSQL                                                     | 90 days target (not enforced)                                                                          |
| Operational events       | outcome, severity, sanitized details                                                                        | Reliability/security monitoring             | Internal                                           | PostgreSQL                                                     | 180 days target                                                                                        |
| Request logs             | request id, route, latency, status                                                                          | Operations/security                         | Internal metadata                                  | API log sink                                                   | 30 days target                                                                                         |

No table stores card numbers, CVV, raw bank credentials, or real payment
credentials. The payment provider is simulated. Payout references are the only
application-encrypted field; database, disk, backup, and transport encryption
remain deployment responsibilities.

## Access matrix

| Data class                                         | Anonymous | Signed-in user     | Tutor/seller       | Support                               | Moderator                             | Finance admin                | Super admin                |
| -------------------------------------------------- | --------- | ------------------ | ------------------ | ------------------------------------- | ------------------------------------- | ---------------------------- | -------------------------- |
| Public profile, published ads, visible reviews     | Read      | Read               | Read/write own     | Read                                  | Read/moderate                         | Read                         | Read/moderate              |
| Own account, bookings, payments, orders, resources | No        | Read/write own     | Read/write own     | Read via support tools                | Read via moderation tools             | Read finance view            | Read/write via admin       |
| Other users' email/account details                 | No        | No                 | No                 | Read-only with `users:read` and audit | Read-only with `users:read` and audit | No (finance aggregates only) | Read/write with audit      |
| Payout reference                                   | No        | Own only           | Own only           | No                                    | No                                    | Read for payout processing   | Read for payout processing |
| Payment/ledger/reconciliation                      | No        | Own transactions   | Own transactions   | No                                    | No                                    | Read/manage                  | Read/manage                |
| Reports/moderation notes                           | No        | Own reports        | Own reports        | Read with `reports:read`              | Read/resolve                          | No                           | Read/resolve               |
| Audit log                                          | No        | Own export entries | Own export entries | No                                    | `ops:read` only                       | `finance:read` only          | Read/export                |
| Analytics/ops dashboards                           | No        | No                 | No                 | `ops:read`                            | `ops:read`                            | `metrics:read`/`ops:read`    | Read                       |

Authorization is enforced in services and guards, not only in the UI. Admin
reads of user profiles and finance actions are audited. The source of truth for
role permissions is `api/src/auth/permissions.ts`.

## Processors and subprocessors

| Processor                                                 | Role                    | Data                                          | Notes                                                                         |
| --------------------------------------------------------- | ----------------------- | --------------------------------------------- | ----------------------------------------------------------------------------- |
| Self-hosted PostgreSQL (`hamclass-db`, staging container) | Primary datastore       | All database tables above                     | Local course infrastructure; no managed cloud processor                       |
| Local private disk (`api/private-storage`, `api/avatars`) | Object storage fallback | Resource files, avatars                       | Must be excluded from any web root and backed up by the operator              |
| S3/MinIO (optional, `S3_ENABLED=true`)                    | Private object storage  | Resource files                                | Private bucket only; signed/short-lived access through the API                |
| SMTP provider (optional)                                  | Transactional email     | Recipient, template data                      | Console transport is the default; no third-party mail processor is configured |
| Payment gateway (fake; optional NexPay adapter disabled)  | Simulated payment       | Amount, provider reference, callback metadata | No real card or bank data is collected in this project                        |
| Hosting/OS/log sink                                       | Runtime and logs        | Request metadata, sanitized errors            | Operator must restrict access and retention                                   |

There is no third-party advertising tracker, client analytics SDK, or
behavioural profiling service. First-party analytics are aggregated and
de-identified.

## Retention schedule and enforcement

These are the target periods for this project. Expired sessions and tokens are
rejected immediately, but the repository does **not** ship a scheduled purge
job; an operator must run a retention job (or database policy) before using real
data. Account deletion anonymizes the profile, revokes sessions, consumes
outstanding tokens, archives ads/resources, and hides reviews immediately.

| Record                           | Target retention                                  | Enforcement in this repo                                                                        |
| -------------------------------- | ------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| Active account/profile           | While account is active                           | Application data                                                                                |
| Deleted account profile          | Anonymize immediately; keep tombstone id          | `requestDeletion`                                                                               |
| Sessions                         | 30 min idle / 7 days absolute                     | Expiry checks; rows not purged automatically                                                    |
| Email verification               | 24 hours                                          | Expiry checks                                                                                   |
| Password reset                   | 1 hour                                            | Expiry checks                                                                                   |
| Financial/payment/payout records | 7 years                                           | Not purged by the app                                                                           |
| Audit log and moderation records | 2 years                                           | Append-only intent; no purge job                                                                |
| Analytics events                 | 90 days target                                    | No purge job; `ANALYTICS_RETENTION_DAYS` in `.env.example` is a documented target, not enforced |
| Operational events               | 180 days                                          | No purge job                                                                                    |
| Email outbox/suppression         | 30 days after sent/dead; suppression while needed | No purge job                                                                                    |
| Uploaded resources               | Life of listing; rejected/quarantined 30 days     | Manual/admin moderation                                                                         |
| Request logs                     | 30 days                                           | Deployment log rotation                                                                         |
| Backups                          | Operator-defined, encrypted, tested               | Deployment responsibility                                                                       |

## Request log (data-subject requests)

| Request               | How it is made                               | Evidence / log                                                                                        | Target response    |
| --------------------- | -------------------------------------------- | ----------------------------------------------------------------------------------------------------- | ------------------ |
| Access/export         | `POST /api/v1/users/me/export` with password | `AuditLog` action `account.export.requested` (success/failure)                                        | Immediate download |
| Deletion              | `POST /api/v1/users/me/delete` with password | `AuditLog` actions `account.deletion.requested` and `account.deletion.completed`; anonymized user row | Immediate          |
| Correction            | Profile/settings screens                     | Normal audit/request logs                                                                             | Immediate          |
| Objection/restriction | Support contact                              | Support note + audit entry                                                                            | 30 days            |
| Breach/incident       | Security contact                             | Incident record and sanitized logs                                                                    | Per runbook        |

Support identity checks and internal notes are recorded in `UserNote` and the
audit log. Never paste passwords, tokens, full payout references, or raw
personal data into tickets or logs; use the request id and record id instead.
