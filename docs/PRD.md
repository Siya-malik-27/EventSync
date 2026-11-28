> **Product specification — M1–M5 are implemented and verified locally (19–25 November 2026).** A frontend-only redesign followed on 26–28 November 2026 (light-first ink/chartreuse design system, persistent dark mode, responsive customer/organizer/admin surfaces).

# EventSync — Product Requirements (PRD)

## 1. Product vision

EventSync is a full-stack event discovery and seat-booking product built to demonstrate **concurrency control, transactional integrity, real-time availability, reliable test-mode payments, and audited operations**.

The primary demo is two customers trying to reserve the same seat: one wins, one gets a clear conflict. The database — not the UI or socket layer — decides the winner.

## 2. Personas and permissions

| Role | Capabilities |
|---|---|
| Customer | Register/login, browse published events, hold seats, pay in test mode, view bookings and QR tickets |
| Organizer | Create/edit/publish own events, define seat sections and prices, view own bookings, attendee analytics, sell-through, and test-mode revenue |
| Admin | User/role management, event moderation, booking inspection/cancellation, payment-review queue, provider-truth refunds, and audit trail |

Rules:

- Public registration always creates a `CUSTOMER`.
- Organizer and admin roles require controlled assignment; seeded local accounts exist for demos.
- Every restriction is enforced by backend authorization and object-level queries.
- Admin authorization re-reads the current database role on every request; an old JWT cannot preserve revoked privileges.
- Hiding a UI control is never treated as authorization.

## 3. Implemented in M1–M5

### Foundation (M1)

- TypeScript npm workspace (`client`, `server`, `shared`).
- PostgreSQL/Redis Docker Compose setup.
- Full Prisma schema and initial migration with seat/allocation constraints.
- Email/password registration and login.
- bcrypt password hashing.
- Short-lived JWT access token, rotating httpOnly refresh token, logout.
- Refresh-token reuse detection.
- Role-based middleware and a real admin-only user list.
- Zod request validation, structured errors, request IDs.
- Redis-backed auth rate limiting.
- Health/liveness and readiness endpoints.
- Light-first, responsive app shell with a near-black and electric-chartreuse palette, Plus Jakarta Sans and Inter typography, and a persistent light/dark theme.
- Integration tests for auth, RBAC, rate limiting, health, and database constraints.

### Event management and discovery (M2)

- Organizer desk at `/organizer/events` with create, list, and manage pages.
- Draft creation with title, category, cover image, description, venue, city, address, start/end time, timezone, and max seats per order.
- Metadata editing on owned events; publish, unpublish, and non-destructive archive.
- Seat sections with name, price, row count, seats per row, and display order.
- Server-generated seats using `A..Z`, `AA...` row labels and numbered seats.
- Maximum 1,000 seats per event; section names unique per event.
- Layout and pricing are frozen once an event leaves `DRAFT`; metadata remains editable.
- Publish validation: future start, description of at least 40 characters, cover image, at least one section with seats, and max seats per order not exceeding inventory.
- Public discovery at `/events` with search, category, city, date filters, and cursor pagination.
- Public detail at `/events/:id` with venue, timezone-aware time, description, sections, and price range.
- Published-only visibility: drafts, unpublished events, and archived events return `404` publicly.
- Organizer ownership is enforced in queries; another organizer receives `404`, not another organizer's event.
- Photography-led customer pages and structured organizer dashboards, including a live publish checklist.

### Seat selection and holds (M3)

- Seat-selection page at `/events/:id/seats`, reachable from a published event's “Choose your seats” CTA.
- Public availability API that combines PostgreSQL `SeatAllocation` rows with live Redis hold tokens; Redis failure returns `503` instead of inventing availability.
- Accessible section tabs, stage, legend, keyboard-activatable seat buttons, non-color-only status labels, and per-seat pricing.
- Atomic Lua acquisition checks every requested seat before writing, so a multi-seat hold can never be partial.
- Configurable five-minute TTL, maximum of six seats or the event's lower limit, and per-user hold rate limiting that fails closed.
- Owner-only and idempotent release; `403` for another user's hold, `204` for an already-released or expired hold.
- One-second expiry worker that returns seats automatically and broadcasts an `expired` release.
- Socket.IO event rooms with versioned hold/release signals; clients refetch an authoritative snapshot on connect, reconnect, and signal.
- Countdown using server time, sessionStorage hold restore after reload, conflict-seat removal, signed-out login return, loading/error states, and a mobile sticky action bar.
- Hold payloads never include customer identity.

