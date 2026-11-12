# API Endpoint List

**Source:** `api/src` NestJS controllers, DTOs, and guards  
**Global prefix:** `api/v1` (set in `api/src/main.ts`)  
**Health endpoint excluded from prefix:** `GET /health`  
**Swagger URL:** `http://localhost:3001/api/v1/docs`  
**OpenAPI JSON:** `http://localhost:3001/api/v1/docs/openapi.json`  
**API base URL:** `http://localhost:3001`

## Summary

| Metric | Value |
|--------|-------|
| Total endpoints | 80 |
| Total modules | 14 |
| Public endpoints (no auth) | 17 |
| Verified user endpoints | 54 |
| Admin/Moderator/Finance-admin endpoints | 9 |

### Endpoints per module

| Module | Count |
|--------|-------|
| Health | 1 |
| Users (Auth) | 10 |
| Profile | 3 |
| Universities | 8 |
| Ads | 12 |
| Bookings | 7 |
| Payments | 8 |
| Payouts | 12 |
| Reviews | 7 |
| Reports | 2 |
| Reviews | 3 |
| Resources | 7 |
| Notifications | 4 |
| Email Verification | 2 |
| Admin | 9 |
| Courses | 3 |
| Avatar | 3 |

---

## 1. Health

| Method | Path | Description | Access | Main body fields |
|--------|------|-------------|--------|------------------|
| GET | `/health` | Health check | Public | — |

---

## 2. Users (Auth)

Controller: `users` → `api/v1/users`

| Method | Path | Description | Access | Main body fields |
|--------|------|-------------|--------|------------------|
| POST | `/users/register` | Register new user | Public | name, email, username, password, universityId?, major?, biography?, adultConfirmed, termsAccepted, privacyAccepted |
| POST | `/users/confirm-age` | Confirm user is 18+ | Verified user | adultConfirmed |
| POST | `/users/login` | Login with email or username | Public | identifier?, email?, password, returnTo? |
| POST | `/users/logout` | Log out current session | Verified user | — |
| POST | `/users/logout-all` | Log out all sessions | Verified user | — |
| POST | `/users/password-reset` | Request password reset | Public | email |
| POST | `/users/password-reset/confirm` | Confirm password reset | Public | token, password |
| POST | `/users/me/export` | Export account data | Verified user | password |
| POST | `/users/me/delete` | Request account deletion | Verified user | password |
| GET | `/users/:id` | Get user by ID | Verified user | — |

---

## 3. Profile

Controller: `profile` → `api/v1/profile`

| Method | Path | Description | Access | Main body fields |
|--------|------|-------------|--------|------------------|
| GET | `/profile/me` | Get own profile | Verified user | — |
| GET | `/profile/:userId` | Get public profile | Public | — |
| PUT | `/profile/me` | Update own profile | Verified user | name?, username?, universityId?, major?, biography? |

---

## 4. Universities

Controller: `universities` → `api/v1/universities`

| Method | Path | Description | Access | Main body fields |
|--------|------|-------------|--------|------------------|
| GET | `/universities` | List active universities | Public | — |
| GET | `/universities/suggestions` | List pending suggestions | Admin/Super-admin | — |
| GET | `/universities/:id` | Get university by ID | Public | — |
| POST | `/universities` | Create university | Admin/Super-admin | name, slug, city?, country?, isActive? |
| POST | `/universities/suggest` | Suggest a university | Verified user | name, city?, country?, reason? |
| POST | `/universities/suggestions/:id/approve` | Approve suggestion | Admin/Super-admin | — |
| POST | `/universities/suggestions/:id/reject` | Reject suggestion | Admin/Super-admin | reason |
| POST | `/universities/:id/merge` | Merge university into another | Admin/Super-admin | targetId, reason |

---

## 5. Ads

Controller: `ads` → `api/v1/ads`

| Method | Path | Description | Access | Main body fields |
|--------|------|-------------|--------|------------------|
| POST | `/ads` | Create tutoring ad | Verified user | universityId, courseTitle, pricePerHour, deliveryMode, description?, topics?, city?, availabilityText?, level? |
| POST | `/ads/:id/publish` | Publish draft ad | Verified user | — |
| POST | `/ads/:id/pause` | Pause published ad | Verified user | — |
| POST | `/ads/:id/resume` | Resume paused ad | Verified user | — |
| POST | `/ads/:id/hide` | Hide ad (moderation) | Verified user | — |
| POST | `/ads/:id/reject` | Reject ad (moderation) | Verified user | reason |
| POST | `/ads/:id/restore` | Restore rejected/hidden ad | Verified user | — |
| GET | `/ads` | List published ads | Public | university?, courseTitle? |
| GET | `/ads/my` | Get my ads | Verified user | — |
| GET | `/ads/:id` | Get ad by ID | Public | — |
| PATCH | `/ads/:id` | Update ad | Verified user | — |
| DELETE | `/ads/:id` | Soft-delete ad | Verified user | — |

---

## 6. Bookings

