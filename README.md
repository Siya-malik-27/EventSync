# EventSync — Event Booking & Real-Time Seat Management

> **Status: M1–M5 implemented and verified locally (19–25 November 2026).** Foundation, authentication, RBAC, organizer event management, public discovery, live seat maps, Redis-backed seat holds, Socket.IO availability updates, server-verified test payments, confirmed bookings, signed QR tickets, organizer dashboards, audited admin workflows, payment-review refunds, security hardening, CI, smoke/load checks, and production container assets exist. A frontend-only redesign followed on 26–28 November 2026 (light-first ink/chartreuse system, persistent dark mode, responsive customer/organizer/admin surfaces). Real Razorpay test-mode checkout and refunds are implemented but were **not exercised without user-supplied `rzp_test_...` keys**; the local mock adapter was used.

EventSync is a full-stack event discovery and seat-booking application designed to demonstrate **concurrency control, transactional data integrity, real-time availability, payment lifecycle engineering, and audited operations**.

Customers can discover published events, pick exact seats, hold them for five minutes, extend the hold through checkout, and pay in **Razorpay test mode** (or a local mock gateway). Confirmed bookings issue signed QR tickets that organizers verify and redeem once. Organizers can create events, shape seat sections, publish inventory, and inspect only their own bookings, sell-through, and test-mode revenue. Admins get role management, event moderation, booking inspection/cancellation, and a payment-review queue whose closure depends on provider truth, not manual claims.

## Current implementation (M1–M5)