Verified locally on 19 November 2026: 2 test files and 12 integration tests pass against real PostgreSQL and Redis, and the live smoke test covers registration, `/me`, admin-only access, refresh rotation with reuse detection, and logout. The UI check covers customer login, session restore via the httpOnly refresh cookie, no browser-storage tokens, and logout.

Verified locally on 20 November 2026: 6 test files and 36 integration tests pass. Seeded 8 published events, 1 draft, and 612 seats. The manual UI flow covered discovery filters and load-more, organizer draft creation, a 2×4 section, publish, public detail, unpublish, and archive. Public visibility disappeared as expected after unpublish and archive.

Verified locally on 20 November 2026 for M3: 10 test files and 54 integration tests pass, including 50 simultaneous attempts on one seat. The browser flow covered a two-seat hold, reload restore, live cross-client hold/release, `409` conflict removal, a 30-second expiry, signed-out login return, the four-seat cap, offline banner and reconnect, and sessionStorage cleanup. Mobile layouts are implemented but were not screenshot-verified below the available 1112×670 browser viewport.

### Booking, test payments, and QR tickets (M4)

- Checkout extends the selection hold and the pending booking window from five to ten minutes (`CHECKOUT_HOLD_TTL_SECONDS`, default 600).
- Pending bookings are created only from an owner-verified, unexpired Redis hold. Totals are recomputed from seat prices in PostgreSQL and are never accepted from the client.
- Booking creation is idempotent through an optional `Idempotency-Key` and a unique `holdId`; a duplicate request returns the existing booking instead of creating another.
- One payment record per booking is enforced by a unique `Payment.bookingId`, so retries reuse the provider order.
- Razorpay Standard Checkout runs in test mode when `rzp_test_...` keys are configured. Without them, a local mock gateway is available in non-production; production refuses live keys and the mock adapter.
- The server verifies the HMAC signature, provider payment status, order ID, amount, and currency before confirmation. Frontend prices and success callbacks are never trusted.
- Confirmation locks the booking row, validates hold ownership, inserts sorted `SeatAllocation` rows, issues one ticket per seat, and marks the payment captured in one transaction. The unique `SeatAllocation.seatId` constraint remains the final no-double-booking authority.
- Raw-body Razorpay webhooks use a separate secret, `WebhookEvent` deduplication, retry-safe processing, and the same confirmation service as browser verification.
- A captured payment that cannot be confirmed safely becomes `PAYMENT_REVIEW` and `REFUND_REQUIRED`; no allocation or ticket is fabricated.
- Reconciliation runs under a PostgreSQL transaction-scoped advisory lock, expires stale pending bookings, releases Redis holds, and flags captured-but-unconfirmed payments.
- Every confirmed seat receives a signed, versioned, opaque QR token with no PII. Buyers can open booking history, booking detail, and ticket pages; organizers and admins verify and redeem a ticket once at the door under a row lock.
- Seeded events use `maxSeatsPerOrder=4`; the event-configurable maximum remains six, and the API and UI enforce `min(6, event.maxSeatsPerOrder)`.

Verified locally on 21 November 2026 for M4: 15 test files and 83 integration tests pass in 98.00s, including 29 new M4 tests for booking idempotency, expired holds, signature and amount tampering, retries, parallel confirmation, webhook replay and mismatch review, QR tampering, one-time redemption, and reconciliation. The browser flow covered a two-seat hold extended to a `10:00` checkout window, a declined mock payment with no tickets and the hold retained, a successful retry that confirmed the booking and issued two QR tickets, booking history and detail, organizer “Ready to admit”, one-time redemption, replay rejection, tampered-token rejection, and the seats showing `SOLD` on the map. Real Razorpay test-mode checkout is implemented but was **not exercised** because no `rzp_test_...` keys were supplied; the local mock adapter was used instead.

### Dashboards, admin operations, and hardening (M5)

- Organizer dashboard at `/organizer` and per-event analytics at `/organizer/events/:id/analytics`.
  - Totals and per-event rows come from real PostgreSQL payments, bookings, tickets, and seat allocations.
  - Metrics include owned events, confirmed bookings, seats sold, tickets redeemed, capacity, sell-through percentage, and captured test-mode revenue.
  - Every query is scoped by the authenticated organizer; another organizer's event returns `404`.
