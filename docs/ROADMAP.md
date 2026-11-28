# EventSync — Implementation Roadmap

> Five release-gated milestones. **M1–M5 are implemented and verified locally on 19–25 November 2026; the recorded results are below.** A frontend-only redesign followed on 26–28 November 2026, replacing the original visual system with a light-first ink/chartreuse theme and persistent dark mode while leaving APIs and domain behavior unchanged. No milestone is marked complete without passing checks and a manual acceptance demo. The repository is committed locally; nothing was pushed or deployed to public hosting.

## Execution rules

1. Work on one milestone at a time.
2. Begin each milestone with a short file-level plan.
3. Implement the smallest vertical slice that is runnable and testable.
4. Run lint, typecheck, migrations, and relevant tests.
5. Report actual pass/fail results honestly; fix failures before moving on.
6. Update the four existing docs; do not add unnecessary documentation files.
7. Stop after each milestone and wait for approval.
8. Provide an interview-focused Hinglish walkthrough after each milestone.

Every milestone must leave the application runnable from a clean checkout, with no feature described as complete unless it has been exercised.

## Status

| Milestone | Status |
|---|---|
| M1 — Foundation + Authentication | Implemented and verified locally (19 Nov 2026) |
| M2 — Event Management + UI | Implemented and verified locally (20 Nov 2026) |
| M3 — Real-Time Seat Booking | Implemented and verified locally (20 Nov 2026) |
| M4 — Payments + QR Tickets | Implemented and verified locally (21 Nov 2026); real Razorpay test mode unverified without keys |
| M5 — Dashboards + Testing + Deployment | Implemented and verified locally (25 Nov 2026); production containers validated locally, real Razorpay test mode unverified without keys, no public hosting deployment |
| Frontend redesign (post-M5) | Implemented and verified locally (26–28 Nov 2026); frontend-only, APIs and data model unchanged |

## M1 — Foundation + Authentication

**Goal:** a production-shaped skeleton with the complete relational model, working authentication, and the visual foundation.

### Build

- npm workspaces: `client`, `server`, `shared`; TypeScript strict.
- Vite/React client, Express server, shared Zod schemas.
- Docker Compose: PostgreSQL 16 on `5433`, Redis 7 on `6379`.
- Full Prisma schema and initial migration:
  - `User`, `RefreshToken`
  - `Event`, `SeatSection`, `Seat`
  - `Booking`, `BookingSeat`, `SeatAllocation`
  - `Payment`, `Ticket`, `WebhookEvent`
- Constraints: `SeatAllocation.seatId UNIQUE`; unique event seat identity; unique booking reference; unique provider IDs; unique webhook event ID.
- Auth: register, login, refresh, logout, me; bcrypt; 15-minute access JWT; rotating 7-day refresh token; reuse detection.
- RBAC middleware and admin-only user list.
- Zod validation, request IDs, error envelope, structured logs, rate limiting.
- Health/readiness checks; graceful shutdown.
- Design foundation (original M1 system, later superseded by the 26 Nov 2026 redesign): charcoal/ivory/coral tokens, Fraunces/Manrope/JetBrains Mono, film grain, app shell, landing page, split-screen auth pages, account page.
- Local quality gates: lint, typecheck, test, build.

### Checkpoints

1. Repo, Docker, and health checks.
2. Schema, migration, seed, constraint tests.
3. Auth, refresh rotation, RBAC, rate limits.
4. Design tokens, shell, auth UI, responsive checks.

### Verification

```bash
npm install
npm run db:up
npm run db:migrate
npm run db:seed
npm test
npm run typecheck
npm run lint
npm run build
```

Tests must cover: health, registration, duplicate email, validation, login, current user, refresh rotation and reuse, logout, rate limiting, RBAC, and direct database uniqueness constraints.

#### Recorded result — 19 Nov 2026

| Check | Result |
|---|---|
| Install | 453 packages installed |
| Migration | Initial migration applied to the development and test databases |
| Seed | 3 demo accounts created |
| Tests | 2 files, 12 tests passed (13.48s) |
| Typecheck | Passed in all three workspaces |
| Lint | 0 errors, 0 warnings |
| Build | Client and server builds passed |