- TypeScript npm workspace: `client`, `server`, `shared`.
- PostgreSQL 16 + Redis 7 via Docker Compose.
- Full Prisma schema and initial migration.
- Email/password auth with bcrypt.
- Short-lived JWT access token; rotating httpOnly refresh token; reuse detection.
- Role-based access control and an admin-only user list.
- Zod validation, structured errors, request IDs, Redis-backed auth rate limits.
- Health/readiness endpoints.
- Light-first, fully responsive app shell with a near-black and electric-chartreuse palette, Plus Jakarta Sans and Inter typography, a persistent light/dark theme, and mobile navigation.
- Organizer desk: create drafts, edit metadata, list own events, unpublish, and archive.
- Seat sections with generated row/seat labels, price tiers, a 1,000-seat cap, and layout/pricing frozen after publish.
- Publish checklist and server validation; ownership-scoped organizer APIs; non-published events return `404` publicly.
- Public discovery with search, category/city/date filters, cursor pagination, and a photography-led detail page with sections and pricing.
- Public seat map combining durable `SeatAllocation` rows with live Redis hold state; availability fails closed with `503`.
- Atomic Redis Lua holds that check every requested seat before writing, so multi-seat holds are all-or-nothing.
- Owner-checked release inside Lua; wrong owners receive `403`, while missing or expired holds return an idempotent `204`.
- Configurable five-minute TTL (`SEAT_HOLD_TTL_SECONDS`, 30–3600 seconds), per-user hold rate limiting, and an expiry worker that runs every second.
- Socket.IO event rooms with versioned `seats:held`, `seats:released`, and `availability:refresh` payloads; no user identity is sent to clients.
- Accessible seat-selection page with section tabs, keyboard-focusable seats, non-color-only states, a countdown, sessionStorage hold restore, mobile sticky actions, and offline/reconnect handling.
- Checkout extends the hold and the pending booking window to ten minutes (`CHECKOUT_HOLD_TTL_SECONDS`, default 600 seconds).
- Pending bookings are created from owner-verified holds with server-computed totals, a unique `holdId`, and optional idempotency key; duplicates return the existing booking.
- One payment order per booking is enforced by a unique `Payment.bookingId`; retries reuse the provider order.
- Razorpay Standard Checkout integration for real `rzp_test_...` orders, plus a local mock gateway when no keys are configured.
- Server-side payment verification checks HMAC signature, provider payment status, order, amount, and currency before confirmation.
- Confirmation locks the booking row and inserts sorted `SeatAllocation` rows in one transaction; the unique seat constraint remains the final no-double-booking authority.
- Confirmed bookings issue one signed, versioned, opaque QR ticket per seat; ticket pages expose the QR, seat, reference, and event details.
- Organizer/admin door desk verifies and redeems tickets with a row lock; repeated scans return already redeemed without creating a second entry.
- Raw-body Razorpay webhook verification, `WebhookEvent` deduplication, retry-safe processing, and the same confirmation service used by browser verification.
- Captured payments that cannot be safely confirmed become `PAYMENT_REVIEW` and `REFUND_REQUIRED`; no allocation or ticket is created.
- Reconciliation runs under a PostgreSQL advisory lock, expires stale bookings, releases holds, and flags captured-but-unconfirmed payments.
- Booking history (`/bookings`), booking detail (`/bookings/:id`), checkout (`/checkout/:bookingId`), ticket (`/tickets/:ticketId`), and organizer door desk (`/organizer/tickets`).
- Organizer dashboard (`/organizer`) and per-event analytics (`/organizer/events/:id/analytics`) computed from real PostgreSQL rows and scoped by `organizerId`; cross-organizer analytics return `404`.
- Admin overview (`/admin`), user/role management, event moderation, booking inspection and pending-booking cancellation, and a payment-review queue with recheck/refund/refund-verification screens.
- Append-only `AuditLog` for role changes, event moderation, booking cancellation, and every payment-review decision, with actor, action, entity, bounded metadata, IP, user agent, and timestamp.
- Payment review can close only from provider truth: a provider-confirmed non-captured payment becomes `FAILED` with a `CANCELLED` booking; a provider-verified processed refund becomes `REFUNDED` with a `CANCELLED` booking. There is no “mark refunded” action.
- Admin routes re-read the current database role (`requireCurrentRole('ADMIN')`) instead of trusting a stale JWT role.
- Security hardening: root `/health` dependency probe, constant-work login for unknown emails, 60/minute per-user payment verification/mock-capture limits, explicit production origins (no wildcard), Helmet/CSP headers, and production refusal of mock payments or live Razorpay keys.
- Deployment assets: multi-stage server and client Dockerfiles, nginx SPA/API/socket proxy with security headers, production Compose with PostgreSQL, Redis, one-shot migrations, and API/web healthchecks, plus a GitHub Actions verification workflow.
- Repeatable `npm run smoke` live API check and `npm run load:check` read/contention benchmark.
- Clean dependency install reports **0 vulnerabilities**; `npm audit` is clean.
- Seeded 8 published events, 1 draft, and 612 seats; seeded events use `maxSeatsPerOrder=4` while the event-configurable maximum stays 6.
- Integration tests against real PostgreSQL and Redis, including 50 simultaneous attempts on one seat.
- `SeatAllocation.seatId` is `UNIQUE`; direct duplicate allocation is rejected by the database.

## Deployment and known limitations

Production assets are present and container validation is documented below. The intended deployment is one web container (nginx), one API container, PostgreSQL, and Redis on a private Compose network, with migrations run by a one-shot job before the API starts.

```bash
cp docker/.env.production.example docker/.env.production
# Replace every REPLACE_ME value and set CLIENT_ORIGIN to the real HTTPS origin.
docker compose --env-file docker/.env.production -f docker-compose.prod.yml up -d --build
```

Known limitations, stated deliberately:

- Real Razorpay test-mode checkout, webhooks, and refunds remain **unverified** until `rzp_test_...` Key ID, Key Secret, and webhook secret are supplied. The mock adapter was exercised end to end.
- No public hosting deployment was performed; production containers were validated locally.
- Mobile layouts are implemented but were not separately screenshot-verified because the in-app browser could not resize below its desktop viewport.
- `npm ls` reports invalid forced versions from the root `overrides` (`deepmerge-ts`, `effect`). This is expected; Prisma validate/generate, install, audit, tests, and builds pass.
- Seat-hold expiry and refund reconciliation remain single-region background jobs; horizontal API scaling would need the Socket.IO Redis adapter and a shared job strategy.

