# EventSync Architecture

EventSync is a TypeScript modular monolith for event discovery, reserved-seat booking, test-mode payments, and ticket operations. The design prioritizes a small number of correctness properties over distributed-system complexity:

- PostgreSQL is the durable source of truth.
- Redis coordinates temporary seat holds and rate limits.
- Prices and booking totals are calculated server-side.
- Database uniqueness constraints are the final protection against double booking.
- Real-time updates are advisory; clients always refetch authoritative state over HTTP.

## 1. System context

```text
Customer / Organizer / Admin browser
                |
                v
        React single-page app
                |
                | REST /api/v1 + Socket.IO
                v
        Express API + Socket.IO
          |         |          |
          |         |          +--> Razorpay test API
          |         |          +--> Razorpay webhooks
          |         |
          |         +--> Redis 7 (holds, rate limits, mock provider)
          |
          +--> PostgreSQL 16 (users, events, bookings, payments, tickets, audit)
```

The repository is an npm workspace with three packages:

| Package | Responsibility |
| --- | --- |
| `client` | React application, route-level code splitting, seat map, dashboards, admin screens |
| `server` | Express API, Socket.IO server, Prisma schema and migrations, background workers, integration tests |
| `shared` | Zod request schemas and shared TypeScript response contracts |

Sharing schemas between the client and server keeps request validation and response types aligned without generating a separate API client.

## 2. Runtime topology

### Development

Vite serves the client on port `5173` and proxies `/api`, `/health`, and `/socket.io` to the API on port `4000`. PostgreSQL runs on port `5433`; Redis runs on port `6379`. Both are started through Docker Compose.

### Production

```text
Internet
   |
   v
TLS reverse proxy / load balancer (not included)
   |
   v
nginx web container :80
   |-- static SPA files
   |-- /api/      --> api:4000
   |-- /socket.io/ --> api:4000 (WebSocket upgrade)
   |-- /health    --> api:4000
                         |
                         +-- postgres:5432
                         +-- redis:6379
```

The production Compose stack contains:

| Service | Role |
| --- | --- |
| `web` | nginx serving the built SPA and proxying API, health, and Socket.IO traffic |
| `api` | Express and Socket.IO process, plus the hold-expiry and reconciliation workers |
| `migrate` | One-shot `prisma migrate deploy` job that runs before the API starts |
| `postgres` | PostgreSQL with a persistent named volume |
| `redis` | Redis with persistence disabled |

Only the web container is published, through `${WEB_PORT:-8080}`. PostgreSQL, Redis, and the API remain on an internal Docker network. TLS is deliberately external to the Compose file; the deployment must place the web container behind an HTTPS reverse proxy or load balancer and forward WebSocket upgrades.

The API refuses to start in production unless the environment is safe: `COOKIE_SECURE=true`, explicit HTTPS origins, non-placeholder signing secrets, and Razorpay test credentials with a webhook secret. Mock payments and live Razorpay keys are rejected.

## 3. Important technical decisions

| Decision | Rationale | Trade-off |
| --- | --- | --- |
| Modular monolith instead of services | Booking confirmation spans seats, payments, and tickets. Keeping them in one process and one database makes transactions and ownership checks straightforward. | Individual modules cannot be scaled or deployed independently. |
| PostgreSQL as the final authority | Unique constraints and row locks provide correctness even if Redis or Socket.IO state is stale. | Every booking confirmation requires a database transaction. |
| Redis holds instead of database locks | Short-lived seat reservations are high-churn coordination state. Redis Lua scripts make acquisition and release atomic with low latency. | Redis is not durable and must not be treated as the source of truth. |
| Server-computed pricing | The client submits seat IDs and a hold ID, not a price. The server reads current seat prices and the event currency from PostgreSQL. | A price change requires re-reading inventory and is rejected if the booking no longer matches. |
| HMAC-signed QR tokens | Tickets can be verified without storing a separate random token per scan, and payloads contain no personal data. | The signing secret must be protected and rotated with a planned reissue strategy. |
| One confirmation service for browser and webhook | Both payment paths must produce the same allocation, ticket, and booking state. | The service must be idempotent and safe under concurrent calls. |
| Razorpay test mode only | Prevents accidental real charges and makes the payment boundary explicit. | The project cannot process live payments without additional provider and compliance work. |
| In-process background workers | Hold expiry and reconciliation are simple, low-volume jobs in a single-region deployment. | Horizontal scaling requires shared coordination and a Socket.IO adapter. |
| Raw-body webhook route before JSON parsing | Razorpay signs the exact request bytes, so parsing before verification would invalidate the signature. | The webhook route needs its own body parser and must stay mounted before global JSON middleware. |

