# EventSync — Architecture & Data Integrity

> **Status:** M1 (Foundation + Authentication), M2 (Event Management + Discovery), M3 (Real-Time Seat Booking), M4 (Payments + QR Tickets), and M5 (Dashboards, Admin/Audit, Hardening, Deployment) are implemented and verified locally on 19–25 November 2026. A frontend-only redesign followed on 26–28 November 2026 (light-first ink/chartreuse design system, persistent dark mode, responsive customer/organizer/admin surfaces). Real Razorpay test-mode checkout and refunds are implemented but were not exercised without user-supplied `rzp_test_...` keys; the local mock adapter was used.
> This document describes the implemented architecture and clearly marks operational limits.

## 1. System design

EventSync is a **TypeScript modular monolith**. A React/Vite client talks to an Express REST API. Socket.IO delivers advisory availability updates. PostgreSQL is the durable source of truth; Redis coordinates temporary seat holds and rate limits.

```text
React + Vite client (nginx in production)
    | REST /api/v1 + Socket.IO
Express API + Socket.IO
    |-- auth, events, seats, holds, bookings, payments, tickets
    |-- organizer dashboards, admin operations, audit, refunds
    |-- PostgreSQL via Prisma  -> durable truth + append-only audit
    |-- Redis                  -> holds, rate limits, socket adapter, mock refunds
    `-- Razorpay test mode     -> orders, verification, webhooks, refunds
```

Hard rules:

- The backend is the only authority for permissions, prices, booking state, and payment verification.
- Redis holds are advisory coordination, never durable reservations.
- Socket.IO events are notifications, never correctness. Reconnect always refetches an authoritative REST snapshot.
- No Razorpay network call runs inside a PostgreSQL transaction.

## 2. Repository layout

```text
client/                     React, Vite, Tailwind, React Router, RHF + Zod
  Dockerfile                Vite build + nginx runtime
server/                     Express, Prisma, Redis, Socket.IO
  Dockerfile                deps/build/prod-deps/migrate/runtime stages
  prisma/schema.prisma      Full relational model and constraints
  prisma/migrations/        Checked-in SQL migrations
  src/modules/              auth, health, admin, audit, organizer-dashboard, ...
  src/middleware/           validation, auth, rate limits, errors, request IDs
shared/                     Shared Zod input schemas and public TypeScript types
scripts/                    smoke.mjs, load-check.mjs
docker/nginx/default.conf   SPA fallback, API/socket proxy, security headers
docker/.env.production.example
docker-compose.yml          Local PostgreSQL 16 + Redis 7
docker-compose.prod.yml     PostgreSQL + Redis + migrate + API + web
.github/workflows/ci.yml    Typecheck, lint, tests, build, audit
docs/                       PRD, architecture, roadmap
```

Modules use thin controllers, domain services, and Prisma repositories/queries. Transaction boundaries live in services. Avoids controller logic leaking into HTTP handlers and keeps concurrency logic interview-explainable. Admin operations keep the state change and its `AuditLog` write in the same transaction.

## 3. Technology choices

| Layer | Choice | Why |
|---|---|---|
| Language | TypeScript | Shared contracts, safer refactors, explicit domain types |
| Workspaces | npm workspaces | One install, shared schemas, simple local workflow |
| Frontend | React + Vite | Fast feedback, familiar component model, strong ecosystem |
| Styling | Tailwind CSS | Design tokens and responsive layout without a heavy UI kit |
| API | Express | Small, explicit middleware pipeline; easy to explain |
| Validation | Zod | One schema used by client and server; typed parsed inputs |
| ORM | Prisma | Typed queries, migrations, readable schema |
| Database | PostgreSQL | Transactions, unique constraints, row locking |
| Holds | Redis + Lua | Atomic TTL-based coordination across processes |
| Realtime | Socket.IO | Rooms, reconnects, multi-instance adapter support |
| Payments | Razorpay test mode | Server-created orders, signature verification, webhooks; local mock adapter when test keys are absent |
| Tests | Vitest + Supertest | Fast integration tests against real PostgreSQL and Redis |

### 3.1 Frontend design system

- **Tokens:** Tailwind CSS v4 `@theme` custom properties in `client/src/styles/globals.css`. Light-first warm sand canvas, white surfaces, warm near-black ink, near-black **action** buttons (`#17150f`, hover `#2b261c`), an electric-chartreuse **volt** accent (`#d4f000`), and a fixed near-black **night** tone for photographic panels. Support colors are reserved for status (success, warning, danger). Under `:root[data-theme='dark']` the action role inverts to chartreuse with near-black text.
- **Dark mode:** the same token names are overridden under `:root[data-theme='dark']`. An inline script in `client/index.html` applies the stored or system theme before first paint; `ThemeToggle` updates `data-theme` and persists the choice in `localStorage` under `eventsync-theme`.
- **Typography:** Plus Jakarta Sans for display, Inter for body/UI. No decorative serif or monospace families.
- **Composition:** shared primitives (`Button`, `Field`, `Paper*` form controls, status badges, `EventCard`) plus route-level lazy loading. Customer pages are photography-led; organizer and admin pages use structured sidebars, KPI cards, real charts, and searchable tables.
- **Accessibility and responsiveness:** visible focus rings, text-plus-color status labels, skip link, reduced-motion support, and 375px / 768px / 1440px verification. The customer ticket pass keeps fixed light colors in both themes so it reads as a physical ticket.
- **Boundaries:** the redesign is frontend-only. APIs, Prisma models, auth, Redis holds, Socket.IO, payment verification, and QR logic are unchanged.

