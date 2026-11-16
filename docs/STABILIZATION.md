# Hamclass Stabilization

This document records the stabilization pass that reconciled the Hamclass codebase
(a peer tutoring marketplace, university course project) with the **real local
environment**: PostgreSQL 17 on `127.0.0.1:5433`, no Docker, no Redis, no MinIO,
no mail server. It was written by reading the full commit history and then
fixing every divergence until the app really runs end to end.

Everything below separates **[verified]** (actually executed and observed) from
**[written only]**.

## 1. Timeline of the history (from `git log --stat --reverse`)

| Phase | Commits (approx.) | What it did | Agent-style conventions observed |
| --- | --- | --- | --- |
| Setup | `723d057`, `12aaa81`, `6f2244e` | Initial MVP: NestJS API skeleton, Prisma schema, first migration, Session/PasswordReset models, unit tests. | Single flat module layout, checklist started. |
| Phase 0/1 (docs/analytics) | `a102fc0` … `13737bd` | University directory foundation, privacy metrics contract, JWT secret enforcement, planning docs. | Contract-first naming (`packages/shared`), doc-heavy commits. |
| Phase 2 (shared API/local) | `d054975` … `112236e` | Seed command wiring, Redis/S3/tooling "foundations", CI workflow, env templates. | Optional services introduced but assumed present; `.env.development/.staging/.production` example split. |
| Phase 3 (design) | `877f65e` … `8958638` | Wireframes, Persian RTL screens, Jalali dates, filter tests. | Design tokens in `design/hamclass-ui`, shared "states" module. |
| Phase 4 (ledger) | `bc894fe` … `b46d0ec` | Double-entry ledger, CHECK constraints, append-only triggers, transactional state machines. | Hand-written SQL in `migrations/20261103xxxx_phase4_*`. |
| Phase 5 (auth) | `cbc1dcc` … `503bf8f` | Signup, consent, argon2 hashing, throttled login, cookie sessions, reset, RBAC, export/deletion. | Guards per role (`admin.guard`, `finance-admin.guard`), session cookie helpers. |
| Phase 6/7 (profile/ads) | `5cd4015` … `243d98d` | Avatar upload, university merge queue, ad CRUD + state machine, SSR ad detail. | `university` free-text field still on `User` (legacy) next to `universityId`. |
| Demo/frontend | `0db155f` … `da0c3e2` | Demo seed + DEMO.md, UI kit, pages (ads list/detail, register, auth, create ad, dashboard), university list fixes. | Web fetches API directly; base URL/port drift appears here. |
| Docs + fixes | `a44f9c3`, `0ea0b3a`, `1ecf3d6`, `50fa37d`, `91254ad`, `621f766` | API endpoint list doc, ad/booking validation fixes, Phase 8 discovery/search, Phase 9 requests/scheduling, Phase 10 payments/ledger/payouts, Phase 11 reviews/reports/moderation. | Larger modules (payments, reviews, reports) added quickly; only tested with mocks. |
| UI redesign | `853070f`, `b02f78a`, `da36e10` | Design tokens, shared UI kit (Button/Card/Select/…), redesign. | Kept in `design/hamclass-ui` + `web/src` components. |
| Phase 12 (resources) | `97b849b` … `112a44c` | Digital resource marketplace: schema + migration, quarantine scanner, private storage, checkout, downloads, dashboards. | Local-disk storage adapter added (`api/private-storage`). |
| Migration repair (pre-stabilization) | `803ef29` … `cf5f966` | Rebuilt `202610301000_init` as a generated baseline, fixed trigram indexes migration, removed superseded data migrations, repaired seed import. | Left the DB layer in a state where `migrate deploy` could succeed — this pass verified it. |

### Conflicting agent conventions

- **Two university fields on `User`**: legacy free-text `university` column plus
  the normalized `universityId` relation. Kept both (schema is the intended
  design); the free-text field is only a display snapshot now.
- **Two password hashers**: `bcrypt` (seed) and `argon2` (new users).
  `user.service.validateUser` accepts both; seeded bcrypt hashes verified.
- **Trigram indexes both in schema.prisma (`map:`) and hand-written SQL** —
  reconciled by keeping the hand-written `20261102000100` migration and making
  the baseline not duplicate them.
- **Web ↔ API transport**: direct browser → API calls with configurable base
  URL; dev proxy also exists. See §5.

## 2. Suspicious spots found while reading history

1. `Ad.courseTitle` referenced by the trigram migration but (historically) not
   created by the init migration — fixed pre-stabilization by regenerating the
   baseline; **verified on a clean DB** in this pass.
2. Seed did not include the required universities (Tarbiat Modares, K.N. Toosi,
   Alzahra) and had no moderator/finance-admin demo accounts — fixed.
3. API boot errors through `InstanceLoader` — investigated in §3.
4. Web "Failed to fetch" in university pickers — investigated in §5.
5. Checklist `cheaklist.md` items ticked without real runs — §6.

## 3. Database layer — findings and fixes

| # | Finding | Fix | Status |
| --- | --- | --- | --- |
| 1 | Fresh DB + `prisma migrate deploy` | Ran on `tutoring` recreated from scratch: all 5 migrations applied. | [verified] 2026-11-16 |
| 2 | `prisma migrate diff --from-migrations --to-schema-datamodel` | Empty diff — migrations exactly match schema. | [verified] 2026-11-16 |
| 3 | Seed idempotency | Ran `pnpm db:seed` twice; no errors, upserts. | [verified] 2026-11-16 |
| 4 | Seed missing universities | Added Tarbiat Modares, K.N. Toosi, Alzahra (15 universities total, all approved+active, Persian names + English aliases). | [verified] |
| 5 | Seed demo roles | `Role` rows come from `20261103000400_phase4_constraints` (`user`, `moderator`, `finance-admin`, `super-admin`); no `support` role exists, so no support account was added. Added `moderator/moderator123` and `finance_admin/finance123`. | [verified] |
| 6 | Seeded passwords | All 7 demo passwords verify against their bcrypt hashes (`bcrypt.compare`). Login behavior itself is proven in the smoke test (§4). | [verified] |

## 4. API layer — findings and fixes

(to be filled in as fixes land)

## 5. Web layer — findings and fixes

(to be filled in)

## 6. Checklist honesty

(to be filled in after the smoke test)

## 7. Remaining known issues

(to be filled in)