## 4. Data model

The Prisma schema defines the following aggregates and integrity constraints.

### Identity

| Model | Purpose | Key constraints |
| --- | --- | --- |
| `User` | Customer, organizer, and admin identity | Unique email; role enum |
| `RefreshToken` | Rotating refresh sessions | Unique token hash; indexed by user and expiry; revoked and replacement fields |

Refresh tokens are stored only as SHA-256 hashes. A refresh rotation marks the old row revoked and records its replacement. Reuse of an already rotated token revokes all active refresh tokens for that user.

### Events and inventory

| Model | Purpose | Key constraints |
| --- | --- | --- |
| `Event` | Event metadata, schedule, status, currency, and seat cap | Organizer foreign key; indexes on status/start time, organizer, and category/start time |
| `SeatSection` | Named price tier with a rectangular layout | Unique `(eventId, name)` |
| `Seat` | Individual sellable seat with row label and number | Unique `(eventId, sectionId, rowLabel, seatNumber)` |

Events move through `DRAFT`, `PUBLISHED`, `UNPUBLISHED`, and `ARCHIVED`. Seat layout and pricing can only be changed while an event is a draft. Publishing validates description length, cover image, future start time, at least one section, seat count, and consistency between section dimensions and generated seats. An event is capped at 1,000 seats.

### Booking and payment

| Model | Purpose | Key constraints |
| --- | --- | --- |
| `Booking` | A pending or confirmed purchase | Unique `holdId`; unique `(userId, idempotencyKey)`; indexes for status/expiry, user/date, and event/status |
| `BookingSeat` | Seat snapshot attached to a booking | Unique `(bookingId, seatId)` |
| `SeatAllocation` | Durable claim on a seat | **Unique `seatId`** |
| `Payment` | Provider order and payment lifecycle | Unique `bookingId`; unique `providerOrderId`; unique `providerPaymentId`; unique `refundProviderId` |
| `Ticket` | One signed ticket per confirmed seat | Unique `(bookingId, seatId)` |

`SeatAllocation.seatId` is the final no-double-booking constraint. Even if Redis holds are lost or two confirmation requests race, PostgreSQL permits only one allocation for a seat.

Money is stored as integer minor units in `amountMinor` fields. The booking copies the seat prices used at checkout so later catalog changes cannot alter an existing booking total.

### Operations

| Model | Purpose | Key constraints |
| --- | --- | --- |
| `WebhookEvent` | Provider webhook deduplication and processing history | Unique `providerEventId`; indexed by status and received time |
| `AuditLog` | Append-only record of privileged actions | Indexed by date, entity, and actor |

Audit metadata is deliberately bounded and excludes passwords, tokens, full webhook payloads, and other secrets.

## 5. Seat holds and availability

### Hold acquisition

`POST /api/v1/events/:id/holds` validates the authenticated user, event publication status, seat ownership, per-event seat cap, and durable allocations. It then executes a Redis Lua script that:

1. Checks every requested seat token before writing anything.
2. Creates the hold hash with owner, event, seat IDs, count, and timestamps.
3. Sets one seat token per seat, all pointing at the hold ID.
4. Adds the hold to an expiry sorted set.
5. Stores a short-lived expiry record containing the event and seat IDs.
6. Increments the event availability version.

Because every seat is checked before any write, a multi-seat request cannot leave a partial hold. A conflict returns the specific unavailable seat.

### Hold lifetime

- Selection holds default to `SEAT_HOLD_TTL_SECONDS=300`.
- Checkout extends the hold to `CHECKOUT_HOLD_TTL_SECONDS=600` after all booking validation passes.
- The extension script verifies ownership and every seat token atomically before changing any TTL.
- Release verifies ownership, removes only tokens still owned by the hold, removes the expiry entry, and increments the event version.
- A sweeper runs every second and removes expired holds. The sweep is idempotent and also increments the event version.

The Redis hold is advisory. Before confirmation, the API checks that the hold still exists, belongs to the user, has not expired, and still owns every seat token. This prevents a paid booking from claiming seats that were released and reassigned before confirmation.

### Availability reads

`GET /api/v1/events/:id/seats` reads durable `SeatAllocation` rows and live Redis seat tokens. A seat is:

- `BOOKED` when a durable allocation exists.
- `HELD` when a Redis token exists without an allocation.
- `AVAILABLE` otherwise.

If Redis is unavailable, the seat map fails closed with `503` rather than presenting potentially stale availability. If Redis loses hold state, PostgreSQL allocations still prevent double booking, but temporary holds may appear available again. The booking confirmation path rechecks hold ownership and never relies solely on the seat map.

## 6. Booking and payment lifecycle

### Booking creation

`POST /api/v1/bookings` accepts a hold ID and an optional idempotency key.

1. The API loads the hold and verifies ownership and expiry.
2. The event must still be published and must not have started.
3. Every seat must still belong to the event, and no durable allocation may exist.
4. The server computes the total from current seat prices.
5. The hold is extended atomically to the checkout window.
6. A transaction creates the booking and its `BookingSeat` snapshots.

`Booking.holdId` is unique, and `(userId, idempotencyKey)` is unique. Concurrent or retried requests return the existing booking rather than creating a second one. The payment order is created outside the booking transaction because it is an external network call; `Payment.bookingId` is unique, so only one order can attach to a booking.

### Payment verification

The browser path calls `POST /api/v1/payments/verify` with the order ID, payment ID, and provider signature. The API:

1. Checks that the payment belongs to the requesting user.
2. Verifies the provider signature.
3. Fetches the payment from the provider.
4. Checks the order, status, amount, and currency.
5. Calls the shared confirmation service.

### Confirmation transaction

`confirmVerifiedPayment` is the single confirmation path used by browser verification and webhooks. It locks the booking row with `SELECT ... FOR UPDATE`, then rechecks:

- Booking status is `PENDING_PAYMENT` and not expired.
- The event is still published and has not started.
- No seat allocation already exists.
- The amount and currency match the booking.
- The payment has not already been used for another booking.
- The hold still owns every seat.

Inside the transaction it creates sorted `SeatAllocation` rows, marks `BookingSeat` rows confirmed, issues one `Ticket` per seat, marks the payment `CAPTURED`, and marks the booking `CONFIRMED`. A unique-constraint violation means another confirmation won the race; the payment is routed to manual review rather than issuing duplicate seats or tickets.

### Payment review

A captured payment that cannot be tied to a valid, still-held booking becomes a review case:

- Booking status: `PAYMENT_REVIEW`
- Payment status: `REFUND_REQUIRED`
- Pending booking seats: `RELEASED`
- No allocation and no ticket are created

Administrators can recheck the provider, initiate a provider refund, and verify a processed refund. The review closes only from provider truth:

- A provider-confirmed failed payment closes as `FAILED` and cancels the booking.
- A provider-confirmed processed refund closes as `REFUNDED` and cancels the booking.
- There is no manual "mark refunded" action.

### Webhooks

The Razorpay webhook route is mounted before the global JSON parser so it can verify the signature against the exact raw body. `WebhookEvent.providerEventId` is unique, making replay safe. A processed duplicate returns success without reprocessing. A failed event remains stored with its error and can be reclaimed by a later provider retry. Webhook handlers use the same confirmation service as browser verification.

## 7. Concurrency and integrity controls

| Risk | Control |
| --- | --- |
| Two customers hold the same seat | Redis Lua checks all seat tokens before writing; seat tokens are per event and seat |
| Two confirmations allocate the same seat | Unique `SeatAllocation.seatId`; confirmation transaction and row lock |
| Duplicate booking from retries | Unique `Booking.holdId` and `(userId, idempotencyKey)` |
| Duplicate payment order | Unique `Payment.bookingId` |
| Reused provider payment | Unique `providerPaymentId` plus an explicit cross-booking check |
| Duplicate tickets | Unique `(bookingId, seatId)` |
| Webhook replay | Unique `WebhookEvent.providerEventId` |
| Two ticket scans redeem twice | `SELECT ... FOR UPDATE` on the ticket row and status check |
| Multiple reconcilers act at once | PostgreSQL transaction-scoped advisory lock |
| Admin role change leaves a stale session | Refresh sessions revoked on role change; admin routes re-read the current role |
| Stale socket state | Versioned advisory events; clients refetch the HTTP seat map |

The hold rate limiter fails closed because an unverified hold could violate the one-owner guarantee. Authentication rate limiting fails open because Redis is auxiliary to authentication and a Redis outage should not make login impossible. Payment operations are rate limited per user.

## 8. Real-time updates

Socket.IO clients join an event-specific room with `event:join`. The server emits:

- `seats:held`
- `seats:released`
- `seats:booked`
- `availability:refresh`

Payloads contain event and seat IDs, expiry where relevant, and an event version. They do not contain user identity or payment data. The client treats these messages as invalidation signals and refetches the authoritative seat map. Connection-state recovery covers short disconnects.

Socket.IO is intentionally not the source of truth. If a message is missed or an instance restarts, the next HTTP seat-map read still reflects PostgreSQL allocations and current Redis holds.

## 9. Security model

### Authentication and authorization

- Short-lived JWT access tokens are kept in memory by the client.
- Refresh tokens use an `HttpOnly`, `SameSite=Lax` cookie scoped to `/api/v1/auth`, with `Secure` enabled in production.
- Refresh tokens are stored hashed, rotated on every refresh, and reused tokens revoke the family.
- Passwords are bcrypt-hashed. Unknown-email logins use a dummy hash to reduce timing differences.
- Public registration always creates a customer.
- Organizer routes require the organizer role and scope access by `organizerId`.
- Admin routes require the admin role and re-read the current database role on each request.

### Payment and ticket integrity

- Client-supplied prices are ignored.
- Payment signatures are verified with HMAC-SHA256.
- Provider status, order, amount, and currency are checked before confirmation.
- Webhook signatures are checked against the raw body.
- Ticket tokens are HMAC-signed and versioned; tampered tokens are rejected.
- Ticket access is limited to the buyer, the owning organizer, or an admin.
- Redemption is one-time and audited by the ticket row's status and redeemer fields.

### Transport and application hardening

- Helmet applies defensive headers to API responses.
- nginx applies a restrictive CSP, HSTS, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, and `Permissions-Policy`.
- CORS and Socket.IO origins are restricted to the configured client origins.
- Request bodies are limited to 100 KB, and the web server limits request bodies to 1 MB.
- Errors return a stable code and request ID without exposing internal details.
- Production startup rejects placeholder secrets, live Razorpay keys, mock payments, insecure cookies, and unsafe origins.

## 10. Deployment and operations

### Migrations

The production `migrate` service runs `prisma migrate deploy` with the schema and migration files. The API waits for successful completion. Migration folders are immutable once applied; changing an applied migration would break Prisma's checksum history.

### Health checks

- `GET /health/live` reports process liveness.
- `GET /health` and `GET /health/ready` check PostgreSQL and Redis and return `503` if either dependency is unavailable.
- The API container and web container have Docker health checks.
- Graceful shutdown stops workers, closes Socket.IO and HTTP connections, and disconnects Prisma and Redis.

### Data and state

- PostgreSQL uses a named volume and is the durable store.
- Redis has persistence disabled. Holds and rate limits are reconstructible or intentionally ephemeral.
- The runtime API image excludes seed data, tests, and Prisma migration tooling.
- The migration image includes the schema and migrations but not the seed script.
- The production Compose file reads secrets from `docker/.env.production`, which is ignored by Git.

### Backups and monitoring

The repository does not include automated database backups, metrics, tracing, alerting, or log aggregation. A real deployment should add PostgreSQL backups and restore testing, centralised logs, uptime checks, error tracking, and resource monitoring.

## 11. Scaling limits

The current topology is designed for a single API instance in one region.

To run multiple API instances safely, the following would be required:

- A Socket.IO Redis adapter so seat events reach clients connected to other instances.
- A shared strategy for hold-expiry and reconciliation jobs, or a dedicated worker deployment.
- WebSocket-capable load balancing and, depending on the adapter and deployment, sticky sessions.
- A highly available Redis deployment or a re-evaluation of hold behavior during failover.
- Connection-pool and PostgreSQL capacity planning for the expected confirmation throughput.
- A queue or outbox pattern if payment, notification, or refund side effects grow beyond the current synchronous workflows.

The current implementation also has no multi-region strategy, CDN, object storage, search service, or autoscaling configuration. Those are deployment concerns rather than properties of the application code.

## 12. Known boundaries

- Payments are limited to Razorpay test mode and the local mock adapter.
- No live settlement, live refunds, or production payment compliance work is included.
- No email verification, password reset, or notification delivery exists.
- Event images are external URLs; there is no upload or media-processing pipeline.
- The product is INR-first even though currency fields exist in the schema.
- Automated tests do not drive the Razorpay-hosted browser checkout; that flow requires manual verification with test credentials.
- The repository does not include a hosted environment or TLS termination.
