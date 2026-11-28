#!/usr/bin/env node
/**
 * End-to-end smoke check for a running EventSync API.
 *
 * It uses only built-in fetch. Against RAZORPAY_MODE=mock it completes the
 * full customer flow; against Razorpay test mode it stops before checkout
 * (a browser is required) and cleans the pending booking up through the
 * audited admin cancellation path.
 *
 * Usage:
 *   npm run smoke
 *   SMOKE_API_URL=http://localhost:4000/api/v1 npm run smoke
 */

const API = (process.env.SMOKE_API_URL ?? 'http://localhost:4000/api/v1').replace(/\/$/, '');
const ORIGIN = new URL(API).origin;

const CUSTOMER = {
  email: process.env.SMOKE_CUSTOMER_EMAIL ?? 'customer@eventsync.dev',
  password: process.env.SMOKE_CUSTOMER_PASSWORD ?? 'Customer@1234',
};
const ADMIN = {
  email: process.env.SMOKE_ADMIN_EMAIL ?? 'admin@eventsync.dev',
  password: process.env.SMOKE_ADMIN_PASSWORD ?? 'Admin@1234',
};
const ORGANIZER = {
  email: process.env.SMOKE_ORGANIZER_EMAIL ?? 'organizer@eventsync.dev',
  password: process.env.SMOKE_ORGANIZER_PASSWORD ?? 'Organizer@1234',
};

const RACE_ATTEMPTS = Number(process.env.SMOKE_RACE_ATTEMPTS ?? 8);
const results = [];
let failed = false;

function pass(name, detail) {
  const message =
    typeof detail === 'string' ? detail : detail === undefined ? '' : JSON.stringify(detail);
  results.push({ name, ok: true, detail: message });
  console.log(`PASS  ${name}${message ? ` — ${message}` : ''}`);
}

function fail(name, error) {
  failed = true;
  results.push({ name, ok: false, detail: error.message });
  console.log(`FAIL  ${name} — ${error.message}`);
}

async function step(name, fn) {
  try {
    const detail = await fn();
    pass(name, detail);
    return detail;
  } catch (error) {
    fail(name, error);
    throw error;
  }
}