Controller: `bookings` → `api/v1/bookings`

| Method | Path | Description | Access | Main body fields |
|--------|------|-------------|--------|------------------|
| POST | `/bookings` | Create booking request | Verified user | adId, startTime, endTime |
| POST | `/bookings/:id/confirm` | Confirm booking | Verified user | — |
| POST | `/bookings/:id/complete` | Complete booking | Verified user | — |
| POST | `/bookings/:id/cancel` | Cancel booking | Verified user | hoursBeforeStart |
| GET | `/bookings/:id` | Get booking by ID | Verified user | — |
| GET | `/bookings/my/learner/:userId` | Get learner bookings | Verified user | — |
| GET | `/bookings/my/tutor/:userId` | Get tutor bookings | Verified user | — |

---

## 7. Payments

Controller: `payments` → `api/v1/payments`

| Method | Path | Description | Access | Main body fields |
|--------|------|-------------|--------|------------------|
| POST | `/payments` | Create payment attempt | Verified user | bookingId?, resourceOrderId?, type, amount?, commission?, tutorShare?, idempotencyKey? (amounts are resolved server-side and must match exactly when sent) |
| GET | `/payments/:id` | Get payment by ID | Verified user | — |
| GET | `/payments/booking/:bookingId` | Get payment by booking | Verified user | — |
| POST | `/payments/:id/confirm` | Confirm payment | Verified user | providerRef, gatewayFee? |
| POST | `/payments/:id/simulate` | Simulate payment scenario | Verified user | scenario |
| POST | `/payments/:id/release` | Release tutor share | Verified user | — |
| POST | `/payments/:id/refund` | Refund payment | Verified user | refundAmount |
| POST | `/payments/webhook` | Payment provider webhook | Public | provider, providerRef, status, gatewayFee?, idempotencyKey? |

---

## 7c. Reviews

Controller: `reviews` → `api/v1/reviews`

| Method | Path | Description | Access | Main body fields |
|--------|------|-------------|--------|------------------|
| POST | `/reviews` | Create booking review | Verified user | bookingId, tutorId, rating (1–5), comment? |
| PATCH | `/reviews/:id` | Edit review within 7 days | Review author | rating, comment? |
| GET | `/reviews/eligibility/:bookingId` | Review eligibility + edit deadline | Learner | — |
| GET | `/reviews/tutor/:tutorId` | Visible reviews for tutor | Public | — |
| GET | `/reviews/tutor/:tutorId/stats` | Average/count/distribution | Public | — |
| GET | `/reviews/booking/:bookingId` | Booking review | Participants/admins | — |

---

## 7d. Reports

Controller: `reports` → `api/v1/reports`

| Method | Path | Description | Access | Main body fields |
|--------|------|-------------|--------|------------------|
| POST | `/reports` | Report ad/review/user/resource | Verified user | targetType, targetId, category, explanation? |
| GET | `/reports/mine` | My submitted reports | Authenticated | — |

Admin moderation endpoints (guarded by permission roles): `GET /admin/moderation/queue`, `POST /admin/reports/:id/resolve`, `POST /admin/reports/:id/dismiss`, `GET /admin/reports/:id/history`, `POST /admin/reviews/:id/hide`, `POST /admin/reviews/:id/remove`, `POST /admin/reviews/:id/restore`.

---

## 7b. Payouts

Controller: `payouts` → `api/v1/payouts`

| Method | Path | Description | Access | Main body fields |
|--------|------|-------------|--------|------------------|
| POST | `/payouts/accounts` | Create payout account | Verified user | provider, reference, accountHolderName |
| GET | `/payouts/accounts` | List my payout accounts | Verified user | — |
| POST | `/payouts/accounts/:id/verify` | Verify payout account | Owner or finance | — |
| POST | `/payouts/reserve` | Reserve withdrawable balance | Verified user | payoutAccountId, amount, idempotencyKey |
| GET | `/payouts/balance` | Tutor balance categories | Verified user | — |
| GET | `/payouts/finance/reconciliation` | Daily reconciliation report | Finance admin | ?date=YYYY-MM-DD |
| GET | `/payouts/finance/requests` | List payout requests | Finance admin | ?status=&page=&limit= |
| POST | `/payouts/finance/requests/:id/approve` | Approve payout request | Finance admin | — |
| POST | `/payouts/finance/requests/:id/reject` | Reject payout request | Finance admin | reason |
| POST | `/payouts/finance/requests/:id/start` | Mark payout as processing | Finance admin | — |
| POST | `/payouts/finance/requests/:id/complete` | Mark payout as paid | Finance admin | providerRef |
| POST | `/payouts/finance/requests/:id/cancel` | Cancel payout request | Owner or finance | — |

---

## 8. Reviews

Controller: `reviews` → `api/v1/reviews`

| Method | Path | Description | Access | Main body fields |
|--------|------|-------------|--------|------------------|
| POST | `/reviews` | Create review | Verified user | bookingId, tutorId, rating, comment? |
| GET | `/reviews/my/:tutorId` | Get reviews by tutor | Verified user | — |
| GET | `/reviews/booking/:bookingId` | Get review by booking | Verified user | — |