## 4. Data model

All IDs are UUIDs. Money is stored as integer **paise**, never floats. Timestamps are stored in UTC with `timestamptz(3)`; events carry an IANA timezone for display.

| Table | Purpose and key constraints |
|---|---|
| `User` | Name, unique email, password hash, role (`CUSTOMER`, `ORGANIZER`, `ADMIN`) |
| `RefreshToken` | SHA-256 token hash, expiry, revocation, rotation family |
| `Event` | Organizer, title, venue, city, startsAt, timezone, status, max seats per order |
| `SeatSection` | Price tier, row count, seats per row; unique `(eventId, name)` |
| `Seat` | Unique `(eventId, sectionId, rowLabel, seatNumber)` |
| `Booking` | Unique reference, unique hold ID, idempotency key, status, expiry |
| `BookingSeat` | Price snapshot per seat; unique `(bookingId, seatId)` |
| `SeatAllocation` | **`seatId UNIQUE`**; created only on confirmed booking |
| `Payment` | Unique `bookingId` (one order/payment per booking), unique provider order/payment/refund IDs, refund amount/time, review resolver/time |
| `Ticket` | Unique `(bookingId, seatId)`, QR version, status, redemption |
| `WebhookEvent` | Unique provider event ID for replay-safe processing |
| `AuditLog` | Append-only actor/action/entity record with bounded JSON metadata, IP, user agent, timestamp; indexed by time, entity, and actor |

### No-double-booking invariant

`SeatAllocation.seatId` is `UNIQUE`. This is the final authority. Redis can hold seats temporarily, but only a successful database allocation confirms a seat.

Confirmation sequence:

1. Verify the payment and hold ownership outside the transaction.
2. Begin transaction and `SELECT ... FOR UPDATE` the booking row.
3. Reject cancelled, expired, review, past-event, or unpublished-event states.
4. Confirm no allocation already exists, then insert `SeatAllocation` rows in sorted seat order.
5. If any allocation conflicts, roll back the entire transaction and move the payment to review.
6. Mark booking seats confirmed, issue one ticket per seat, mark the payment `CAPTURED`, and mark the booking `CONFIRMED` in the same transaction.
7. Commit, then release the Redis hold and emit `seats:booked`.

The transaction never waits on Razorpay. A provider order or payment fetch always runs before the transaction begins.

### Booking and payment states

- Booking: `PENDING_PAYMENT`, `CONFIRMED`, `EXPIRED`, `CANCELLED`, `PAYMENT_REVIEW`
- Payment: `CREATED`, `AUTHORIZED`, `CAPTURED`, `FAILED`, `REFUND_REQUIRED`, `REFUNDED`

A captured payment after booking expiry becomes `PAYMENT_REVIEW`. It never overrides an existing allocation and never issues a false ticket. `REFUND_REQUIRED` is an open operational obligation; only provider-verified refund truth can move it to `REFUNDED`.

## 5. Authentication and authorization

Implemented in M1:

- Email/password registration and login.
- bcrypt password hashing.
- 15-minute JWT access token (kept in memory by the client).
- Opaque 7-day refresh token stored as SHA-256 hash, delivered in an httpOnly cookie.
- Refresh rotation with reuse detection; a reused token revokes the whole token family.
- `authenticate` and `requireRole` middleware.
- Redis-backed auth rate limiting; fails open for auth availability, with a warning log.
- Minimal admin user-list endpoint to prove RBAC end-to-end.

Roles are server-assigned. Public registration always creates `CUSTOMER`; organizer/admin accounts are seeded or promoted by an admin. Access checks are enforced by the backend and repeated in object-level queries for organizer data.

Admin routes do not trust the role embedded in an access token. `requireCurrentRole('ADMIN')` re-reads the user's current database role on every request, so a demoted admin loses access immediately even while an old JWT is still valid. Role changes also revoke the target user's refresh-token families. Login performs a dummy bcrypt comparison for unknown emails so response timing does not trivially reveal whether an account exists.

M1 verification on 19 November 2026: 12 integration tests pass against real PostgreSQL and Redis. A live API smoke test confirmed registration, `/me`, the admin-only user list, customer denial on that route, refresh rotation, reuse detection, and logout.