## Tech stack

| Layer | Technologies |
|---|---|
| Language | TypeScript |
| Frontend | React, Vite, Tailwind CSS, React Router, React Hook Form, Zod |
| API | Node.js, Express, Socket.IO |
| Persistence | PostgreSQL, Prisma ORM |
| Temporary holds | Redis, ioredis, Lua |
| Security | JWT, bcrypt, Zod, rate limiting, Helmet, CORS |
| Checkout & tickets | Razorpay Standard Checkout (test mode), mock gateway, `qrcode.react` |
| Tests | Vitest, Supertest, real PostgreSQL and Redis |

## Requirements

- Node.js 22+
- Docker Desktop (PostgreSQL and Redis)

## Quick start

```bash
npm install
npm run db:up
npm run db:migrate
npm run db:seed
npm run dev
```

Open:

- Client: http://localhost:5173
- API health: http://localhost:4000/health/ready

PostgreSQL is exposed on **port 5433** to avoid clashing with a local installation. Redis is on `6379`.

### Environment

Copy the examples if you need to recreate local files:

```bash
cp server/.env.example server/.env
cp client/.env.example client/.env
```

The committed `.env.test` points at the `eventsync_test` database, which the Docker init script creates. No real secrets belong in Git.

Seat-hold and checkout settings are optional. Selection holds default to five minutes; checkout extends them to ten minutes. Hold creation defaults to 20 requests per minute per user:

```bash
SEAT_HOLD_TTL_SECONDS=300
CHECKOUT_HOLD_TTL_SECONDS=600
HOLD_RATE_LIMIT_WINDOW_MS=60000
HOLD_RATE_LIMIT_MAX=20
```

Payment mode is controlled per environment:

```bash
RAZORPAY_MODE=mock            # local default; uses the deterministic mock adapter
# RAZORPAY_MODE=test          # real Razorpay test mode
RAZORPAY_KEY_ID=
RAZORPAY_KEY_SECRET=
RAZORPAY_WEBHOOK_SECRET=
QR_SIGNING_SECRET=
MOCK_PAYMENT_SECRET=
```

Production refuses live keys and the mock adapter. Real test-mode checkout needs a `rzp_test_...` Key ID, Key Secret, and webhook secret supplied locally; without them the app stays on the mock gateway and the real path remains unverified.

## Demo accounts

| Role | Email | Password |
|---|---|---|
| Customer | `customer@eventsync.dev` | `Customer@1234` |
| Organizer | `organizer@eventsync.dev` | `Organizer@1234` |
| Admin | `admin@eventsync.dev` | `Admin@1234` |

Organizer and admin roles are seeded only for local demonstration. Public registration always creates a customer.

## Useful commands

| Command | Purpose |
|---|---|
| `npm run dev` | API + client together |
| `npm run build` | Build client and server |
| `npm run typecheck` | Typecheck all workspaces |
| `npm run lint` | ESLint |
| `npm test` | Migrate test DB and run API integration tests |
| `npm run smoke` | 9-step live API E2E check against a running API |
| `npm run load:check` | Read load and same-seat contention benchmark |
| `npm audit` | Dependency vulnerability audit |
| `npm run db:up` / `db:down` | Start/stop PostgreSQL and Redis |
| `npm run db:migrate` | Apply development migrations |
| `npm run db:seed` | Seed demo accounts, 8 published events, 1 draft, and 612 seats |
| `npm run db:reset` | Reset the development database |

## Implemented API (M1–M5)