Live API smoke test: registration `201 CUSTOMER`; `/me` `200`; admin login `200`; admin user list `200`; customer on the admin route `403 FORBIDDEN`; refresh `200`; reused refresh token `401 REFRESH_TOKEN_REUSED`; logout `204`.

Live UI smoke test: landing page rendered with the fonts and theme in use at the time; hero image loaded; no horizontal overflow at the tested desktop viewport. Customer login reached `/account`; reload restored the session through the refresh cookie; no tokens were stored in `localStorage` or `sessionStorage`; the refresh cookie was not visible to JavaScript. Logout landed on `/` and stayed logged out after reload.

The UI check was manual at a desktop viewport. Mobile layouts are implemented but were not separately screenshot-verified in this run.

### Acceptance

- Clean install and boot from documented commands.
- Register/login/refresh/logout/me work.
- Customers cannot self-assign organizer/admin; admin route rejects customers.
- Reusing a rotated refresh token revokes the token family.
- Duplicate `SeatAllocation.seatId` insert fails at the database level.
- Lint, typecheck, tests, and build pass locally.
- No secrets committed.

All items above were exercised in the 19 November 2026 run. The repository was initialized later; the current workspace is committed locally.

## M2 — Event Management + UI

**Goal:** organizers create and publish real inventory; customers discover events and view details.

### Build

- Organizer event CRUD under `/api/v1/organizer/events`: draft, edit, publish, unpublish, archive.
- Organizer-only RBAC plus ownership filters on every query; foreign event IDs return `404`.
- Seat sections with row counts, seats per row, price tiers, and server-generated `A..Z`, `AA...` seats.
- Maximum 1,000 seats per event; unique section names; transactional section/seat writes.
- Freeze layout and pricing after publish; metadata edits remain allowed on published events.
- Publish checklist and server validation for description length, cover image, future start, sections, seat count, and max seats per order.
- Public discovery with search, category, city, date filters, and cursor pagination.
- Public event detail with venue, timezone, description, image, sections, and price range.
- Seed 8 published events, 1 draft, and 612 seats across varied categories and cities.
- Discovery landing and detail pages; organizer list/create/manage pages. (Visual design later replaced by the 26 Nov 2026 redesign.)

### Tests

- Organizer ownership and customer denial.
- Published-only visibility, including `404` after unpublish/archive.
- Public search, category/city/date filters, ordering, cursor pagination, and invalid cursors.
- Seat identity uniqueness and generation limits.
- Draft-only layout changes and frozen layout/pricing after publish.
- Server-side pricing and publish validation.
- Metadata partial updates preserving untouched fields.

### Verification

```bash
npm test
npm run typecheck
npm run lint
npm run build
```

#### Recorded result — 20 Nov 2026

| Check | Result |
|---|---|
| Migration | No new migration required; the existing event/seat schema covers M2 |
| Seed | 8 published events, 1 draft, 612 seats |
| Tests | 6 files, 36 tests passed (32.91s) — 24 new M2 tests |
| Typecheck | Passed in all three workspaces |
| Lint | 0 errors, 0 warnings |
| Build | Client and server builds passed |
| Public API | Returned 8 published events; drafts excluded |
| Discovery UI | Search “laugh” → 1; Comedy → 2; Mumbai → 2; load-more reached all 8 |
| Organizer UI | Login → create draft → add 2×4 section at ₹500 → publish → public detail |

Live organizer smoke flow: the draft appeared in the organizer list, the publish checklist blocked until a section existed, the public page exposed the title/section/price, unpublish hid the page, and archive stopped further edits. A public request after unpublish and after archive returned `404`. The temporary event was deleted afterward, restoring the seed state.

### Acceptance

- Organizers can manage only their own events.
- Customers see only published events.
- Seat inventory is valid and API-priced.
- Discovery and detail pages are responsive and match the design direction.

All functional items above were exercised in the 20 November 2026 run. The UI checks were manual at a desktop viewport; mobile layouts are implemented but were not separately screenshot-verified in this run. The repository was initialized later; the current workspace is committed locally.