M2 extends this with organizer-only routes mounted under `/api/v1/organizer/events`. The router applies `authenticate` and `requireRole('ORGANIZER')`, and every service query filters by the authenticated user's `organizerId`. Requesting another organizer's event returns `404`, so the API does not reveal that the resource exists.

## 6. Event management and discovery

Implemented in M2. No schema migration was needed; the existing `Event`, `SeatSection`, and `Seat` models cover the milestone.

### Event lifecycle

- Creating an event always produces a `DRAFT`; `organizerId` comes from the verified access token, never the request body.
- `DRAFT → PUBLISHED → UNPUBLISHED → PUBLISHED` is allowed. `ARCHIVED` is terminal and non-destructive.
- Metadata edits are blocked on archived events and remain allowed on published ones, subject to publish-level rules: future start, description of at least 40 characters, and max seats per order within inventory.
- Publishes, unpublishes, and archives are idempotent when the event is already in the requested state.

### Seat sections and inventory

- A section stores a price tier (`priceMinor`, integer paise), `rowCount`, `seatsPerRow`, and `sortOrder`.
- Seats are generated on the server with `A..Z`, `AA...` row labels and numbered seats. Generation runs inside the same PostgreSQL transaction as the section write.
- Updating a section deletes and regenerates its seats in one transaction. The database enforces unique `(eventId, name)` and unique `(eventId, sectionId, rowLabel, seatNumber)`.
- Section create, update, and delete are allowed only while the event is `DRAFT`. Published, unpublished, and archived events return `409 EVENT_LAYOUT_LOCKED`.
- The service rejects layouts that would exceed 1,000 seats for the event. Duplicate section names map to `409 SECTION_NAME_TAKEN`.

### Publish validation

Publishing fails with `422` and a list of `issues` until all checks pass:

1. Description has at least 40 characters.
2. Cover image URL is present.
3. Start time is in the future; end time, when set, is after the start.
4. At least one section and at least one generated seat exist.
5. Total seats do not exceed 1,000.
6. `maxSeatsPerOrder` does not exceed total inventory.
7. Every section's stored seat count matches `rowCount × seatsPerRow`.

### Public discovery and cursor pagination

- `GET /api/v1/events` returns only `PUBLISHED` events with `startsAt >= now` (a requested `from` earlier than now is clamped to now). An optional `to` bounds the range.
- `q` searches title, description, venue, city, and category case-insensitively. `category` is exact; `city` is case-insensitive.
- Results order by `startsAt ASC, id ASC`. The cursor is base64url-encoded JSON `{ startsAt, id }`; the next page uses the tuple comparison `(startsAt, id) > (cursor.startsAt, cursor.id)`.
- Default page size is 12, maximum 24; the client requests 6 so load-more is exercised with the seed data. Invalid cursors return `422`.
- `GET /api/v1/events/:id` returns a published event with sections and seat prices; every other status returns `404`. Discovery itself excludes past events even when they remain published.

The public mapper never exposes organizer emails, seat IDs, booking data, or unpublished inventory.

## 7. Redis seat-hold protocol

Implemented in M3.

Keys:

- `hold:{holdId}` — hash containing `holdId`, `userId`, `eventId`, JSON `seatIds`, `seatCount`, `createdAt`, and `expiresAt`; TTL equals the hold TTL.
- `seat:{eventId}:{seatId}` — value is the owning hold ID, with the same TTL.
- `hold:expiry` — ZSET scored by `expiresAt`, used by the sweeper.
- `hold:expiry-data:{holdId}` — small JSON record of event and seats, kept 60 seconds longer than the hold so a sweep can still release seat keys.
- `event:version:{eventId}` — monotonic counter with a 24-hour TTL, included in socket payloads.

Lua scripts:

- **Acquire:** uses Redis `TIME`, checks every requested seat key first, and returns a conflict without writing anything if any seat is taken. Otherwise it writes the hold hash, all seat keys, the expiry ZSET entry, the expiry data, and increments the event version. Multi-seat holds are all-or-nothing.
- **Release:** missing hold is idempotent; a different owner returns `-1`, mapped to `403`. Seat keys are deleted only when their value still equals this hold ID, so a stale release cannot delete a newer hold.
- **Sweep:** claims a due ZSET entry, rechecks ownership tokens, deletes the hold and seat keys, increments the version, and emits `seats:released` with reason `expired`.

Timeline and limits:

- Selection hold: `SEAT_HOLD_TTL_SECONDS`, default 300 seconds, allowed range 30–3600.
- Maximum seats per hold: `min(6, event.maxSeatsPerOrder)`.
- Hold creation is rate limited per user (default 20 requests per minute); the limiter fails closed with `503`.
- Redis unavailable: seat maps and new holds fail closed with `503`; no local fallback inventing availability.
- The expiry worker runs every second and sweeps up to 100 due holds per pass.
- Checkout extends the hold to `CHECKOUT_HOLD_TTL_SECONDS`, default 600 seconds; the extension Lua script rechecks ownership and every seat token atomically.