| Method | Route | Purpose |
|---|---|---|
| GET | `/health` | Combined process, PostgreSQL, and Redis probe (`200`/`503`) |
| GET | `/health/live` | Process liveness |
| GET | `/health/ready` | PostgreSQL and Redis readiness |
| POST | `/api/v1/auth/register` | Customer registration |
| POST | `/api/v1/auth/login` | Login |
| POST | `/api/v1/auth/refresh` | Rotate refresh token |
| POST | `/api/v1/auth/logout` | Revoke current refresh token |
| GET | `/api/v1/auth/me` | Current user |
| GET | `/api/v1/admin/users` | Admin-only user list |
| GET | `/api/v1/events` | Public published-event discovery with filters and cursor pagination |
| GET | `/api/v1/events/:id` | Public event detail with sections and pricing |
| GET | `/api/v1/events/:id/seats` | Public seat map; optional auth adds `heldByMe` |
| POST | `/api/v1/events/:id/holds` | Authenticated atomic seat hold |
| GET | `/api/v1/holds/:id` | Owner-only hold lookup |
| DELETE | `/api/v1/holds/:id` | Owner-only idempotent hold release |
| GET | `/api/v1/organizer/events` | Organizer's own events |
| POST | `/api/v1/organizer/events` | Create a draft event |
| GET | `/api/v1/organizer/events/:id` | Organizer's own event with sections |
| PATCH | `/api/v1/organizer/events/:id` | Update metadata on an owned event |
| POST | `/api/v1/organizer/events/:id/publish` | Validate and publish |
| POST | `/api/v1/organizer/events/:id/unpublish` | Hide a published event |
| POST | `/api/v1/organizer/events/:id/archive` | Non-destructive archive |
| POST | `/api/v1/organizer/events/:id/sections` | Add a seat section and generate seats |
| PATCH | `/api/v1/organizer/events/:id/sections/:sectionId` | Update a section while draft |
| DELETE | `/api/v1/organizer/events/:id/sections/:sectionId` | Remove a section while draft |
| POST | `/api/v1/bookings` | Create or resume a pending booking from a valid hold |
| GET | `/api/v1/bookings/me` | Customer's booking history |
| GET | `/api/v1/bookings/:id` | Owner-only booking detail and tickets |
| POST | `/api/v1/payments/verify` | Verify a gateway payment and confirm the booking |
| POST | `/api/v1/payments/mock/complete` | Local mock capture or failure (mock mode only) |
| POST | `/api/v1/webhooks/razorpay` | Raw-body signed webhook with deduplication |
| GET | `/api/v1/tickets/:id` | Buyer or owning organizer ticket with signed QR |
| POST | `/api/v1/tickets/verify` | Organizer/admin check or one-time redemption |
| GET | `/api/v1/organizer/dashboard` | Own events, bookings, tickets, sell-through, test-mode revenue |
| GET | `/api/v1/organizer/events/:id/analytics` | Own event section/revenue/attendee analytics |
| GET | `/api/v1/admin/overview` | Real totals, payment state, and recent audit trail |
| GET | `/api/v1/admin/users` | Paginated user list |
| PATCH | `/api/v1/admin/users/:id/role` | Change role; revokes sessions; audited |
| GET | `/api/v1/admin/events` | All events with moderation state |
| POST | `/api/v1/admin/events/:id/moderate` | Unpublish/restore moderation; audited |
| GET | `/api/v1/admin/bookings` | Booking search/list |
| GET | `/api/v1/admin/bookings/:id` | Booking detail plus audit history |
| POST | `/api/v1/admin/bookings/:id/cancel` | Cancel a pending/review booking; audited |
| GET | `/api/v1/admin/payment-reviews` | Open/resolved payment reviews |
| GET | `/api/v1/admin/payment-reviews/:paymentId` | Review detail and provider state |
| POST | `/api/v1/admin/payment-reviews/:paymentId/recheck` | Re-read provider truth and close safe non-captured reviews |
| POST | `/api/v1/admin/payment-reviews/:paymentId/refund` | Create a provider refund; audited |
| POST | `/api/v1/admin/payment-reviews/:paymentId/refund/verify` | Verify a processed provider refund, then close review and cancel booking |

## Security notes