- Admin overview at `/admin` with real user, event, booking, payment, refund, and recent-audit totals.
- Admin user management at `/admin/users`: paginated list and role change. A role change revokes the target user's refresh-token families, and the next privileged request re-reads the database role.
- Admin event moderation at `/admin/events`: unpublish and restore, with publish invariants rechecked on restore; every action is audited.
- Admin bookings at `/admin/bookings` and `/admin/bookings/:id`: search, detail, audit history, and cancellation of `PENDING_PAYMENT` or `PAYMENT_REVIEW` bookings. Cancellation releases seats, voids tickets when present, and is audited.
- Admin payment reviews at `/admin/payment-reviews` and `/admin/payment-reviews/:paymentId`.
  - A review keeps the booking `PAYMENT_REVIEW` and the payment `REFUND_REQUIRED`; no allocation or ticket exists.
  - **Recheck** re-reads provider truth. A provider-confirmed non-captured payment closes as `FAILED` and cancels the booking. A captured payment stays in refund-required state.
  - **Refund** creates a provider refund for the exact captured payment, amount, and currency. Mock mode records a deterministic provider-side refund in Redis; Razorpay test mode calls the refund API.
  - **Verify refund** accepts only a provider refund whose payment, amount, and currency match and whose status is `processed`; it then marks the payment `REFUNDED`, cancels the booking, and resolves the review.
  - There is no manual “mark refunded” action, and a failed/mismatched/unprocessed provider refund cannot close the review.
- Append-only `AuditLog`: actor, action, entity type/id, bounded metadata, IP, user agent, and timestamp. Role changes, moderation, cancellations, rechecks, refund initiation, and refund verification are recorded in the same transaction as the state change where applicable.
- Security hardening:
  - `GET /health` checks PostgreSQL and Redis and returns `200` or `503`; `/health/live` and `/health/ready` remain.
  - Login performs a dummy bcrypt comparison for unknown emails to reduce enumeration timing differences.
  - Payment verification and mock capture are limited to 60 requests per minute per user.
  - Production rejects wildcard `CLIENT_ORIGIN`, mock payments, live Razorpay keys, and example signing secrets at boot.
  - Helmet, explicit CORS, structured unknown-route and malformed-JSON errors, and nginx CSP/HSTS/security headers are in place.
- Verification assets:
  - `npm run smoke` performs nine live API checks, including discovery/seat map, a same-seat race, mock checkout and verification, ticket readability, admin overview, and organizer dashboard.
  - `npm run load:check` measures anonymous discovery/seat-map reads and a same-seat contention race.
  - GitHub Actions runs typecheck, lint, tests, build, and dependency audit against PostgreSQL and Redis services.
  - Multi-stage server/client Dockerfiles, a one-shot migration job, and production Compose with healthchecks and an nginx SPA/API/socket proxy exist.

Verified locally on 25 November 2026 for M5: 18 test files and 92 integration tests pass in 115.23s, including nine new M5 tests for organizer/admin isolation, audit behavior, moderation, role changes, payment-review closure, and security headers. The browser run covered organizer dashboard/analytics, admin overview/users/events/bookings/reviews, a full `CUSTOMER → ORGANIZER → CUSTOMER` role change with session revocation, `UNPUBLISHED → RESTORED` moderation, and a complete mock review cycle: recheck → refund initiated → refund verified, ending with payment `REFUNDED`, booking `CANCELLED`, and review resolved. The smoke check passed 9/9. The load check recorded 2,105 requests at 210.5 req/s with 0 errors, p50 92.9ms, p95 154.5ms, and p99 177.4ms; 12 simultaneous seat attempts produced one winner and 11 conflicts. Real Razorpay test-mode checkout, webhooks, and refunds remain **unverified** without `rzp_test_...` credentials; the mock adapter was used. No public hosting deployment was performed.

## 4. MVP scope

### Events and discovery — implemented in M2

- Organizers create, edit, publish, unpublish, and archive their own events.
- Seated events with sections, rows, seat numbers, price tiers, and event timezone.
- Public discovery with search, category, city, and date filters; cursor pagination.
- Published-only visibility for customers.
- Seat layout and pricing freeze after publish; metadata edits remain allowed. Events with bookings are archived, never destructively deleted.

### Seats, holds, and real-time availability — implemented in M3

- Seat map shows available, held, selected, and confirmed-booked states.
- Customers may hold up to six seats for five minutes, or fewer when the event sets a lower maximum. Checkout extends the hold to ten minutes.
- Redis Lua scripts acquire all requested seats atomically or none at all.
- Holds are owner-released only; expired holds become available automatically.
- Hold creation is rate limited per user and fails closed when Redis is unavailable.
- Socket.IO rooms broadcast `seats:held`, `seats:released`, and `availability:refresh`; confirmed bookings additionally broadcast `seats:booked`.
- Clients refresh the authoritative snapshot on reconnect.
- Socket payloads contain no personal data.

