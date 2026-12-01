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
                | HTTPS
                v
        React single-page app on Vercel
                |
                | REST /api/v1 through the Vercel proxy
                | Socket.IO over WSS directly to Render
                v
        Express API + Socket.IO on Render
          |         |          |
          |         |          +--> Razorpay test API
          |         |          +--> Razorpay webhooks
          |         |
          |         +--> Managed Redis (holds, rate limits)
          |
          +--> Neon PostgreSQL (users, events, bookings, payments, tickets, audit)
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
   | HTTPS
   v
Vercel
   |-- static SPA assets
   |-- /api/*        --> Render web service /api/*
   |-- SPA routes    --> index.html
                              |
                              +-- Neon PostgreSQL (durable store)
                              +-- Managed Redis (holds, rate limits)
                              +-- Razorpay test API and webhooks

Browser <---- Socket.IO over WSS (direct) ----> Render web service
```

The production environment is split across managed platforms:

| Component | Platform | Role |
| --- | --- | --- |
| Web application | Vercel | Serves the built SPA, rewrites client-side routes, and proxies `/api/*` to Render |
| API | Render | Runs the Express API, Socket.IO server, hold-expiry worker, and reconciliation worker |
| Database | Neon PostgreSQL | Durable source of truth for users, events, bookings, payments, tickets, and audit logs |
| Coordination | Managed Redis | Temporary seat holds, rate limits, and short-lived coordination state |
| Payments | Razorpay test mode | Test orders, payment verification, webhooks, and refunds |

Vercel builds the client with `npm run build -w client` and publishes `client/dist`. `vercel.json` proxies `/api/*` to `${RENDER_API_URL}/api/*` and rewrites all other routes to `index.html`. `VITE_API_BASE_URL` defaults to `/api/v1`; `VITE_SOCKET_URL` points the browser directly at the Render origin because the Vercel route proxy does not forward WebSocket upgrades.

Render builds the API from the repository root with:

```bash
npm ci --include=dev && npm run db:generate -w server && npm run build -w server && npm run db:deploy -w server
```

It starts the compiled server with `npm run start -w server`, runs one instance on Node 24, and uses `/health/ready` as its health check. The single instance is required because Socket.IO uses the in-memory adapter and the hold-expiry and reconciliation workers run inside the API process.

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
| Razorpay test mode only | Prevents accidental real charges and makes the payment boundary explicit. | The product cannot process live payments without additional provider and compliance work. |
| Managed platforms instead of self-hosted containers | Vercel handles static delivery and TLS, Render runs the API, and Neon and managed Redis provide state without operating hosts. | The deployment inherits free-tier limits, and Socket.IO needs a direct connection rather than the Vercel proxy. |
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

- Vercel and Render terminate TLS for the web application and API.
- Helmet applies defensive headers to API responses.
- CORS and Socket.IO origins are restricted to the configured client origins.
- Request bodies are limited to 100 KB.
- Errors return a stable code and request ID without exposing internal details.
- Production startup rejects placeholder secrets, live Razorpay keys, mock payments, insecure cookies, and unsafe origins.

## 10. Deployment and operations

### Deployment flow

Vercel and Render deploy independently from the `main` branch.

1. Render installs dependencies, generates the Prisma client, compiles the API, and runs `prisma migrate deploy`.
2. The build must succeed before Render deploys the new instance.
3. Render routes traffic to the instance only after `/health/ready` reports PostgreSQL and Redis as available.
4. Vercel builds the SPA with its configured `VITE_*` values and publishes the static output.
5. Post-deployment checks cover the web application, readiness probe, and public event API.

The Vercel proxy and the direct Socket.IO connection are configured separately. `RENDER_API_URL` is used by the `/api/*` rewrite; `VITE_SOCKET_URL` is compiled into the client for Socket.IO.

### Migrations

Production migrations run as the final Render build step through `npm run db:deploy -w server`. The free plan does not support pre-deploy commands, so the migration and build share one step. If a migration fails, the build fails and the previous instance remains live.

`DATABASE_URL` must use the direct Neon connection string, not a pooled connection, because Prisma migrations require a direct session. Migration folders are immutable once applied; editing an applied migration would break Prisma's checksum history. New migrations are created locally with `npm run db:migrate -w server`, committed with the schema change, and applied by the next Render build. `npm run db:reset` is never used against production.

### Production seeding

`server/prisma/seed-production.ts` creates the initial accounts, events, sections, and seats. It is a one-time operational step, not part of the build.

- Accounts are matched by email and skipped when they already exist.
- Events are matched by fixed ID and title and skipped when they already exist.
- Existing users, events, sections, and seats are never updated or deleted.
- A role mismatch on an existing account stops the script.
- Passwords omitted from the environment are generated and written to a credentials file outside the repository.
- The script requires `SEED_TARGET=production`, `SEED_CONFIRM=eventsync-production-seed`, and `PROD_DATABASE_URL`.

`SEED_ENV_FILE` and `SEED_CREDENTIALS_FILE` must resolve outside the repository. The script refuses a local database unless `SEED_ALLOW_LOCAL=true` is set with a non-production `NODE_ENV`. Re-running the seed is safe but unnecessary once the production database is initialized.

### Environment ownership

| Configuration | Platform |
| --- | --- |
| `DATABASE_URL`, `REDIS_URL`, `CLIENT_ORIGIN`, signing secrets, Razorpay test credentials | Render environment variables |
| `RENDER_API_URL` | Vercel server-side environment variable |
| `VITE_API_BASE_URL`, `VITE_SOCKET_URL` | Vercel build-time environment variables |

No production environment file or credential is tracked in Git. The repository contains only local and test templates.

### Health checks

- `GET /health/live` reports process liveness.
- `GET /health` and `GET /health/ready` check PostgreSQL and Redis and return `503` if either dependency is unavailable.
- Render uses `/health/ready` as the deployment health check.
- Graceful shutdown stops workers, closes Socket.IO and HTTP connections, and disconnects Prisma and Redis.

### Data and state

- Neon PostgreSQL is the durable store.
- Managed Redis holds temporary seat holds and rate limits. Redis loss makes availability checks fail closed but does not compromise durable bookings.
- The Render API process includes the hold-expiry and reconciliation workers.
- The Vercel deployment contains only static client assets and routing configuration.

### Backups and monitoring

The repository does not configure automated database backups, restore testing, metrics, tracing, alerting, or log aggregation. Neon and Render platform defaults apply, but a production deployment should add provider backups with restore tests, centralised logs, uptime checks, error tracking, and resource monitoring.

## 11. Scaling limits

The deployed topology runs one Render API instance in one region.

To run multiple API instances safely, the following would be required:

- A Socket.IO Redis adapter so seat events reach clients connected to other instances.
- A shared strategy for hold-expiry and reconciliation jobs, or a dedicated worker deployment.
- WebSocket-capable load balancing and, depending on the adapter and deployment, sticky sessions.
- A highly available Redis deployment or a re-evaluation of hold behavior during failover.
- Connection-pool and PostgreSQL capacity planning for the expected confirmation throughput.
- A queue or outbox pattern if payment, notification, or refund side effects grow beyond the current synchronous workflows.

Vercel provides managed static delivery, but the repository does not configure a custom CDN, WAF, autoscaling policy, object storage, search service, or multi-region strategy. Those remain deployment concerns rather than properties of the application code.

## 12. Known boundaries

- Payments are limited to Razorpay test mode and the local mock adapter.
- No live settlement, live refunds, or production payment compliance work is included.
- The Render free instance can spin down after inactivity, so the first request after an idle period may be slow.
- No high-availability guarantee, automated backups, restore test, or alerting is configured in the repository.
- No email verification, password reset, or notification delivery exists.
- Event images are external URLs; there is no upload or media-processing pipeline.
- The product is INR-first even though currency fields exist in the schema.
- Automated tests do not drive the Razorpay-hosted browser checkout; that flow requires manual verification with test credentials.