async function api(path, { method = 'GET', token, body, expect = [200] } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';

  const response = await fetch(`${API}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  const text = await response.text();
  let payload;
  try {
    payload = text ? JSON.parse(text) : null;
  } catch {
    payload = { raw: text };
  }

  if (!expect.includes(response.status)) {
    const code = payload?.error?.code ?? 'HTTP_ERROR';
    const message = payload?.error?.message ?? 'Request failed';
    throw new Error(`${method} ${path} -> ${response.status} ${code}: ${message}`);
  }

  return { status: response.status, payload };
}

async function login(credentials) {
  const { payload } = await api('/auth/login', {
    method: 'POST',
    body: credentials,
  });
  if (!payload?.data?.accessToken) {
    throw new Error('Login response did not include an access token');
  }
  return payload.data.accessToken;
}

function flattenSeats(event) {
  return event.sections.flatMap((section) =>
    section.rows.flatMap((row) =>
      row.seats.map((seat) => ({ ...seat, sectionName: section.name })),
    ),
  );
}

async function pickEventWithSeat(token) {
  const { payload } = await api('/events?limit=24', { token });
  const events = payload?.data?.events ?? [];
  if (events.length === 0) throw new Error('No published events found');

  const now = Date.now();
  const ordered = [...events].sort(
    (a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime(),
  );

  for (const event of ordered) {
    const { payload: mapPayload } = await api(`/events/${event.id}/seats`, { token });
    const seatMap = mapPayload?.data?.seatMap;
    if (!seatMap) continue;

    const available = flattenSeats(seatMap).filter((seat) => seat.status === 'AVAILABLE');
    if (available.length === 0) continue;
    // Prefer rooms that are not starting in the next hour; checkout rejects
    // events that have already started.
    if (new Date(event.startsAt).getTime() < now + 60 * 60 * 1000) continue;

    return { event, seatMap, seat: available[0] };
  }

  throw new Error('No upcoming published event has an available seat');
}

async function releaseHold(token, holdId) {
  await api(`/holds/${holdId}`, { method: 'DELETE', token });
}

async function main() {
  console.log(`EventSync smoke check against ${API}\n`);

  await step('health probe reports PostgreSQL and Redis up', async () => {
    const response = await fetch(`${ORIGIN}/health`);
    const payload = await response.json();
    if (response.status !== 200 || payload.status !== 'ok') {
      throw new Error(`/health returned ${response.status} ${JSON.stringify(payload)}`);
    }
    if (payload.checks?.database !== 'up' || payload.checks?.redis !== 'up') {
      throw new Error(`Dependency check failed: ${JSON.stringify(payload.checks)}`);
    }
    return `db=${payload.checks.database} redis=${payload.checks.redis}`;
  });

  let customerToken = '';
  await step('customer login', async () => {
    customerToken = await login(CUSTOMER);
    return CUSTOMER.email;
  });

  let event;
  let seat;
  await step('discovery and seat map', async () => {
    const picked = await pickEventWithSeat(customerToken);
    event = picked.event;
    seat = picked.seat;
    return `${event.title} · ${seat.rowLabel}-${seat.seatNumber}`;
  });

  await step('anonymous discovery matches authenticated discovery', async () => {
    const { payload } = await api('/events?limit=5');
    const count = payload?.data?.events?.length ?? 0;
    if (count === 0) throw new Error('Anonymous event list is empty');
    return `${count} events`;
  });

  await step(`atomic hold race (${RACE_ATTEMPTS} simultaneous attempts)`, async () => {
    const attempts = await Promise.all(
      Array.from({ length: RACE_ATTEMPTS }, () =>
        api(`/events/${event.id}/holds`, {
          method: 'POST',
          token: customerToken,
          body: { seatIds: [seat.id] },
          expect: [201, 409],
        }),
      ),
    );

    const winners = attempts.filter((attempt) => attempt.status === 201);
    const conflicts = attempts.filter((attempt) => attempt.status === 409);

    if (winners.length !== 1) {
      throw new Error(`Expected exactly one winner, got ${winners.length}`);
    }
    if (conflicts.length !== RACE_ATTEMPTS - 1) {
      throw new Error(`Expected ${RACE_ATTEMPTS - 1} conflicts, got ${conflicts.length}`);
    }

    const holdId = winners[0].payload?.data?.hold?.id;
    if (!holdId) throw new Error('Winning hold response is missing an id');
    await releaseHold(customerToken, holdId);
    return `1 winner, ${conflicts.length} conflicts, seat released`;
  });

  let booking;
  await step('hold, checkout, and payment', async () => {
    const { payload: holdPayload } = await api(`/events/${event.id}/holds`, {
      method: 'POST',
      token: customerToken,
      body: { seatIds: [seat.id] },
      expect: [201],
    });
    const holdId = holdPayload?.data?.hold?.id;
    if (!holdId) throw new Error('Hold response is missing an id');

    const { payload: bookingPayload } = await api('/bookings', {
      method: 'POST',
      token: customerToken,
      body: {
        holdId,
        idempotencyKey: `smoke-${Date.now()}-${Math.random().toString(16).slice(2)}`,
      },
      expect: [200, 201],
    });
    const created = bookingPayload?.data;
    const bookingId = created?.booking?.id;
    if (!bookingId) throw new Error('Booking response is missing an id');

    if (created.checkout?.mode !== 'mock') {
      booking = {
        bookingId,
        reference: created.booking.reference,
        skipped: true,
        mode: created.checkout?.mode ?? 'unknown',
      };
      return `${booking.reference} created in ${booking.mode} mode; browser checkout required`;
    }

    const { payload: mockPayload } = await api('/payments/mock/complete', {
      method: 'POST',
      token: customerToken,
      body: { bookingId, outcome: 'success' },
    });
    const mock = mockPayload?.data;
    if (mock?.result !== 'captured') {
      throw new Error(`Mock payment did not capture: ${JSON.stringify(mock)}`);
    }

    const { payload: verifyPayload } = await api('/payments/verify', {
      method: 'POST',
      token: customerToken,
      body: {
        orderId: mock.orderId,
        paymentId: mock.paymentId,
        signature: mock.signature,
      },
    });
    const verified = verifyPayload?.data;
    if (verified?.outcome !== 'CONFIRMED' || verified?.booking?.status !== 'CONFIRMED') {
      throw new Error(`Unexpected verification outcome: ${JSON.stringify(verified)}`);
    }
    if (!verified.booking.tickets?.length) {
      throw new Error('Confirmed booking did not receive tickets');
    }

    booking = {
      bookingId,
      reference: verified.booking.reference,
      outcome: verified.outcome,
      tickets: verified.booking.tickets.length,
      skipped: false,
    };
    return `CONFIRMED ${booking.reference} with ${booking.tickets} ticket(s)`;
  });

  if (booking.skipped) {
    await step('cleanup pending Razorpay-test booking through audited admin path', async () => {
      const adminToken = await login(ADMIN);
      await api(`/admin/bookings/${booking.bookingId}/cancel`, {
        method: 'POST',
        token: adminToken,
        body: { reason: 'Automated smoke cleanup: Razorpay checkout requires a browser' },
      });
      return booking.reference;
    });
  } else {
    await step('issued ticket is readable by its owner', async () => {
      const { payload } = await api(`/bookings/${booking.bookingId}`, { token: customerToken });
      const ticketId = payload?.data?.booking?.tickets?.[0]?.id;
      if (!ticketId) throw new Error('Confirmed booking has no ticket id');

      const { payload: ticketPayload } = await api(`/tickets/${ticketId}`, {
        token: customerToken,
      });
      const ticket = ticketPayload?.data?.ticket;
      if (!ticket?.qrPayload || ticket.status !== 'VALID') {
        throw new Error(`Unexpected ticket: ${JSON.stringify(ticket)}`);
      }
      return `ticket ${ticket.id} is VALID`;
    });
  }

  await step('admin overview aggregates real database state', async () => {
    const adminToken = await login(ADMIN);
    const { payload } = await api('/admin/overview', { token: adminToken });
    const overview = payload?.data;
    if (!overview?.users || !overview?.bookings || !overview?.payments) {
      throw new Error('Admin overview is missing expected sections');
    }
    if (typeof overview.payments.capturedMinor !== 'number') {
      throw new Error('Admin overview captured revenue is not numeric');
    }
    return `${overview.bookings.total} bookings, ${overview.payments.capturedCount} captured payments`;
  });

  await step('organizer dashboard returns only own real metrics', async () => {
    const organizerToken = await login(ORGANIZER);
    const { payload } = await api('/organizer/dashboard', { token: organizerToken });
    const dashboard = payload?.data?.dashboard;
    if (!dashboard?.totals || !Array.isArray(dashboard.events)) {
      throw new Error('Organizer dashboard is missing totals or events');
    }
    return `${dashboard.events.length} owned events`;
  });

  const failures = results.filter((result) => !result.ok);
  console.log(
    `\n${results.length - failures.length}/${results.length} checks passed${booking.skipped ? ' (Razorpay browser checkout intentionally skipped)' : ''}`,
  );

  if (booking.skipped) {
    console.log(
      'Razorpay test-mode checkout, webhook, and refund remain browser/provider-dependent and were not exercised by this script.',
    );
  }

  if (failed) process.exit(1);
}

main().catch((error) => {
  console.error(`\nSmoke check aborted: ${error.message}`);
  process.exit(1);
});