## M3 — Real-Time Seat Booking

**Goal:** customers select seats through expiring holds, with live availability across sessions.

### Build

- Availability snapshot combining PostgreSQL allocations with Redis holds.
- Redis keys and Lua scripts for atomic acquire and owner-safe, idempotent release.
- Configurable five-minute selection TTL; maximum six seats; per-user hold rate limits that fail closed.
- Owner-only hold lookup and release; expired holds swept every second and broadcast as `expired`.
- Checkout extension to ten minutes and owner-checked extension were delivered in M4.
- Socket.IO event rooms and versioned events; reconnect snapshot refresh.
- Accessible seat map with keyboard-activatable seats, mobile layout, non-color-only states, and countdown.
- Redis failure fails closed with `503` for seat maps, holds, and the hold rate limiter.

### Tests

- 50 parallel attempts on one seat produce exactly one hold.
- Multi-seat request with one unavailable seat leaves zero partial holds.
- Hold expiry, owner-only release, hold rate limiting, and Redis-down failure.
- Two-client socket updates, expiration broadcasts, reconnect snapshot, and rejoin refresh.
- Browser checks for focusable seats, keyboard activation, and non-color-only states; mobile layout is implemented but the in-app browser viewport could not be reduced below 1112px.

#### Recorded result — 20 Nov 2026

| Check | Result |
|---|---|
| Migration | No new migration required; Redis holds sit beside the existing seat/allocation schema |
| Seed | Unchanged: 8 published events, 1 draft, 612 seats |
| Tests | 10 files, 54 tests passed (65.33s) — 18 new M3 tests |
| Concurrency | 50 simultaneous attempts on one seat: exactly one `201`; overlapping multi-seat requests: no partial holds |
| Typecheck | Passed in all three workspaces |
| Lint | 0 errors, 0 warnings |
| Build | Client and server builds passed; Vite reported a >500 kB entry-chunk warning |
| Hold API | Two-seat hold `201`; reload restore via `GET /holds/:id` `200`; release `200`; idempotent repeat `204`; wrong owner `403` |
| Expiry | 30-second TTL reached zero with no manual release; notice shown, seat `AVAILABLE`, sessionStorage cleared; default restored to 300 seconds |
| Conflict | Organizer hold on a selected seat made the customer request `409`; conflict seat removed and refreshed map disabled it |
| Realtime | Cross-client hold/release reflected without reload; offline banner appeared, then cleared after automatic reconnect |
| Auth | Signed-out hold CTA redirected to `/login` with return path; login returned to the same seat page |
| Seat cap | Fifth selection blocked by the event's four-seat limit |
| Responsive | Mobile layout and sticky action bar implemented; not screenshot-verified below the 1112×670 in-app viewport |

The expiry test temporarily started the API with the minimum supported 30-second TTL. The normal dev stack was then restored with the default 300-second TTL. Socket payloads carried only seat IDs, expiry, version, and reason.

### Acceptance

- One seat has at most one active hold.
- Partial multi-seat holds are impossible.
- Live updates arrive within the demo threshold and are advisory only.
- No personal data in socket payloads.
- M3 ends at a valid hold; no payment yet.

All functional items above were exercised in the 20 November 2026 run. Keyboard focus moved seat-to-seat with Tab, Space activated the focused seat, and the focus ring was visible. Desktop checks used the live accessibility tree and DOM because the in-app screenshot tool reported no visible tab. Mobile layouts are implemented but were not separately verified. The repository was initialized later; the current workspace is committed locally.

## M4 — Payments + QR Tickets

**Goal:** a hold becomes a paid, confirmed booking exactly once, with a verifiable QR ticket.

### Build