### Availability snapshot

`GET /api/v1/events/:id/seats` loads the published event and seats from PostgreSQL, then reads the event version and every seat hold token from Redis in one `MGET`. One pipeline reads the owner of each distinct hold token. A durable `SeatAllocation` is always `BOOKED`; otherwise a seat token is `HELD`; otherwise it is `AVAILABLE`. `heldByMe` is true only when optional authentication identifies the caller as that hold's owner. Any Redis read failure returns `503`, so the client never presents invented availability.

The snapshot includes the event/section/seat layout, prices, statuses, `serverTime`, and the event version. The client uses `serverTime` to correct its countdown clock and refetches the whole snapshot after socket signals rather than applying partial seat patches.

Redis is also used for rate-limit counters and, at scale, the Socket.IO Redis adapter.

## 8. Booking, Razorpay, and webhooks

Implemented in M4.

### Booking creation

1. `POST /api/v1/bookings` accepts a `holdId` and an optional `Idempotency-Key`. The hold is read through the owner-checked Redis lookup.
2. The service requires the event to be `PUBLISHED` and in the future, the hold's seat IDs to still match the event inventory, the seat count to fit `min(6, event.maxSeatsPerOrder)`, and the seat currency to match the event.
3. The total is recomputed by summing seat prices from PostgreSQL. Client-supplied prices are never accepted.
4. Only after local validation passes does the service extend the hold to `CHECKOUT_HOLD_TTL_SECONDS` (default 600) through the ownership-checking Lua script.
5. The booking is written with a unique `holdId`, optional idempotency key, snapshotted `BookingSeat` prices, amount, currency, and expiry. Duplicate requests and unique-constraint races resolve to the existing booking instead of creating another.
6. A provider order is created outside the booking transaction. Unique `Payment.bookingId` guarantees one order record per booking; retries reuse it. The mock adapter is used when no test keys are configured.
7. Checkout responses expose provider mode, public key ID, order ID, amount, currency, and prefill data. The key secret never reaches the browser.

### Verification and confirmation

- `POST /api/v1/payments/verify` checks the authenticated owner, the HMAC signature, the provider payment record, the order ID, the captured status, the amount, and the currency.
- Failed provider payments mark the payment `FAILED` when safe. A payment that is not captured returns a conflict and leaves the booking pending.
- Both browser verification and webhooks call one `confirmVerifiedPayment` service. It checks hold ownership outside the transaction, then locks the booking row and revalidates status, expiry, event sale state, and existing allocations.
- Confirmation inserts sorted `SeatAllocation` rows, marks `BookingSeat` rows confirmed, issues one `Ticket` per seat with `qrVersion = 1`, marks the payment `CAPTURED`, and marks the booking `CONFIRMED`.
- A repeated confirmation returns `ALREADY_CONFIRMED` without duplicate side effects. After commit, the hold is released and `seats:booked` is emitted.
- A captured payment that cannot be confirmed safely becomes `PAYMENT_REVIEW`; its payment becomes `REFUND_REQUIRED`; no allocation or ticket is created. This covers expiry, a lost hold, a non-pending booking, and allocation conflicts.

### Webhooks

- The route uses `express.raw()` only for `/api/v1/webhooks/razorpay`; the HMAC is computed over the exact raw body with `RAZORPAY_WEBHOOK_SECRET`.
- The provider event ID comes from `x-razorpay-event-id`, or a hash of the body when the header is absent. Unique `WebhookEvent` rows claim processing before side effects.
- A duplicate processed event returns `200` with `already_processed`. A failed event is stored as `FAILED` and can be retried; the shared confirmation path remains idempotent.
- `payment.captured` runs the same confirmation service. Verified captures with mismatched amount or currency are acknowledged with `payment_review` instead of being retried forever.
- `payment.failed` marks the payment failed; `payment.authorized` records authorization; other event types are recorded and ignored.
- Processing failures return `503`, so Razorpay retries rather than losing the event.

### Reconciliation

- `runReconciliation` runs every `RECONCILIATION_INTERVAL_MS` (default 30 seconds) inside a transaction-scoped `pg_try_advisory_xact_lock`, so only one API instance reconciles at a time and a crash releases the lock automatically.
- It expires up to 100 stale `PENDING_PAYMENT` bookings, marks their seats released, and collects their holds. Captured-but-unconfirmed payments are flagged `PAYMENT_REVIEW` / `REFUND_REQUIRED`.
- Redis holds are released after the transaction, deduplicated by hold ID. A Redis failure is logged and does not roll back durable state.

### QR tickets

