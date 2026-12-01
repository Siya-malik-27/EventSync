# EventSync

EventSync is a full-stack event discovery and reserved-seat booking platform built with TypeScript. Customers discover published events, choose exact seats from a live seat map, hold them while checking out, complete a test-mode payment, and receive signed QR tickets. Organizers create and publish events, manage seat sections, monitor sales, and verify tickets at the door. Administrators moderate events, manage roles, inspect bookings, and resolve payment exceptions through an audited refund workflow.

The implementation is built around a small set of guarantees: seats cannot be double-booked, prices are always calculated on the server, multi-seat holds are all-or-nothing, and a captured payment cannot produce a ticket unless it can be tied to a valid booking.

**Live application:** <https://eventsync-tan.vercel.app/>

The deployed stack runs the React single-page application on Vercel, the API on Render, PostgreSQL on Neon, a managed Redis instance for seat holds and rate limits, and Razorpay in test mode.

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
- Vercel-hosted SPA with an API proxy, a Render web service, Neon PostgreSQL, managed Redis, and a readiness-gated deployment.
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
| Delivery | Vercel, Render, Neon, managed Redis, GitHub Actions |

## Architecture

EventSync is a TypeScript modular monolith organized as an npm workspace:

```text
client/   React single-page application
server/   Express API, Socket.IO, Prisma schema, migrations, and tests
shared/   Shared Zod schemas and TypeScript contracts
scripts/  Live smoke and load/contention checks
docker/   Local PostgreSQL initialization for development
```

In production, Vercel serves the built SPA and proxies `/api/*` requests to the Render API; the browser connects Socket.IO directly to Render. The API uses Neon PostgreSQL for durable state and managed Redis for seat holds and rate limits. Razorpay test-mode orders, payments, webhooks, and refunds are handled through the provider API.

```text
Browser
  |
  |  HTTPS
  v
Vercel (React SPA, static assets, /api proxy)
  |-- /api/*  --> Render web service (Express API)
  |-- SPA routes --> index.html
                         |
                         |-- Neon PostgreSQL (durable source of truth)
                         |-- Managed Redis (holds, rate limits)
                         |-- Razorpay test API and webhooks

Browser <---- Socket.IO (direct) ----> Render web service
```

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the data model, seat-hold lifecycle, payment state machine, concurrency controls, security model, and scaling limits.

## Local setup

### Prerequisites

- Node.js 22 or newer. CI and the production services use Node 24.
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

The complete local template is [server/.env.example](server/.env.example). Production values are stored in Render and Vercel environment variables; they are never committed to the repository.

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

The browser loads Razorpay Checkout only when a real test-mode order is opened. Mock mode never contacts Razorpay.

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

EventSync runs on managed platforms with the following split:

| Component | Platform | Responsibility |
| --- | --- | --- |
| Web application | Vercel | Builds and serves the React SPA, proxies `/api/*` to Render, and rewrites SPA routes to `index.html` |
| API | Render | Runs the Express API and Socket.IO server, applies migrations during the build, and exposes health checks |
| Database | Neon PostgreSQL | Durable storage for users, events, bookings, payments, tickets, and audit records |
| Coordination | Managed Redis | Seat holds, rate limits, and short-lived coordination state |
| Payments | Razorpay test mode | Test orders, payment verification, webhooks, and refunds |

Production endpoints:

- Web application: <https://eventsync-tan.vercel.app/>
- API: <https://eventsync-api-fo70.onrender.com>
- Readiness: <https://eventsync-api-fo70.onrender.com/health/ready>

### Vercel configuration

`vercel.json` installs the npm workspace, builds the client, and publishes `client/dist`. Requests under `/api/*` are proxied to the Render service using the `RENDER_API_URL` environment variable. All other routes fall back to `index.html` for client-side routing.

| Variable | Purpose |
| --- | --- |
| `RENDER_API_URL` | Render service origin used by the `/api` proxy; no trailing slash |
| `VITE_API_BASE_URL` | Browser API base path; defaults to `/api/v1` |
| `VITE_SOCKET_URL` | Render service origin used for the direct Socket.IO connection |

`RENDER_API_URL` must be set in the Vercel project. `VITE_SOCKET_URL` must be set before the production build so the browser connects Socket.IO directly to Render; `VITE_API_BASE_URL` only needs to be set when overriding the `/api/v1` default.

### Render configuration

`render.yaml` defines a single Node web service with the following commands:

```bash
# Build
npm ci --include=dev && npm run db:generate -w server && npm run build -w server && npm run db:deploy -w server

# Start
npm run start -w server
```

The service uses Node 24, the free plan, one instance, and `/health/ready` as its health check. The build installs workspace dependencies, generates the Prisma client, compiles the API, and applies pending database migrations. A failed build or migration leaves the currently running instance in place.

Configure these variables in the Render dashboard:

| Variable | Notes |
| --- | --- |
| `NODE_ENV` | `production` |
| `DATABASE_URL` | Direct Neon PostgreSQL connection string used by the API and migrations |
| `REDIS_URL` | Managed Redis connection string |
| `CLIENT_ORIGIN` | `https://eventsync-tan.vercel.app` |
| `COOKIE_SECURE` | `true` |
| `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` | Distinct random secrets of at least 32 characters |
| `QR_SIGNING_SECRET` | Random secret of at least 32 characters |
| `MOCK_PAYMENT_SECRET` | Required by configuration validation; the mock gateway is rejected in production |
| `RAZORPAY_MODE` | `test` |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` | Razorpay test credentials; live keys are rejected |
| `RAZORPAY_WEBHOOK_SECRET` | Secret configured for the Razorpay test webhook |

The API rejects placeholder secrets, insecure cookies, non-HTTPS origins, mock payments, missing Razorpay test credentials, and live Razorpay keys in production.

### Database migrations

Production migrations run as the final Render build step through `npm run db:deploy -w server`, which executes `prisma migrate deploy` against `DATABASE_URL`. The free plan does not support pre-deploy commands, so migration and build share the same step: if a migration fails, the build fails and the previous instance continues serving traffic.

Use the direct Neon connection string rather than a pooled connection for `DATABASE_URL`, because Prisma migrations require a direct session.

To add a migration:

1. Update `server/prisma/schema.prisma`.
2. Run `npm run db:migrate -w server` locally and provide a descriptive migration name.
3. Commit the schema change and the generated migration folder.
4. Push to `main`; Render applies the migration before the new API instance passes its health check.

Migration folders are immutable once applied. Do not edit an applied migration, and never run `npm run db:reset` against production.

### Production seeding

`server/prisma/seed-production.ts` creates the initial production accounts, events, sections, and seats. It is create-only and idempotent:

- Accounts are matched by email; existing accounts are skipped.
- Events are matched by fixed ID and by title; existing events are skipped.
- Existing users, events, sections, and seats are never updated or deleted.
- An existing account with a different role causes the script to stop rather than modify it.
- A second run creates nothing and reports every record as skipped.

The seed is a one-time operational step and is not part of the Render build or deployment.

1. Create a private environment file outside the repository. It must set:

   | Variable | Value |
   | --- | --- |
   | `SEED_TARGET` | `production` |
   | `SEED_CONFIRM` | `eventsync-production-seed` |
   | `PROD_DATABASE_URL` | Direct production PostgreSQL connection string |
   | `NODE_ENV` | `production` |
   | `BCRYPT_ROUNDS` | `12` |
   | `SEED_*_EMAIL`, `SEED_*_PASSWORD` | Optional account overrides; missing passwords are generated |

2. Point `SEED_ENV_FILE` at that private file and run the script from the repository root:

   ```powershell
   $env:SEED_ENV_FILE = "C:\secure\eventsync-prod-seed.env"
   npm run db:seed:production -w server
   ```

   ```bash
   SEED_ENV_FILE=/secure/eventsync-prod-seed.env npm run db:seed:production -w server
   ```

3. If passwords were generated, store them in a password manager and delete the credentials file the script reports. Passwords are never printed to the console or written inside the repository.

`SEED_ENV_FILE` and `SEED_CREDENTIALS_FILE` must resolve outside the repository. The script refuses to run against a local database unless `SEED_ALLOW_LOCAL=true` is set with a non-production `NODE_ENV`. The production database is already initialized; rerunning the seed is unnecessary unless rebuilding a new environment.

### Post-deployment verification

```bash
curl -fsS https://eventsync-api-fo70.onrender.com/health/ready
curl -fsS "https://eventsync-api-fo70.onrender.com/api/v1/events?limit=1"
```

Open <https://eventsync-tan.vercel.app/> and confirm that event discovery, seat maps, authentication, and the Socket.IO connection work against the deployed API.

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
- TLS is terminated by Vercel and Render, and Helmet applies defensive headers to API responses.
- Production secrets and unsafe payment configurations are rejected at startup.

## Limitations

- **No live payments.** Razorpay integration is intentionally limited to test mode. Live keys are rejected, and the application does not support real settlement, live refunds, or production payment operations.
- **Free-tier availability.** The Render service runs on a free instance that can spin down after inactivity, so the first request after an idle period may be slow. The deployment has no high-availability guarantee.
- **Single API instance.** Seat-hold expiry and reconciliation run inside the API process. Horizontal scaling would require the Socket.IO Redis adapter, a shared worker strategy, and WebSocket-aware load balancing.
- **Redis is not durable.** Holds and rate limits are coordination state. A Redis outage makes seat maps and holds unavailable rather than risking inconsistent availability; PostgreSQL remains the booking authority.
- **No email or notification flows.** There is no email verification, password reset, purchase confirmation email, or SMS integration.
- **No media upload pipeline.** Event cover images are external URLs.
- **INR-first product behavior.** The schema carries currency fields, but the seeded data, dashboard totals, and UI are oriented around INR.
- **Limited operational tooling.** The repository does not configure metrics, tracing, alerting, automated backups, restore tests, a custom WAF, or autoscaling. Neon and Render platform defaults apply.
- **No automated browser checkout test.** The smoke script intentionally skips the Razorpay-hosted checkout because it requires a browser and test credentials.
- **No formal accessibility or penetration-test report.** Accessibility and security controls are implemented and tested where noted, but no external audit is included.

## Documentation

- [Architecture and technical decisions](docs/ARCHITECTURE.md)
- [Local environment template](server/.env.example)
- [Render service configuration](render.yaml)
- [Vercel routing and build configuration](vercel.json)
- [Production seed script](server/prisma/seed-production.ts)
- [CI workflow](.github/workflows/ci.yml)
