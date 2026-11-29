# EventSync

EventSync is a full-stack event discovery and reserved-seat booking platform built with TypeScript. Customers discover published events, choose exact seats from a live seat map, hold them while checking out, complete a test-mode payment, and receive signed QR tickets. Organizers create and publish events, manage seat sections, monitor sales, and verify tickets at the door. Administrators moderate events, manage roles, inspect bookings, and resolve payment exceptions through an audited refund workflow.

The implementation is built around a small set of guarantees: seats cannot be double-booked, prices are always calculated on the server, multi-seat holds are all-or-nothing, and a captured payment cannot produce a ticket unless it can be tied to a valid booking.

> **Payments are test-mode only.** The server accepts Razorpay test keys (`rzp_test_...`) and rejects live keys. Production startup also rejects the mock gateway. No real money is processed.

## Features

### Customer experience

- Public event discovery with search, category, city, and date filters, plus cursor-based pagination.
- Event detail pages with venue, schedule, description, seat sections, and pricing.
- Live seat maps that combine durable bookings with temporary Redis holds.
- All-or-nothing multi-seat holds with a five-minute default expiry.
- Checkout extends the selected hold to a ten-minute payment window.
- Socket.IO updates for held, released, and booked seats without a page refresh.
- Booking history, booking detail, and signed QR tickets for confirmed purchases.
- Razorpay Standard Checkout in test mode, or a local mock gateway when Razorpay credentials are not configured.

### Organizer tools

- Create and edit draft events, then publish, unpublish, or archive them.
- Configure seat sections with row counts, seats per row, price tiers, and sort order.
- Server-side publishing checks for schedule, description, cover image, seat inventory, and seat-count limits.
- Ownership-scoped event management and booking visibility.
- Dashboard with capacity, seats sold, confirmed bookings, ticket redemption, sell-through, and captured test-mode revenue.
- Per-event analytics with section performance, bookings, and attendee records.
- Door desk to verify and redeem signed QR tickets exactly once.

### Administration

- Platform overview with real user, event, booking, payment, ticket, and review totals.
- User search and role management with last-admin protection and session revocation.
- Event moderation, including unpublish, restore, and archive actions.
- Booking search, detail inspection, and cancellation of eligible pending bookings.
- Payment review queue for captured payments that could not be confirmed safely.
- Provider recheck, refund initiation, and refund verification workflows.
- Append-only audit entries for privileged actions.

### Platform and operations

- PostgreSQL as the durable source of truth and Redis for short-lived coordination.
- Transactional booking confirmation with database-level uniqueness constraints.
- Idempotent booking creation and webhook deduplication.
- Health and readiness probes for PostgreSQL and Redis.
- Redis-backed rate limits for authentication, holds, and payment operations.
- Structured logging, request IDs, centralized error handling, and graceful shutdown.
- Production configuration validation that rejects unsafe payment, cookie, origin, and secret settings.
- Multi-stage Docker images, a one-shot migration container, nginx SPA/API/WebSocket proxying, and production Compose assets.
- GitHub Actions workflow covering type checking, linting, tests, builds, and dependency audit.

## Tech stack

| Layer | Technologies |
| --- | --- |
| Language | TypeScript |
| Frontend | React 19, Vite 7, React Router 7, Tailwind CSS 4, React Hook Form, Zod, Socket.IO client, qrcode.react |
| API | Node.js, Express 5, Socket.IO, Zod, Pino |
| Persistence | PostgreSQL 16, Prisma ORM 6 |
| Coordination | Redis 7, ioredis, atomic Lua scripts |
| Authentication | JWT access tokens, rotating refresh tokens, bcrypt |
| Payments | Razorpay Standard Checkout in test mode, local mock adapter |
| Testing | Vitest, Supertest, real PostgreSQL and Redis |
| Delivery | Docker, Docker Compose, nginx, GitHub Actions |

## Architecture

EventSync is a TypeScript modular monolith organized as an npm workspace:

```text
client/   React single-page application
server/   Express API, Socket.IO, Prisma schema, migrations, and tests
shared/   Shared Zod schemas and TypeScript contracts
scripts/  Live smoke and load/contention checks
docker/   nginx, PostgreSQL init, and production environment template
```

In production, nginx serves the built SPA and proxies `/api/`, `/socket.io/`, and `/health` to the API. The API uses PostgreSQL for durable state and Redis for seat holds, rate limits, and the local mock payment adapter. Razorpay test-mode orders, payments, webhooks, and refunds are handled through the provider API.