- Booking creation from a valid hold; extend hold and booking expiry.
- Server-side totals; idempotency key; duplicate requests return the existing booking.
- Razorpay test order creation; payment persistence.
- Expiry job and reconciliation job under a PostgreSQL advisory lock.
- Signature verification; payment fetch; amount/currency/captured validation.
- Transactional confirmation with booking row lock and unique seat allocations.
- Raw-body webhook verification; `WebhookEvent` deduplication; shared confirmation service.
- Failed, expired, out-of-order, and late payment handling.
- HMAC-signed, versioned QR token; ticket page; verify/redeem.
- Checkout UI and payment states.

### Tests

- Price tampering and duplicate booking creation.
- Forged signature and amount mismatch.
- Parallel confirmation: exactly one confirmed, one review/conflict.
- Duplicate webhook: no duplicate booking or ticket.
- Late payment: `PAYMENT_REVIEW`, never overriding an allocation.
- QR tamper, unauthorized ticket access, idempotent redemption.
- End-to-end test-mode flow.

#### Recorded result — 21 Nov 2026

| Check | Result |
|---|---|
| Migration | `20261120140000_m4_payment_booking_constraint` applied; adds unique `Payment.bookingId` to keep one order/payment per booking |
| Seed | Unchanged: 8 published events, 1 draft, 612 seats; seeded events cap orders at 4 seats while the documented event maximum stays 6 |
| Tests | 15 files, 83 tests passed (98.00s) — 29 new M4 tests |
| Typecheck | Passed in all three workspaces |
| Lint | 0 errors, 0 warnings |
| Build | Client and server builds passed; Vite reported the pre-existing >500 kB entry-chunk warning |
| Checkout | Two-seat hold extended to `10:00`; server total ₹2,500 for two ₹1,250 seats; provider mode `mock` |
| Failure path | Declined mock payment showed a payment-problem state, issued no tickets, and kept the hold active |
| Success path | Retried mock capture, signature verified, booking `CONFIRMED`, two signed QR tickets issued |
| Booking UI | `/bookings` showed `CONFIRMED`, `2 QR tickets issued`, and ₹2,500; detail listed both valid tickets and seat prices |
| Ticket UI | `/tickets/:id` rendered the signed QR, booking reference, event, seat, and test-mode label |
| Door desk | Organizer check returned “Ready to admit”; redeem returned “Come in.” with status `REDEEMED` |
| Replay | Repeating the redeem returned “Already redeemed” and created no second entry |
| Tamper | Flipping one signature character returned `422 VALIDATION_ERROR` and “Do not admit” |
| Seat truth | After confirmation, the seat map showed A-1 and A-2 as `SOLD` |
| Webhooks | Raw-body HMAC verification, `WebhookEvent` dedup, replay, retry recovery, and amount/currency mismatch review covered by 8 tests |
| Reconciliation | Advisory-lock run expires stale bookings, releases holds, and flags captured-but-unconfirmed payments; 4 tests |
| Real Razorpay | Implemented but **not exercised** without `rzp_test_...` keys; the local mock adapter was used end to end |

The browser run used the seeded customer and organizer accounts at a desktop viewport. The in-app screenshot tool reported no visible tab, so checks used the live DOM and accessibility data; no screenshots were captured and mobile was not separately screenshot-verified.

### Acceptance

- No two confirmed allocations for a seat.
- Payment success after expiry never double books.
- Tickets are issued once and verifiable.
- All revenue and checkout flows are labeled test mode.
- End-to-end demo: discover → hold → pay → confirm → verify QR.

All M4 acceptance items were exercised on 21 November 2026 using the local mock adapter: automated tests cover parallel confirmation, late-payment review, duplicate webhooks, and QR tampering; the browser run covered the full discover → hold → pay → confirm → verify → redeem flow. Real Razorpay test-mode checkout was not exercised because no `rzp_test_...` keys were supplied. The repository was initialized later; the current workspace is committed locally.

## M5 — Dashboards + Testing + Deployment

**Goal:** complete roles, harden the system, prove correctness, and ship a reproducible demo.

### Build