### Booking and test payments — implemented in M4

- Server computes totals from authoritative seat prices.
- Booking creation is idempotent and creates a Razorpay test order, or a mock order when no test keys are configured.
- Payment signature is verified server-side; the payment is fetched and checked for order, amount, currency, and captured status.
- Confirmation runs in a PostgreSQL transaction with a booking row lock and a unique seat allocation.
- Duplicate browser callbacks and webhooks are idempotent.
- Failed, canceled, expired, out-of-order, and late payments have safe outcomes.
- A captured payment after expiry becomes `PAYMENT_REVIEW`; no false ticket is issued.
- The reconciliation job expires stale bookings, releases holds, and flags captured-but-unconfirmed payments.
- No real money is processed. All revenue is labeled test mode.

### Tickets — implemented in M4

- One ticket per confirmed seat.
- QR payload is HMAC-signed, versioned, and free of PII or database secrets.
- Ticket page shows event, venue, date/time, seat, booking reference, and QR.
- Verification checks server-side ticket status.
- Redemption is recorded once and is idempotent, enforced under a row lock.

### Dashboards and admin operations — implemented in M5

- Customer booking history and ticket pages are implemented in M4.
- Organizer door-desk ticket verification and redemption is implemented in M4.
- Organizer dashboard and per-event analytics are implemented in M5 and scoped to the owning organizer.
- Admin overview, user role management, event moderation, booking inspection/cancellation, and the payment-review queue are implemented in M5.
- Every privileged action is audited. Refund closure requires provider-confirmed payment capture and a processed provider refund with matching payment, amount, and currency.
- Organizer and admin screens use structured sticky sidebars with KPI cards, real charts, and searchable tables; route-level lazy loading keeps customer entry chunks lean.
- Deployment assets, CI, smoke/load checks, and dependency audit are in place.

## 5. Primary user journey

1. Customer discovers a published event.
2. Customer views the seat map and selects up to six seats.
3. Backend atomically acquires Redis holds; Socket.IO updates other viewers.
4. Customer starts checkout; backend extends the hold and creates a pending booking plus a Razorpay test order.
5. Customer pays in test mode (Razorpay test keys when configured, otherwise the local mock gateway).
6. Backend verifies the payment and confirms the booking in a PostgreSQL transaction; the webhook can confirm or reconcile the same booking safely.
7. Tickets are issued once; the customer can open the signed QR ticket from their booking.
8. The organizer verifies the QR and redeems it once at the door; the seat map shows the seats as sold.

## 6. Acceptance scenarios

- Public discovery returns only future published events; drafts, unpublished, and archived events return `404` on the detail API.
- An organizer can read and mutate only their own events; another organizer receives `404`.
- Publishing fails until the start time is in the future, the description has at least 40 characters, a cover image exists, and at least one section has seats.
- Seat generation rejects more than 1,000 seats per event and duplicate section names.
- Section layout and pricing cannot change after publish; metadata can.
- Two users attempt the same seat: at most one active hold and at most one confirmed allocation.
- A multi-seat request with one unavailable seat leaves no partial holds.
- An expired hold becomes available unless already confirmed.
- Unauthorized hold release fails.
- A duplicate payment callback or webhook does not duplicate a booking or ticket.
- Payment success after expiry never overrides a different confirmed booking.
- A customer cannot edit organizer events or read another customer's tickets.
- An organizer cannot read another organizer's private analytics; a foreign event ID returns `404`.
- Organizer metrics reconcile to real captured payments, confirmed bookings, seats, and tickets; no metric is fabricated.
- Admin role changes require an admin, revoke the target's sessions, and are audited; a demoted admin cannot keep using an old token.
- Event moderation and booking cancellation require an admin and write audit entries.
- A payment review cannot be closed manually. Recheck closes only a provider-confirmed non-captured payment; refund verification closes only a processed provider refund with matching payment, amount, and currency.
- A captured payment in review never receives an allocation or ticket.
- Forged payment signatures, amount/currency mismatches, and tampered QR tokens fail.
- The complete flow works with the configured test-mode payment adapter. The real Razorpay Standard Checkout path remains unverified until `rzp_test_...` keys are supplied; the local mock adapter was exercised end to end.
- The smoke check passes against a live API, and the load/contention script produces reproducible results without errors.