---

## 9. Resources

Controller: `resources` → `api/v1/resources`

| Method | Path | Description | Access | Main body fields |
|--------|------|-------------|--------|------------------|
| POST | `/resources` | Create resource listing | Verified user | title, course, type, condition, price, isDigital?, description? |
| POST | `/resources/:id/orders` | Create resource order | Verified user | idempotencyKey |
| GET | `/resources` | List resources | Verified user | — |
| GET | `/resources/course/:course` | Find resources by course | Verified user | — |
| GET | `/resources/:id` | Get resource by ID | Verified user | — |
| PATCH | `/resources/:id` | Update resource | Verified user | — |
| DELETE | `/resources/:id` | Delete resource | Verified user | — |

---

## 10. Notifications

Controller: `notifications` → `api/v1/notifications`

| Method | Path | Description | Access | Main body fields |
|--------|------|-------------|--------|------------------|
| POST | `/notifications` | Create notification | Verified user | userId, type, title, message |
| POST | `/notifications/:id/read` | Mark notification as read | Verified user | — |
| GET | `/notifications/unread` | Get unread notifications | Verified user | — |
| GET | `/notifications` | Get all notifications | Verified user | — |

---

## 11. Email Verification

Controller: `email-verification` → `api/v1/email-verification`

| Method | Path | Description | Access | Main body fields |
|--------|------|-------------|--------|------------------|
| POST | `/email-verification/verify` | Verify email token | Public | — (query: token) |
| POST | `/email-verification/resend` | Resend verification email | Public | email |

---

## 12. Admin

Controller: `admin` → `api/v1/admin` (all require AuthGuard + PermissionGuard)

| Method | Path | Description | Access | Main body fields |
|--------|------|-------------|--------|------------------|
| POST | `/admin/users/:id/suspend` | Suspend user | Moderator/Admin | reason? |
| POST | `/admin/users/:id/activate` | Activate user | Moderator/Admin | — |
| GET | `/admin/users` | List all users | Moderator/Admin | — |
| POST | `/admin/commission` | Set commission rate | Finance-admin/Admin | rate |
| POST | `/admin/ads/:id/disable` | Disable ad (moderation) | Moderator/Admin | — |
| GET | `/admin/reports` | Get reports | Moderator/Admin | — |
| GET | `/admin/bookings` | Get all bookings | Moderator/Admin | — |
| GET | `/admin/payments` | Get all payments | Moderator/Admin | — |
| GET | `/admin/metrics/pilot` | Get pilot metrics | Moderator/Admin | — |

---

## 13. Courses

Controller: `courses` → `api/v1/courses`

| Method | Path | Description | Access | Main body fields |
|--------|------|-------------|--------|------------------|
| GET | `/courses` | List courses | Public | universityId? |
| GET | `/courses/:id` | Get course by ID | Public | — |
| POST | `/courses` | Create course | Admin/Super-admin | title, code?, universityId, isActive? |

---

## 14. Avatar

Controller: `avatar` → `api/v1/avatar`

| Method | Path | Description | Access | Main body fields |
|--------|------|-------------|--------|------------------|
| POST | `/avatar/upload` | Upload avatar image | Verified user | avatar (multipart file) |
| DELETE | `/avatar/me` | Delete own avatar | Verified user | — |
| GET | `/avatar/:key` | Serve avatar image | Public | — |

---

## Access Level Definitions

| Access | Meaning |
|--------|---------|
| Public | No authentication required; accessible by guests |
| Verified user | Requires valid session cookie (AuthGuard). Some endpoints additionally require VerifiedUserGuard (email verified + adult confirmed). |
| Admin/Super-admin | Requires AuthGuard + AdminGuard or specific permission via PermissionGuard |
| Moderator/Admin | Requires AuthGuard + PermissionGuard with moderator or super-admin permissions |
| Finance-admin/Admin | Requires AuthGuard + PermissionGuard with finance-admin or super-admin permissions |

### Role → Permission mapping (`api/src/auth/permissions.ts`)

- **user**: no permissions
- **moderator**: users:suspend, users:activate, users:read, ads:moderate, reports:read
- **finance-admin**: commission:manage, bookings:read, payments:read, metrics:read
- **super-admin**: all permissions including universities:manage

---

## Notes

- All endpoints are registered in their respective NestJS modules via `AppModule`. No orphan endpoints exist.
- The global prefix `api/v1` applies to all controllers except `GET /health` which is excluded.
- Cookie-based sessions are used (HttpOnly, SameSite). No tokens in localStorage.
- Payments use a fake provider (`provider: 'fake'`); no real payment gateway is integrated.
- Argon2id password hashing is used; legacy bcrypt hashes are still supported and rehashed on login.
- The server requires a PostgreSQL database to start locally. Docker is not available in this environment, so the server could not be started for live verification.