- Organizer dashboard: own events, bookings, tickets sold, sell-through, test-mode revenue.
- Organizer per-event analytics with sections, attendees, revenue, and sell-through; ownership enforced in every query.
- Admin overview, user list/role changes, event moderation, booking search/detail/cancellation, and payment-review queue.
- Payment-review recheck, provider refund creation, and provider refund verification; closure only from provider truth.
- Append-only `AuditLog` for privileged actions, with actor, entity, bounded metadata, IP, user agent, and timestamp.
- Admin authorization re-reads the current database role; role changes revoke target sessions.
- Security pass: root health probe, login timing equalization, payment rate limiting, production origin/secret/payment guards, CSP/HSTS/security headers.
- Full E2E smoke script, concurrency/load script, and CI workflow.
- Multi-stage server/client Dockerfiles, nginx SPA/API/socket proxy, production Compose with one-shot migrations and healthchecks.
- Warm paper organizer/admin UI with route-level lazy loading and vendor chunking.
- README with setup, demo accounts, architecture, APIs, measured evidence, deployment, and limitations.

### Tests

- Organizer and admin isolation, including cross-organizer `404`.
- Analytics correctness from real database rows and test-mode labels.
- Admin role change, session revocation, moderation, booking cancellation, and audit entries.
- Payment-review recheck/refund/verification, mismatch rejection, and no manual refund closure.
- Security headers, CORS allowlist, root health, unknown routes, and malformed JSON.
- Live API smoke flow and same-seat contention.
- Load results recorded with conditions and methodology.
- Production container startup, migrations, health, SPA fallback, and security headers.
- Clean install, dependency audit, and secret scan.

#### Recorded result — 25 Nov 2026

| Check | Result |
|---|---|
| Migration | `20261121180000_m5_dashboard_admin_audit` applied: `PaymentStatus.REFUNDED`, refund/review fields, `AuditLog`, indexes |
| Tests | 18 files, 92 tests passed (115.23s) — 9 new M5 tests |
| Typecheck | Passed in all three workspaces |
| Lint | 0 errors, 0 warnings |
| Build | Client and server builds passed; lazy routes and manual vendor chunks |
| Dependency audit | Clean install of 470 packages; **0 vulnerabilities** |
| Organizer UI | Real captured revenue ₹2,500, 2 seats, 1 booking, 1/2 redeemed; per-event analytics matched real rows |
| Organizer isolation | Foreign analytics returned `404` |
| Admin overview | Real totals and audit trail; after demo actions: captured ₹3,750, refunded ₹1,250, confirmed 2, cancelled 2, open reviews 0 |
| Role change | `CUSTOMER → ORGANIZER → CUSTOMER`; sessions revoked; audited |
| Moderation | `UNPUBLISHED → RESTORED`; audited |
| Payment review | Recheck → refund initiated → refund verified; payment `REFUNDED`, booking `CANCELLED`, review resolved, audit complete |
| Booking cancellation | Pending booking `ES-261125-9E1F839D` cancelled; seats released; audited |
| Smoke | 9/9 checks passed: health, login, discovery/seat map, 1 winner/7 conflicts, mock checkout+verify, valid ticket, admin overview, organizer dashboard |
| Load | 2,105 requests / 210.5 req/s, 0 errors, p50 92.9ms, p95 154.5ms, p99 177.4ms |
| Contention | 12 attempts → 1 winner, 11 conflicts; winning hold released |
| Production containers | Images built; migrations applied; API/web healthy; `/health` 200; SPA fallback and API through nginx; one CSP with Razorpay allowlist; headers verified |
| Real Razorpay | **Not exercised** without `rzp_test_...` keys; mock adapter used |
| Public deployment | Not performed |

### Acceptance

- Organizer sees only own data. **Verified.**
- Admin actions are authorized and audited. **Verified.**
- Payment-review closure depends on provider truth, not a manual claim. **Verified with the mock provider.**
- All tests pass; evidence is reproducible. **Verified locally.**
- No secrets in Git, logs, or client bundles. **Verified by `.gitignore`, environment validation, and the local commit contents.**
- Production containers start, migrate, and serve the app. **Verified locally.**
- Real Razorpay test-mode checkout/webhooks/refunds and public hosting remain **not verified**; these are explicit limitations, not completed items.

## Frontend redesign verification — 26–28 Nov 2026