```text
Browser
  |
  v
nginx (static SPA + reverse proxy)
  |-- /api/v1/*  --> Express API
  |-- /socket.io/ --> Socket.IO
  |-- /health     --> API health probe
                         |
                         |-- PostgreSQL 16 (durable source of truth)
                         |-- Redis 7 (holds, rate limits, mock payments)
                         |-- Razorpay test API and webhooks
```

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the data model, seat-hold lifecycle, payment state machine, concurrency controls, security model, and scaling limits.

## Local setup

### Prerequisites

- Node.js 22 or newer. CI and the container images use Node 24.
- npm with workspace support.
- Docker with Docker Compose v2 for PostgreSQL and Redis.

### 1. Install dependencies

From the repository root:

```bash
npm ci
```

### 2. Configure the API

```bash
cp server/.env.example server/.env
```

On PowerShell, use:

```powershell
Copy-Item server/.env.example server/.env
```

The example defaults to local PostgreSQL and Redis, `RAZORPAY_MODE=mock`, and no Razorpay credentials. Replace the four signing secrets with distinct random values before using the environment beyond local development:

```bash
node -e "for (let i = 0; i < 4; i++) console.log(require('node:crypto').randomBytes(48).toString('base64url'))"
```

Assign the generated values to `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `QR_SIGNING_SECRET`, and `MOCK_PAYMENT_SECRET`.

The client defaults to `/api/v1` and does not require a local `.env` file. To override the API base URL, copy `client/.env.example` to `client/.env` and set `VITE_API_BASE_URL`.

### 3. Start PostgreSQL and Redis

```bash
npm run db:up
```

PostgreSQL is exposed on port `5433` to avoid conflicts with a local installation. Redis is exposed on port `6379`. The Compose init script also creates the `eventsync_test` database used by the test suite.

### 4. Apply migrations and seed demo data

```bash
npm run db:migrate
npm run db:seed
```

The seed creates three local accounts, eight published events, one draft event, and 612 seats. Seeded credentials are for local development only.

### 5. Run the application

```bash
npm run dev
```

- Web application: <http://localhost:5173>
- API: <http://localhost:4000>
- Readiness probe: <http://localhost:4000/health/ready>

Vite proxies `/api`, `/health`, and `/socket.io` to the API during development.

### Local demo accounts

| Role | Email | Password |
| --- | --- | --- |
| Customer | `customer@eventsync.dev` | `Customer@1234` |
| Organizer | `organizer@eventsync.dev` | `Organizer@1234` |
| Admin | `admin@eventsync.dev` | `Admin@1234` |

Public registration always creates a `CUSTOMER` account. Organizer and admin roles are assigned through the seed or by an existing administrator.

### Database commands

| Command | Purpose |
| --- | --- |
| `npm run db:up` | Start PostgreSQL and Redis |
| `npm run db:down` | Stop PostgreSQL and Redis |
| `npm run db:logs` | Follow database container logs |
| `npm run db:migrate` | Apply development migrations |
| `npm run db:seed` | Seed local demo data |
| `npm run db:reset` | Reset the development database, reapply migrations, and reseed demo data |

`db:reset` is destructive. It is intended for local development only.

## Environment configuration

The complete local template is [server/.env.example](server/.env.example). Production values are documented in [docker/.env.production.example](docker/.env.production.example).

### Core settings

| Variable | Default | Notes |
| --- | --- | --- |
| `NODE_ENV` | `development` | `development`, `test`, or `production` |
| `PORT` | `4000` | API port |
| `DATABASE_URL` | local PostgreSQL URL | Required |
| `REDIS_URL` | `redis://localhost:6379` | Required |
| `CLIENT_ORIGIN` | `http://localhost:5173` | Comma-separated browser origins allowed by CORS and Socket.IO |
| `COOKIE_SECURE` | `false` | Must be `true` in production |
| `LOG_LEVEL` | `info` | Pino log level |

In production, `CLIENT_ORIGIN` must contain explicit HTTPS origins. Wildcards, paths, empty values, and non-HTTPS origins are rejected at startup.

### Authentication and holds

| Variable | Default | Notes |
| --- | --- | --- |
| `JWT_ACCESS_SECRET` | none | At least 32 characters |
| `JWT_REFRESH_SECRET` | none | At least 32 characters; use a distinct value |
| `ACCESS_TOKEN_TTL_MINUTES` | `15` | Access-token lifetime |
| `REFRESH_TOKEN_TTL_DAYS` | `7` | Refresh-token lifetime |
| `BCRYPT_ROUNDS` | `12` | Allowed range: 10 to 14 |
| `SEAT_HOLD_TTL_SECONDS` | `300` | Selection hold lifetime, 30 to 3600 seconds |
| `CHECKOUT_HOLD_TTL_SECONDS` | `600` | Checkout hold extension, 300 to 1800 seconds |
| `RECONCILIATION_INTERVAL_MS` | `30000` | Booking reconciliation interval |
| `AUTH_RATE_LIMIT_WINDOW_MS` | `60000` | Authentication rate-limit window |
| `AUTH_RATE_LIMIT_MAX` | `10` | Authentication requests per window |
| `HOLD_RATE_LIMIT_WINDOW_MS` | `60000` | Hold rate-limit window |
| `HOLD_RATE_LIMIT_MAX` | `20` | Hold requests per user per window |