- Access tokens live in memory on the client, not localStorage.
- Refresh tokens are httpOnly, rotated on every refresh, and stored only as SHA-256 hashes.
- Reusing a rotated refresh token revokes the token family.
- Passwords are hashed with bcrypt.
- Login responses do not reveal whether the email exists.
- Request bodies are validated with shared Zod schemas.
- Errors include a request ID for debugging without exposing internals.
- Redis auth rate limiting fails open; the critical seat-map and hold paths fail closed with `503`.
- Hold creation is rate limited per user; a Redis limiter failure also fails closed.
- Socket payloads contain seat IDs, expiry, and an event version only, never user identity.
- Payment success callbacks and frontend prices are never trusted; signature, provider payment, amount, and currency are checked server-side.
- Webhooks use the raw request body and a separate secret; `WebhookEvent` uniqueness makes replay safe.
- QR payloads are HMAC-signed, versioned, opaque, and contain no PII or database secrets.
- Ticket access is restricted to the buyer, the owning organizer, or an admin.
- A captured payment that cannot be confirmed safely becomes `PAYMENT_REVIEW` with `REFUND_REQUIRED`; no ticket is fabricated.
- Admin authorization re-reads the current database role on every request, so a demoted admin cannot keep using an old access token.
- Login performs a dummy bcrypt comparison for unknown emails to reduce account-enumeration timing differences.
- Payment verification and mock capture are rate limited to 60 requests per minute per user.
- Production rejects wildcard `CLIENT_ORIGIN`, mock payments, live Razorpay keys, and example signing secrets at boot.
- Admin role changes, moderation, cancellations, and review/refund decisions are append-only audit entries.
- Refund closure is allowed only after the provider reports the payment captured and the refund processed with matching payment, amount, and currency; a manual “mark refunded” path does not exist.
- nginx serves a strict CSP, HSTS, nosniff, frame, referrer, and permissions policy, and proxies only `/api`, `/health`, and `/socket.io` to the API.

## UI direction

A light-first, editorial event marketplace built on a warm sand canvas, white surfaces, warm near-black ink, near-black **action** buttons (`#17150f`, hover `#2b261c`), and an electric-chartreuse **volt** accent (`#d4f000`). Deep photographic panels use a fixed **night** tone (`#12100d`), and status colors are reserved for success, warning, and danger. In dark mode the action role inverts to chartreuse with near-black text. Event photography leads every customer surface; typography is Plus Jakarta Sans for display and Inter for body/UI. The same custom-property tokens drive a persistent dark theme, toggled from the header and stored under `eventsync-theme`.

Organizer and admin tools use structured, sticky sidebars with KPI cards, real charts, and searchable tables rather than a separate "paper" theme. Status is communicated with text plus color, focus rings are visible, and every page is checked at 375px, 768px, and 1440px. Route-level lazy loading and Vite manual chunks keep the customer entry path lean.

Avoid generic blue/purple gradients, glassmorphism, templated SaaS dashboards, decorative serif fonts, and centered template heroes.

## Testing

```bash
npm test
```

The suite uses the real `eventsync_test` PostgreSQL database and Redis database 15. It covers:

- health and readiness
- registration, duplicate email, validation
- login and generic credential errors
- current-user auth
- refresh rotation and reuse detection
- logout
- rate limiting
- role-based access
- database allocation and seat-identity uniqueness
- public discovery: published-only visibility, search, category/city/date filters, cursor pagination, detail lookup
- organizer ownership and customer/other-organizer denial
- draft creation, metadata updates, and organizer event listing
- seat-section generation, seat identity, 1,000-seat limit, and frozen layout after publish
- publish checklist validation, unpublish/archive, and public `404` for hidden events
- public seat maps, grouped rows, booked-seat mapping, and Redis-down `503`
- atomic multi-seat holds, owner-only release, idempotent release, and durable-allocation conflicts
- 50 simultaneous attempts on one seat and overlapping multi-seat requests
- hold expiry sweeping, hold rate limiting, and fail-closed limiter/Redis handling
- Socket.IO event-room isolation, expiry broadcasts, and rejoin snapshot refresh
- booking creation from valid holds, duplicate/idempotent booking requests, and expired-hold rejection
- payment signature tampering, amount/currency mismatch, retry, failure, and captured-payment review
- transactional confirmation, sorted seat allocations, parallel confirmation, and late-payment safety
- raw-body Razorpay webhooks, deduplication, replay, retry recovery, and mismatch review
- QR ticket access, tamper rejection, reissue versioning, organizer verification, and idempotent redemption
- reconciliation under an advisory lock, stale booking expiry, hold release, and payment-review flagging
- organizer dashboard/analytics ownership, real revenue/sell-through/attendee aggregation, and cross-organizer `404`
- admin overview totals, user role changes with session revocation, event moderation, booking cancellation, and audit entries
- payment-review recheck, provider refund initiation, processed-refund verification, mismatch rejection, and closure only from provider truth
- security hardening: root health probe, defensive headers/CSP, CORS allowlist, structured unknown-route/JSON errors, and production origin policy