The redesign changed only the client. APIs, schema, authentication, Redis holds, payments, and QR logic were untouched. The palette was revised from the earlier ember/sun system to near-black actions with an electric-chartreuse accent, including a full light/dark inversion pass.

| Check | Result |
|---|---|
| Responsive sweep | 80 viewport/full-page captures across 25 routes at 375/768/1440 in light mode, plus dark home, discovery, detail, organizer, and admin pages; 0 console errors or uncaught exceptions |
| Seat map | Venue-style stage, stacked section blocks, lime/sand/slate section seats, and a live availability donut; all 12 seats per row visible at 1440 and 768; no horizontal overflow at 375/768/1440; selecting "Row A, seat 7" updated the summary and counts |
| Discovery deep link | `/events?city=Bengaluru&category=Live%20Music` preserved filters in the URL and active-filter UI |
| Door desk | Real signed ticket inspected without redemption: `valid-not-redeemed`, `inspectionOnly: true`; ticket remained `VALID` |
| Checkout | Mobile order is summary → amount due/payment → explainer; the Razorpay modal uses the near-black brand `#17150f` |
| Theme | Toggle persists under `eventsync-theme`; pre-paint script prevents flash; computed styles confirm near-black actions in light mode and chartreuse actions with near-black text in dark mode |
| Palette audit | No `ember-*` or `sun-*` references remain in `client/src`; fixed `night` panels stay dark in both themes |
| Code gates | Typecheck and lint passed; client/server production build passed; 18 files / 92 tests passed; `npm audit` reported 0 vulnerabilities; live smoke passed 9/9 |

Limitations: the responsive sweep used headless Chrome because the in-app browser could not resize below roughly 1112px. Screenshots were not committed. Real Razorpay test-mode checkout and refunds remain unverified without `rzp_test_...` keys.

## Definition of done

For every milestone:

- Lint, typecheck, and relevant tests pass.
- Manual acceptance scenario demonstrated.
- Docs updated truthfully.
- No unverified capability described as complete.
- Concurrency and transaction code has an interview-explainable design note.
- Changes committed locally. No remote was configured for M5, so no milestone tag was pushed.

## Placement evidence

Keep only reproducible evidence:

Recorded:

- Automated concurrent-hold test with one winner (M3).
- Automated concurrent-confirmation test with one confirmed allocation and late-payment review (M4).
- Duplicate webhook replay test with one ticket set (M4).
- End-to-end checkout and QR verification against the mock test-mode adapter (M4).
- Live smoke run: 9/9 checks (M5).
- Responsive sweep: 80 captures at 375/768/1440 plus dark pages (26 Nov 2026; local harness, not committed).
- Load/contention run: 2,105 requests, 210.5 req/s, 0 errors, p95 154.5ms; 12 attempts → 1 winner/11 conflicts (M5).
- Audited admin payment-review cycle ending in provider-verified mock refund (M5).
- Production container startup and migration validation (M5).

Pending:

- Real Razorpay test-mode checkout, webhook, and refund with supplied `rzp_test_...` keys.
- Public hosting deployment and public webhook URL.
- Tradeoff notes: Redis for coordination, PostgreSQL for truth, Socket.IO for notifications. (Documented in `docs/ARCHITECTURE.md`.)

## Scope guardrails

Do not add during the MVP:

- Real payments, payouts, settlement, and live refunds. Test-mode provider refunds for payment review are implemented; no real money moves.
- Email/SMS delivery, calendar invites, wallet passes.
- Drag-and-drop seat editor, custom venue maps, waitlists, dynamic pricing.
- Microservices, queues, read replicas, Elasticsearch, multi-region.
- Custom payment UI or saved cards.

## Interview walkthrough template

After each milestone, report in simple Hinglish:

1. What was implemented and how it works.
2. Frontend → backend → PostgreSQL/Redis request flow.
3. Important files, APIs, functions, and responsibilities.
4. Core concepts and why each technology was chosen.
5. Edge cases and how they are handled.
6. Common SDE interview questions with short answers.
7. Exact commands to test and demonstrate the feature.