- Every confirmed seat gets one ticket with a unique `(bookingId, seatId)` pair.
- The QR token is `v1.<base64url payload>.<HMAC-SHA256>`. The payload contains only `{ v, t, q }`: version, ticket ID, and QR version. It carries no name, email, seat, event, or database secret.
- `GET /api/v1/tickets/:id` is limited to the buyer, the owning organizer, or an admin.
- `POST /api/v1/tickets/verify` is organizer/admin only. It checks the signature, ticket existence, QR version, confirmed booking, and void state. Check-only returns validity and event context; redeem locks the ticket row `FOR UPDATE` and marks it `REDEEMED`.
- Repeat redemption returns `alreadyRedeemed` without creating a second entry. Reissued QR versions invalidate older tokens.

## 9. Dashboards, admin operations, audit, and refunds

Implemented in M5.

### Organizer dashboard and analytics

- `GET /api/v1/organizer/dashboard` returns the authenticated organizer's own events plus totals for confirmed bookings, seats sold, tickets redeemed, capacity, sell-through percentage, and captured test-mode revenue.
- `GET /api/v1/organizer/events/:id/analytics` returns per-section inventory, confirmed bookings, attendee counts, redeemed tickets, revenue, and sell-through for one owned event.
- Every query filters by `organizerId`; another organizer's event returns `404`, matching the M2 ownership policy. Metrics are aggregated from `Payment`, `Booking`, `BookingSeat`, `SeatAllocation`, and `Ticket` rows, never from client input or cached counters.
- Revenue counts only `CAPTURED` payments. Refunded value and review obligations are admin-facing, so an organizer's gross captured revenue does not silently change when a refund resolves.

### Admin overview and moderation

- `GET /api/v1/admin/overview` aggregates real user, event, booking, payment, refund, and open-review counts plus the most recent audit entries.
- User list and role change are admin-only. Role changes revoke the target's refresh tokens and are audited.
- Event moderation supports `UNPUBLISH` and `RESTORE`. Restore rechecks publish invariants (future start, description, cover image, sections/seats, order cap) and fails with field-level issues rather than publishing an invalid event.
- Booking search/detail exposes the booking, payment, seats, tickets, and audit trail. Cancellation is limited to `PENDING_PAYMENT` or `PAYMENT_REVIEW`; it releases holds, voids any tickets, and writes an audit entry in the same transaction.
- Admin routes use `authenticate` plus `requireCurrentRole('ADMIN')`.

### Audit log

`AuditLog` is append-only in application code: services only insert, and there is no update/delete API. Each entry records:

- `actorId` (nullable if the user is later removed), `action`, `entityType`, `entityId`
- bounded `metadata` containing only decision-relevant fields
- truncated IP and user agent, plus `createdAt`

Recorded actions include `USER_ROLE_CHANGED`, `EVENT_MODERATED`, `BOOKING_CANCELLED`, `PAYMENT_REVIEW_RECHECKED`, `PAYMENT_REVIEW_CLOSED_NOT_CAPTURED`, `PAYMENT_REFUND_INITIATED`, and `PAYMENT_REFUND_VERIFIED`. The state change and audit insert share a transaction for role changes, moderation, cancellation, and review closure. Audit reads are limited to admin responses; public APIs never expose them.

### Payment review and refund state machine

A captured payment that cannot be confirmed keeps the booking in `PAYMENT_REVIEW` and the payment in `REFUND_REQUIRED`. No `SeatAllocation` or `Ticket` is created.

1. **Recheck** calls the provider for the recorded payment.
   - Provider says not captured: payment becomes `FAILED`, booking becomes `CANCELLED`, review is resolved, and the action is audited.
   - Provider says captured: the review stays open with a refund obligation.
   - Provider unavailable/mismatched: the request fails safely and the review remains open.
2. **Initiate refund** requires a provider payment ID and a captured provider payment. It creates a refund for the exact payment, amount, and currency, stores the unique provider refund ID and amount, and audits the action. Repeating the call with an existing refund re-reads and returns it instead of creating another.
3. **Verify refund** re-reads the provider refund and accepts closure only when:
   - the refund belongs to the recorded provider payment,
   - amount and currency match the payment,
   - provider status is `processed`,
   - the review is still open and unchanged.
   It then marks the payment `REFUNDED`, sets `refundedAt` and `reviewResolvedAt`/`reviewResolvedById`, cancels the booking, and writes the audit entry in one transaction. There is no manual “mark refunded” endpoint.

The provider adapter exposes `createProviderRefund` and `fetchProviderRefund`. Mock mode stores refund state in Redis with a deterministic key and TTL; Razorpay test mode calls the refund API. Production still refuses mock mode and live keys.

### Production topology

`docker-compose.prod.yml` runs PostgreSQL, Redis, a one-shot Prisma `migrate deploy` job, the API, and an nginx web container. The API is not published directly; nginx proxies `/api`, `/health`, and `/socket.io`, serves the SPA with fallback, and sets CSP/HSTS/nosniff/frame/referrer/permissions headers. The API healthcheck calls `/health`, which verifies PostgreSQL and Redis. The web container starts only after the API is healthy.