### Frontend redesign results (26–28 Nov 2026)

The redesign was frontend-only; APIs, database models, authentication, Redis holds, payments, and QR logic were unchanged. The palette was revised from the earlier ember/sun system to near-black actions with an electric-chartreuse accent, including a full light/dark inversion pass.

| Check | Result |
|---|---|
| Responsive sweep | 80 viewport/full-page captures across 25 routes at 375/768/1440 in light mode, plus key dark pages; 0 console errors or uncaught exceptions |
| Seat map | Venue-style stage with stacked section blocks, lime/sand/slate section seats, and a live availability donut; all 12 seats per row visible at 1440 and 768; no horizontal overflow at 375/768/1440; selecting "Row A, seat 7" updated the summary and open count |
| Discovery filters | `/events?city=Bengaluru&category=Live%20Music` preserved the query string and active-filter UI |
| Door desk | A real signed ticket was checked without redeeming it: `valid-not-redeemed`, `inspectionOnly: true`; the ticket stayed `VALID` |
| Checkout | Mobile order is summary → amount due/payment → explainer; the Razorpay modal uses the near-black brand `#17150f` |
| Theme | Persistent toggle stored as `eventsync-theme` with a pre-paint script; computed styles confirm near-black actions in light mode and chartreuse actions with near-black text in dark mode |
| Palette audit | No `ember-*` or `sun-*` references remain in `client/src`; fixed `night` panels stay dark in both themes |
| Code gates | `npm run typecheck` and `npm run lint` passed; production build passed for client and server; 18 files / 92 tests passed; `npm audit` reported 0 vulnerabilities; live smoke passed 9/9 |

The sweep used headless Chrome because the in-app browser could not resize below roughly 1112px. Screenshots remain in the local verification harness and are not committed. Real Razorpay test-mode checkout and refunds are still **not verified** without `rzp_test_...` keys.

### Verified M5 results (25 Nov 2026)

| Check | Result |
|---|---|
| Migration | `20261121180000_m5_dashboard_admin_audit` applied: `PaymentStatus.REFUNDED`, refund/review fields, and `AuditLog` |
| Tests | 18 files, 92 tests passed (115.23s) — 9 new M5 tests against real PostgreSQL and Redis |
| Typecheck | Passed for `shared`, `server`, and `client` |
| Lint | 0 errors, 0 warnings |
| Build | Client and server builds passed; route-level lazy loading and manual vendor chunks applied |
| Dependency audit | Clean install of 470 packages; `npm audit` reported **0 vulnerabilities** |
| Organizer dashboard | Real captured revenue ₹2,500, 2 seats, 1 booking, 1/2 redeemed; only the organizer's own event data |
| Organizer analytics | Real section/bookings/attendees data; cross-organizer access returned `404` |
| Admin overview | Real totals and audit trail; after the demo actions: captured ₹3,750, refunded ₹1,250, confirmed 2, cancelled 2, open reviews 0 |
| Role change | `CUSTOMER → ORGANIZER → CUSTOMER`; sessions revoked on change; both actions audited |
| Event moderation | `UNPUBLISHED → RESTORED`; audited |
| Payment review | Recheck → refund initiated → refund verified; payment `REFUNDED`, booking `CANCELLED`, review resolved, audit complete |
| Booking cancellation | Admin cancelled pending booking `ES-261125-9E1F839D`; seats released; audited |
| Smoke check | 9/9 live API checks passed: health, login, discovery/seat map, 1-winner/7-conflict race, mock checkout+verify, valid ticket, admin overview, organizer dashboard |
| Load check | 2,105 requests in 10s at 20 concurrency: 210.5 req/s, 0 errors, p50 92.9ms, p95 154.5ms, p99 177.4ms |
| Seat contention | 12 simultaneous attempts on one seat: 1 winner, 11 conflicts; the winning hold was released |
| Production containers | Multi-stage images, one-shot migrations, healthchecks, nginx SPA/proxy, and production Compose validated locally |
| Real Razorpay | **Not exercised** without `rzp_test_...` keys; mock adapter used for checkout and refund verification |