### Payment and ticket settings

| Variable | Default | Notes |
| --- | --- | --- |
| `QR_SIGNING_SECRET` | none | At least 32 characters; signs ticket QR payloads |
| `MOCK_PAYMENT_SECRET` | none | At least 32 characters; signs local mock payments |
| `RAZORPAY_MODE` | `auto` | `auto`, `mock`, or `test` |
| `RAZORPAY_KEY_ID` | empty | Required for Razorpay test mode; must start with `rzp_test_` |
| `RAZORPAY_KEY_SECRET` | empty | Required with the test key ID |
| `RAZORPAY_WEBHOOK_SECRET` | empty | Required for Razorpay test-mode webhooks |

`RAZORPAY_MODE=auto` selects Razorpay when test credentials are present and the mock adapter otherwise in development. Production requires test credentials and rejects mock mode, placeholder secrets, and live keys.

### Razorpay test-mode setup

1. Create or use a Razorpay account in test mode and generate a test Key ID and Key Secret.
2. Set `RAZORPAY_MODE=test`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET`.
3. Register the webhook URL `https://<your-public-host>/api/v1/webhooks/razorpay`.
4. Enable at least `payment.authorized`, `payment.captured`, and `payment.failed` events.
5. For local webhook testing, expose the API through an HTTPS tunnel and use that public URL in Razorpay.

The browser loads Razorpay Checkout only when a real test-mode order is opened. Mock mode never contacts Razorpay. The nginx configuration permits the Razorpay Checkout script, frames, and API connections required for test-mode checkout.

## API overview

All application routes are under `/api/v1` except the health probes. Successful responses use a `{ "data": ... }` envelope. Errors use `{ "error": { "code", "message", "details", "requestId" } }`.

| Route group | Purpose |
| --- | --- |
| `GET /health`, `/health/live`, `/health/ready` | Process, PostgreSQL, and Redis health |
| `/api/v1/auth` | Register, login, refresh, logout, current user |
| `/api/v1/events` | Published event discovery, detail, seat map, seat holds |
| `/api/v1/holds` | Owner-only hold lookup and release |
| `/api/v1/bookings` | Booking creation, history, and detail |
| `/api/v1/payments` | Payment verification and mock completion |
| `/api/v1/tickets` | Ticket retrieval, verification, and redemption |
| `/api/v1/organizer` | Organizer dashboard, event management, analytics |
| `/api/v1/admin` | Users, moderation, bookings, payment reviews, audit |
| `POST /api/v1/webhooks/razorpay` | Signed Razorpay webhook receiver |

## Testing and verification

The server test suite uses a real PostgreSQL database and Redis database 15. It applies migrations to `eventsync_test` before running and executes serially because the tests share database state.

```bash
npm test
```

The suite covers authentication and refresh-token rotation, role-based access, event lifecycle and publishing rules, public discovery, seat maps, atomic holds, hold expiry, concurrent seat contention, Socket.IO availability events, booking idempotency, payment verification, webhook replay and deduplication, ticket issuance and redemption, reconciliation, organizer analytics, admin operations, payment review/refunds, and production configuration guardrails.

### Quality gates

```bash
npm run typecheck
npm run lint
npm run format:check
npm test
npm run build
npm audit --audit-level=high
```

The GitHub Actions workflow runs type checking, linting, tests, the production build, and the dependency audit against PostgreSQL and Redis service containers.

### Live smoke check

Start the API and seed the development database first, then run:

```bash
npm run smoke
```

In mock mode, the smoke check logs in with the seeded accounts and exercises health, discovery, seat maps, a simultaneous hold race, checkout and payment verification, ticket retrieval, admin overview, and organizer dashboard. It creates real records in the target database and should not be run against a shared or production environment.

When the API is running in Razorpay test mode, the script stops before the browser-based checkout, cancels the pending booking through the audited admin path, and reports that the checkout step was skipped.

### Load and contention check

```bash
npm run load:check
```

This runs anonymous read traffic against discovery and seat maps, then attempts to hold the same seat from two accounts simultaneously. It reports throughput, error rate, latency percentiles, and whether exactly one hold succeeded.