## 10. Real-time updates

Implemented in M3 and extended in M4.

- Rooms: `event:{eventId}`. A join is validated with the shared Zod schema and awaited before the server emits `availability:refresh`.
- Events: `seats:held`, `seats:released`, `seats:booked`, and `availability:refresh`. `seats:booked` is emitted only after a confirmation transaction commits.
- Payloads contain seat IDs, expiry, reason, and a monotonic event version; never user identity.
- The server emits only after the Redis operation succeeds. Socket delivery is advisory.
- Clients debounce a snapshot refetch after each signal, rejoin the room on every connect, and refetch on reconnect. Expired or released holds are therefore resolved by the REST snapshot, not by trusting a missed event.
- The client shows a connection banner when disconnected, keeps retrying, offers a manual retry, and polls a fresh snapshot every 20 seconds while offline.
- Socket.IO connection-state recovery is enabled for up to two minutes. The room join runs again on reconnect.
- Horizontal scaling will use `@socket.io/redis-adapter` with WebSocket-only transport or sticky sessions.

## 11. API outline

All routes are versioned under `/api/v1`; health routes are outside.

| Method | Route | Status |
|---|---|---|
| GET | `/health` | Implemented — combined PostgreSQL/Redis probe (`200`/`503`) |
| GET | `/health/live`, `/health/ready` | Implemented |
| POST | `/api/v1/auth/register` | Implemented |
| POST | `/api/v1/auth/login` | Implemented |
| POST | `/api/v1/auth/refresh` | Implemented |
| POST | `/api/v1/auth/logout` | Implemented |
| GET | `/api/v1/auth/me` | Implemented |
| GET | `/api/v1/admin/users` | Implemented (admin only) |
| GET | `/api/v1/events` | Implemented — public discovery, filters, cursor pagination |
| GET | `/api/v1/events/:id` | Implemented — published event detail |
| GET/POST | `/api/v1/organizer/events` | Implemented — own events list / create draft |
| GET/PATCH | `/api/v1/organizer/events/:id` | Implemented — own event detail / metadata update |
| POST | `/api/v1/organizer/events/:id/publish` | Implemented — validated publish |
| POST | `/api/v1/organizer/events/:id/unpublish` | Implemented |
| POST | `/api/v1/organizer/events/:id/archive` | Implemented — non-destructive |
| POST | `/api/v1/organizer/events/:id/sections` | Implemented — add section + generate seats |
| PATCH/DELETE | `/api/v1/organizer/events/:id/sections/:sectionId` | Implemented — draft-only layout changes |
| GET | `/api/v1/events/:id/seats` | Implemented — published seat map; optional auth adds `heldByMe` |
| POST | `/api/v1/events/:id/holds` | Implemented — authenticated atomic hold, rate limited |
| GET/DELETE | `/api/v1/holds/:id` | Implemented — owner-only lookup / idempotent release |
| POST | `/api/v1/bookings` | Implemented — create or resume a pending booking from a valid hold |
| GET | `/api/v1/bookings/me` | Implemented — customer booking history |
| GET | `/api/v1/bookings/:id` | Implemented — owner-only booking detail with tickets |
| POST | `/api/v1/payments/verify` | Implemented — signature/payment verification and confirmation |
| POST | `/api/v1/payments/mock/complete` | Implemented — local mock capture/failure, mock mode only |
| POST | `/api/v1/webhooks/razorpay` | Implemented — raw-body HMAC, deduplication, retries |
| GET | `/api/v1/tickets/:id` | Implemented — buyer, owning organizer, or admin |
| POST | `/api/v1/tickets/verify` | Implemented — organizer/admin check or one-time redemption |
| GET | `/api/v1/organizer/dashboard` | Implemented — own events and real totals |
| GET | `/api/v1/organizer/events/:id/analytics` | Implemented — own event analytics; foreign ID `404` |
| GET | `/api/v1/admin/overview` | Implemented — real totals and recent audit |
| GET/PATCH | `/api/v1/admin/users`, `/api/v1/admin/users/:id/role` | Implemented — list / audited role change |
| GET/POST | `/api/v1/admin/events`, `/api/v1/admin/events/:id/moderate` | Implemented — moderation |
| GET | `/api/v1/admin/bookings`, `/api/v1/admin/bookings/:id` | Implemented — list / detail with audit |
| POST | `/api/v1/admin/bookings/:id/cancel` | Implemented — pending/review cancellation |
| GET | `/api/v1/admin/payment-reviews`, `/api/v1/admin/payment-reviews/:paymentId` | Implemented — list / detail |
| POST | `/api/v1/admin/payment-reviews/:paymentId/recheck` | Implemented — provider recheck |
| POST | `/api/v1/admin/payment-reviews/:paymentId/refund` | Implemented — provider refund creation |
| POST | `/api/v1/admin/payment-reviews/:paymentId/refund/verify` | Implemented — processed-refund verification |