The M5 browser run used the seeded customer, organizer, and admin accounts at a desktop viewport. Admin screens render uppercase status text by design. No screenshots were attached to that run, and mobile was not separately screenshot-verified then; the 26 Nov redesign sweep above covers mobile and dark mode.

### Verified M4 results (21 Nov 2026)

| Check | Result |
|---|---|
| Migration | `20261120140000_m4_payment_booking_constraint` applied to development and test databases |
| Tests | 15 files, 83 tests passed (98.00s) — 29 new M4 tests against real PostgreSQL and Redis |
| Typecheck | Passed for `shared`, `server`, and `client` |
| Lint | 0 errors, 0 warnings |
| Build | Client and server builds passed |
| Hold → checkout | Two-seat hold extended to `10:00` at checkout; server total ₹2,500 for two ₹1,250 seats |
| Failure path | Mock failure showed a declined-payment message, issued no tickets, and kept the hold active |
| Success path | Retried mock capture, signature verified, booking `CONFIRMED`, two QR tickets issued |
| Booking UI | `/bookings` showed `CONFIRMED`, `2 QR tickets issued`, and ₹2,500; detail listed both valid tickets |
| Ticket UI | `/tickets/:id` rendered the signed QR, booking reference, event, seat, and printed test-mode label |
| Door desk | Organizer check returned “Ready to admit”; redeem returned “Come in.” with status `REDEEMED` |
| Replay | Repeating the same redeem returned “Already redeemed” and created no second entry |
| Tamper | Flipping one signature character returned `422 VALIDATION_ERROR` and “Do not admit” |
| Seat truth | After confirmation, the seat map showed A-1 and A-2 as `SOLD` |
| Real Razorpay | Implemented but **not exercised** without `rzp_test_...` keys; local mock adapter used instead |

The browser run used the seeded customer and organizer accounts at a desktop viewport. The in-app screenshot tool reported no visible tab, so checks used the live DOM and accessibility data; no screenshots are attached and mobile was not separately screenshot-verified.

### Verified M3 results (20 Nov 2026)

| Check | Result |
|---|---|
| Migration | No new migration required; Redis holds sit beside the existing seat/allocation schema |
| Tests | 10 files, 54 tests passed (65.33s) — 18 new M3 tests against real PostgreSQL and Redis |
| Concurrency | 50 simultaneous single-seat attempts produced exactly one hold; overlapping multi-seat requests left no partial holds |
| Typecheck | Passed for `shared`, `server`, and `client` |
| Lint | 0 errors, 0 warnings |
| Build | Client and server builds passed; Vite reported a >500 kB entry-chunk warning |
| Hold API | Two-seat hold returned `201`; reload restored the hold through `GET /holds/:id`; release returned `200` and cleared sessionStorage |
| Expiry | With `SEAT_HOLD_TTL_SECONDS=30`, the countdown reached zero, the notice appeared, the seat became available, and no release request was sent |
| Conflict | An organizer hold on a selected seat made the customer hold return `409`; the conflict seat was removed and the refreshed map disabled it |
| Realtime | Cross-client hold and release arrived without reload; the offline banner appeared when the API stopped and cleared after automatic reconnect |
| Auth return | Signed-out “Sign in to hold seats” redirected to `/login` with the seat page as the return path; login returned to the seat map |
| Seat cap | A fifth selection was blocked with the four-seat event limit |
| Responsive | Mobile layout and sticky action bar are implemented; the in-app browser could not resize below 1112×670, so mobile was not screenshot-verified |