All M4 items above were exercised in the 21 November 2026 automated and browser runs. All M5 items were exercised in the 25 November 2026 automated, browser, smoke, load, and production-container runs. Real Razorpay test-mode checkout, webhooks, and refunds were not exercised.

## 7. Non-functional requirements

- Responsive from 375px to desktop.
- WCAG-minded contrast, focus states, labels, and non-color-only seat states.
- Safe concurrent booking; no two confirmed allocations for one seat.
- Idempotent, retry-safe payment processing.
- Meaningful loading, empty, offline/reconnect, expired, and error states.
- No secrets in Git, logs, client bundles, or QR payloads.
- Real PostgreSQL and Redis used in integration tests; no in-memory fake reported as concurrency proof.
- Privileged actions are audited with actor, entity, bounded metadata, and request context.
- Production refuses mock payments, live Razorpay keys, wildcard origins, and example signing secrets.
- One-command smoke and load checks are reproducible against a running API.
- Every milestone leaves the app runnable and tested.

## 8. Visual requirements

Premium, commercially credible event marketplace with a light-first default:

- Warm sand canvas, white surfaces, warm near-black ink, near-black primary actions (`#17150f`), and an electric-chartreuse **volt** accent (`#d4f000`); deep photographic panels use a fixed near-black **night** tone. Dark mode inverts the action role to chartreuse with near-black text. The same custom properties power a persistent dark theme.
- Plus Jakarta Sans for display and Inter for body/UI. No decorative serif or monospace typography.
- Event photography leads discovery and detail pages; editorial hierarchy, restrained rounding, and ticket perforation motifs only on entry passes.
- Interactive seat map presented as a professional venue blueprint with clear available, held, sold, and selected states.
- Organizer and admin tools use structured sidebars, KPI cards, real charts, and searchable tables in the same design language as the customer site.
- Persistent theme toggle in the header; theme preference stored in `localStorage` under `eventsync-theme`.
- Avoid purple/blue gradients, glassmorphism, generic bento grids, floating blobs, centered template heroes, and ubiquitous SaaS dashboards.
- Motion is restrained (180–300ms), meaningful, and respects `prefers-reduced-motion`.
- Every page is verified at 375px, 768px, and 1440px in light mode, with key pages checked in dark mode.

## 9. Out of scope for the MVP

- Real-money payments, payouts, and settlement. Refunds exist only as a test-mode provider workflow; no real money moves.
- Email/SMS delivery, calendar invites, wallet passes.
- Waitlists, dynamic pricing, discounts, multi-currency.
- Drag-and-drop venue layout editor, custom venue maps.
- Native apps, check-in hardware, production financial reporting.
- Microservices, message queues, read replicas, Elasticsearch, multi-region deployment.

## 10. Future enhancements

- Organizer applications and team accounts.
- Email/SMS ticket delivery and calendar integration.
- Real payment gateway onboarding and live refunds after compliance review.
- Advanced analytics exports and a richer admin audit dashboard.
- Saved events, recommendations, and waitlists.
- Multi-currency and multi-venue marketplace support.
- Queue-based webhook processing and read replicas if measured load requires it.

## 11. Demo and validation

Local demo accounts are seeded by `npm run db:seed`:

| Role | Email | Password |
|---|---|---|
| Customer | `customer@eventsync.dev` | `Customer@1234` |
| Organizer | `organizer@eventsync.dev` | `Organizer@1234` |
| Admin | `admin@eventsync.dev` | `Admin@1234` |

The seed also creates 8 published events across categories and cities, 1 organizer draft, and 612 seats, so discovery and the organizer desk are usable immediately after `npm run db:seed`.

Payments are Razorpay test mode only. No real cards are charged. Seat-hold concurrency was measured in M3; transactional booking-confirmation concurrency is covered by the M4 automated tests. The M5 load check measured 2,105 requests in 10 seconds at 20 concurrency (210.5 req/s, 0 errors, p50 92.9ms, p95 154.5ms, p99 177.4ms) and a 12-way same-seat race with one winner and 11 conflicts. The full M5 suite records 18 test files and 92 integration tests passing in 115.23s. The live smoke check passed 9/9.

Real Razorpay test-mode checkout, webhooks, and refunds remain unverified until the user supplies `rzp_test_...` Key ID, Key Secret, and webhook secret. The production containers were built and validated locally; no public hosting deployment was performed.