Success responses use `{ data }`; errors use `{ error: { code, message, details?, requestId } }`. Booking creation accepts an optional `Idempotency-Key` header. Public discovery uses cursor pagination; the organizer list returns up to 100 most recently updated events because the workspace is small. Publish failures carry field-level `issues` in `details`.

## 12. Security and reliability

Implemented in M1–M5:

- Environment validation at boot; `.env` ignored by Git.
- Helmet, CORS allowlist, JSON body limit, request IDs, structured logs with redaction.
- Zod validation; generic credential errors; rate limiting.
- bcrypt; short access tokens; hashed rotating refresh tokens.
- Database constraints for seat and allocation uniqueness.
- Health/readiness checks for PostgreSQL and Redis, plus a combined `/health` probe.
- Graceful shutdown for HTTP, Socket.IO, Prisma, Redis, and the expiry worker.
- Organizer-only RBAC and ownership filters on every organizer query.
- Admin routes re-read the current database role; stale JWTs cannot preserve revoked privileges.
- Public responses restricted to published events; hidden events return `404`.
- Server-side publish validation and draft-only seat layout changes.
- Atomic Lua hold checks, owner-checked release, and token checks before seat deletion.
- Hold rate limiting per user, failing closed when its Redis counter is unavailable.
- Seat availability and hold creation fail closed with `503` during Redis failure.
- Socket payloads exclude user identity; hold lookup is owner-only.
- Expiry sweeper runs every second and broadcasts releases only after successful cleanup.
- Frontend prices and payment success callbacks are never trusted; the server verifies signature, provider status, order, amount, and currency.
- Raw-body webhook signature verification uses a separate secret; `WebhookEvent` uniqueness makes replay and retry safe.
- Captured payments that cannot be confirmed become `PAYMENT_REVIEW` / `REFUND_REQUIRED`; no ticket is fabricated.
- Confirmation uses a booking row lock and unique `SeatAllocation.seatId`; duplicate browser callbacks and webhooks return the existing confirmed booking.
- QR tokens are versioned, HMAC-signed, opaque, and contain no PII. Ticket access is restricted to the buyer, owning organizer, or admin.
- Ticket redemption locks the ticket row and is idempotent; a second scan cannot create a second entry.
- Reconciliation runs under a transaction-scoped PostgreSQL advisory lock, so only one instance performs it.
- Privileged admin actions are authorized and audited; role changes revoke sessions.
- Refund closure requires provider-confirmed capture and a processed refund with matching payment, amount, and currency.
- Login uses a dummy bcrypt comparison for unknown emails to reduce timing-based enumeration.
- Payment verification and mock capture are rate limited to 60 requests per minute per user.
- Production rejects wildcard origins, mock payments, live Razorpay keys, and example signing secrets.
- nginx serves CSP, HSTS, nosniff, frame, referrer, and permissions headers; proxied API responses do not carry a conflicting second CSP.
- Clean dependency install and `npm audit` report zero vulnerabilities.
- CI runs typecheck, lint, tests, build, and dependency audit against PostgreSQL and Redis services.

Known operational limits:

- Real Razorpay test-mode checkout, webhooks, and refunds remain unverified without supplied test credentials.
- No public hosting deployment was performed; production containers were validated locally.
- `npm ls` reports invalid forced versions from root `overrides`; install, audit, Prisma, tests, and builds still pass.
- Mobile layouts were not separately screenshot-verified.
- Audit logs are application-append-only; database-level immutability would need a restricted role or trigger.

## 13. Scalability

The API is stateless apart from PostgreSQL/Redis. The production Compose topology is a starting point, not a horizontally scaled deployment. Planned scaling path:

- Socket.IO Redis adapter and horizontal API instances behind a load balancer.
- Cursor pagination and indexes on `(status, startsAt)`, `(category, startsAt)`, and `organizerId` are already in place.
- Short-lived discovery cache with invalidation.
- Image CDN and responsive images.
- Connection pooling/PgBouncer.
- BullMQ for webhook/jobs only if load requires it.
- Read replica for discovery only if measured.

Not in the MVP: microservices, multi-region, Elasticsearch, premature caching, or a custom payment UI.

## 14. Local development and tests

PostgreSQL runs on port `5433` locally to avoid clashing with a system install. Redis runs on `6379`. The compose init script also creates `eventsync_test`.

- `npm run db:up` — start services.
- `npm run db:migrate` — apply development migrations.
- `npm run db:seed` — seed demo accounts, 8 published events, 1 draft, and 612 seats.
- `npm test` — migrate the test database and run integration tests against real PostgreSQL and Redis.