Configuration is available through `LOAD_API_URL`, `LOAD_CONCURRENCY`, `LOAD_DURATION_SECONDS`, `LOAD_RACE_ATTEMPTS`, and optional account overrides.

## Production deployment

The repository includes production-oriented container assets but does not include a hosted environment or TLS termination.

1. Create the production environment file:

   ```bash
   cp docker/.env.production.example docker/.env.production
   ```

2. Replace every `REPLACE_ME` value, set `CLIENT_ORIGIN` to the public HTTPS origin, and provide Razorpay test credentials and a webhook secret.

3. Build and start the stack:

   ```bash
   docker compose --env-file docker/.env.production -f docker-compose.prod.yml up -d --build
   ```

The stack contains:

- `web`: nginx serving the SPA and proxying API, health, and WebSocket traffic. Published on `${WEB_PORT:-8080}`.
- `api`: the Express and Socket.IO server on the internal network.
- `migrate`: a one-shot Prisma migration job that must complete before the API starts.
- `postgres`: PostgreSQL with a persistent named volume.
- `redis`: Redis without persistence, because holds and rate limits are coordination state rather than durable truth.

The production API validates its configuration at startup. It refuses to boot with placeholder secrets, non-HTTPS or wildcard client origins, insecure cookies, mock payments, missing Razorpay test credentials, or live Razorpay keys.

TLS is not included in Compose. Place the web container behind an HTTPS reverse proxy or load balancer, forward WebSocket upgrades for `/socket.io/`, and keep the API and datastores off the public network. The web container already sets HSTS, but HSTS is only meaningful when the public site is served over HTTPS.

The API image does not include seed data, test files, or Prisma migration tooling. The migration image contains the schema and migrations but not the seed script.

## Security model

- Access tokens are short-lived JWTs held in memory by the client.
- Refresh tokens are delivered in an `HttpOnly`, `SameSite=Lax` cookie scoped to `/api/v1/auth`, stored as SHA-256 hashes, and rotated on every refresh.
- Reuse of a rotated refresh token revokes the token family.
- Passwords are hashed with bcrypt. Unknown-email login attempts perform a dummy bcrypt comparison to reduce timing-based account enumeration.
- Admin routes re-read the current database role, so a demoted administrator loses access immediately.
- Request bodies, params, and query strings are validated with shared Zod schemas.
- Seat prices and booking totals are calculated from database records, never trusted from the client.
- Payment verification checks the provider signature, order, payment status, amount, and currency.
- Razorpay webhooks are verified against the raw request body, deduplicated by event ID, and processed through the same confirmation path as browser verification.
- Seat allocation uniqueness in PostgreSQL is the final authority against double booking.
- QR ticket payloads are opaque, HMAC-signed, versioned, and contain no personal data.
- Ticket redemption uses a row lock so repeated scans cannot create a second entry.
- Privileged actions write append-only audit records with bounded metadata.
- Helmet and nginx apply defensive headers, including a restrictive Content Security Policy and HSTS.
- Production secrets and unsafe payment configurations are rejected at startup.

## Limitations

- **No live payments.** Razorpay integration is intentionally limited to test mode. Live keys are rejected, and the application does not support real settlement, live refunds, or production payment operations.
- **No hosted deployment or TLS.** The Compose stack is a single-host deployment reference. A production deployment must add HTTPS termination, operational monitoring, and backups.
- **Single API instance by default.** Seat-hold expiry and reconciliation run inside the API process. Horizontal scaling would require the Socket.IO Redis adapter, a shared worker strategy, and WebSocket-aware load balancing.
- **Redis is not durable.** Holds and rate limits are coordination state. A Redis outage makes seat maps and holds unavailable rather than risking inconsistent availability; PostgreSQL remains the booking authority.
- **No email or notification flows.** There is no email verification, password reset, purchase confirmation email, or SMS integration.
- **No media upload pipeline.** Event cover images are external URLs.
- **INR-first product behavior.** The schema carries currency fields, but the seeded data, dashboard totals, and UI are oriented around INR.
- **Limited operational tooling.** The repository does not include metrics, tracing, alerting, automated backups, a CDN, a WAF, or autoscaling.
- **No automated browser checkout test.** The smoke script intentionally skips the Razorpay-hosted checkout because it requires a browser and test credentials.
- **No formal accessibility or penetration-test report.** Accessibility and security controls are implemented and tested where noted, but no external audit is included.

## Documentation

- [Architecture and technical decisions](docs/ARCHITECTURE.md)
- [Local environment template](server/.env.example)
- [Production environment template](docker/.env.production.example)
- [CI workflow](.github/workflows/ci.yml)