The expiry check used the minimum supported 30-second TTL and then restored the default 300 seconds. The browser session also verified section switching, the stage/legend, live countdown, 4-seat cap messaging, full sessionStorage cleanup on expiry, keyboard focus/Tab order, and Space activation with a visible focus ring. Desktop checks used the live accessibility tree and DOM because the in-app screenshot tool reported no visible tab; no screenshots are attached.

### Verified M2 results (20 Nov 2026)

| Check | Result |
|---|---|
| `npm test` | 6 files, 36 tests passed (32.91s) against real PostgreSQL and Redis |
| `npm run typecheck` | Passed for `shared`, `server`, and `client` |
| `npm run lint` | Passed with 0 errors and 0 warnings |
| `npm run build` | Client and server builds passed |
| Seed | 8 published events, 1 draft, 612 seats; public API returned 8 events |
| Discovery UI | Search “laugh” → 1 result; Comedy → 2; Mumbai → 2; load-more reached all 8 |
| Organizer UI | Login → create draft → add 2×4 section → publish → public detail → unpublish → archive |
| Public visibility | Unpublished and archived events returned `404` and showed the closed-room page |

Live organizer flow: a temporary workshop draft was created through the UI, one “Floor” section with 8 seats at ₹500 was added, the publish checklist turned green, and the event appeared publicly with its title, section, and price. Unpublishing hid the public page; archiving then stopped organizer edits. The temporary event was deleted afterward, restoring the 8 published + 1 draft seed state.

Live customer UI smoke test: discovery rendered 8 published events, filters and load-more worked, and the detail page showed venue, time, description, sections, and pricing without exposing draft inventory. No tokens were stored in browser storage, and protected organizer pages required an organizer session.

### Verified M1 results (19 Nov 2026)

| Check | Result |
|---|---|
| `npm install` | 453 packages installed |
| `npm run db:migrate` | `20261119152851_init` applied to `eventsync` and `eventsync_test` |
| `npm run db:seed` | 3 demo accounts created |
| `npm test` | 2 files, 12 tests passed (13.48s) against real PostgreSQL and Redis |
| `npm run typecheck` | Passed for `shared`, `server`, and `client` |
| `npm run lint` | Passed with 0 errors and 0 warnings |
| `npm run build` | Client and server builds passed |

Live API smoke test: registration `201 CUSTOMER`; `/me` `200`; admin login `200`; admin user list `200`; customer on the admin route `403 FORBIDDEN`; refresh `200`; reused refresh token `401 REFRESH_TOKEN_REUSED`; logout `204`.

Live UI smoke test: landing page rendered with the fonts and theme in use at the time; hero image loaded; no horizontal overflow at the tested desktop viewport. Customer login reached `/account`; reload restored the session through the refresh cookie; no tokens appeared in `localStorage` or `sessionStorage`; the refresh cookie was not visible to JavaScript. Logout landed on `/` and stayed logged out after reload.

UI checks for M1–M4 were manual at a desktop viewport. Mobile layouts are implemented but were not separately screenshot-verified in these runs. The M4 browser run used the mock payment adapter; real Razorpay test mode remains unverified without keys.

## Documentation

- [Product requirements](docs/PRD.md)
- [Architecture and data integrity](docs/ARCHITECTURE.md)
- [Implementation roadmap](docs/ROADMAP.md)

**Payment note:** EventSync uses Razorpay test mode only. No real-money payments are processed.

**Honesty note:** Capabilities are described as implemented only after code, tests, and a manual acceptance demo exist. Planned features are labeled as planned.