M1 tests cover health, registration, login, validation, refresh rotation/reuse, logout, rate limiting, RBAC, and database uniqueness constraints.

M2 tests add public listing/filters/pagination/detail, organizer ownership, draft CRUD, section generation and limits, frozen layout, publish validation, and unpublish/archive visibility.

M3 tests add public seat-map grouping and allocation mapping, Redis-down `503`, atomic multi-seat acquisition, duplicate/malformed inventory validation, owner-only and idempotent release, expiry sweeping, hold rate limiting, fail-closed limiter/Redis handling, 50 simultaneous attempts on one seat, overlapping multi-seat requests, event-room isolation, expiry broadcasts, and rejoin refresh.

M4 tests add booking creation from valid holds, idempotent duplicate requests, expired and foreign holds, server-computed totals, signature and amount/currency tampering, payment retries and failure, captured-payment review, parallel confirmation, late payment after expiry, raw-body webhook verification and replay, retry recovery, webhook mismatch review, QR access control, tamper rejection, reissue version checks, one-time redemption, and advisory-lock reconciliation.

M5 tests add organizer dashboard/analytics ownership and real aggregation, cross-organizer `404`, admin overview totals, user role changes with session revocation and audit entries, event moderation, booking cancellation, payment-review recheck/refund/verification and mismatch rejection, audit visibility, and security headers/health/CORS/error behavior.

Operational checks:

- `npm run smoke` exercises nine live API steps: health, login, discovery/seat map, a same-seat race, mock checkout and verification, ticket readability, admin overview, and organizer dashboard.
- `npm run load:check` performs anonymous discovery/seat-map reads at configurable concurrency and a same-seat contention race, then releases the winning hold.
- `docker compose --env-file docker/.env.production -f docker-compose.prod.yml up -d --build` starts the production topology. It was validated locally: images built, all three migrations applied, API and web became healthy, `/health` returned `200`, the SPA fallback returned the app, login/registration worked through nginx, and the SPA received one CSP with the Razorpay allowlist plus HSTS/nosniff/frame/referrer/permissions headers.

Recorded M5 run (25 Nov 2026): 18 test files and 92 integration tests passed in 115.23s; typecheck and lint passed; client and server builds passed; `npm audit` reported 0 vulnerabilities. The browser run covered organizer dashboard/analytics, admin overview/users/events/bookings/reviews, `CUSTOMER → ORGANIZER → CUSTOMER` with session revocation, `UNPUBLISHED → RESTORED`, and a mock review cycle ending in `REFUNDED`/`CANCELLED` with a resolved review. Smoke passed 9/9. Load recorded 2,105 requests at 210.5 req/s, 0 errors, p50 92.9ms, p95 154.5ms, p99 177.4ms; 12 same-seat attempts produced one winner and 11 conflicts. Production containers were built and exercised locally, then stopped. Real Razorpay test-mode checkout, webhooks, and refunds were not exercised; no hosting deployment was performed.

Recorded M4 run (21 Nov 2026): 15 test files and 83 integration tests passed in 98.00s, including 29 new M4 tests; typecheck, lint, and both production builds passed. The browser flow covered a two-seat hold extended to `10:00` at checkout, a declined mock payment with no tickets and the hold retained, a successful retry that confirmed the booking and issued two QR tickets, booking history and detail, organizer check (“Ready to admit”), redeem (“Come in.”), replay rejection (“Already redeemed”), tampered-token rejection (`422`, “Do not admit”), and the seats showing `SOLD` afterward. Real Razorpay test-mode checkout and webhooks were not exercised because no `rzp_test_...` keys were supplied; the mock adapter was used. The UI check was at a desktop viewport, and screenshots were unavailable because the in-app browser reported no visible tab.

Recorded M3 run (20 Nov 2026): 10 test files and 54 integration tests passed in 65.33s; typecheck, lint, and both production builds passed. The 50-way test produced exactly one hold, and the expiry test used a 30-second TTL in the browser before restoring the 300-second default. The UI check covered a two-seat hold and reload restore, live cross-client hold/release, `409` conflict removal, signed-out login return, the four-seat cap, offline banner and automatic reconnect, and sessionStorage cleanup. Mobile widths were not separately screenshot-verified because the in-app browser could not resize below 1112×670.

Recorded M2 run (20 Nov 2026): 6 test files and 36 integration tests passed in 32.91s; typecheck, lint, and both production builds passed. The manual UI flow covered discovery search/filters/load-more, organizer draft creation, a 2×4 section at ₹500, publish, public detail, unpublish, and archive; hidden events returned `404` publicly. The temporary event was removed afterward. Mobile widths were not separately screenshot-verified in M2.

Recorded M1 run (19 Nov 2026): typecheck, lint, 12 integration tests, and both production builds passed. The manual desktop UI check covered the landing page, seeded customer login, session restore on reload, httpOnly refresh-cookie behavior, and logout.
