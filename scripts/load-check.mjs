#!/usr/bin/env node
/**
 * Repeatable read/load and same-seat contention check for a running API.
 *
 * Usage:
 *   npm run load:check
 *   LOAD_CONCURRENCY=40 LOAD_DURATION_SECONDS=20 npm run load:check
 *
 * The read workload is anonymous: discovery + seat maps. The race uses two
 * real accounts so the per-user hold limiter is exercised without creating
 * throwaway users.
 */

const API = (process.env.LOAD_API_URL ?? 'http://localhost:4000/api/v1').replace(/\/$/, '');

const CONCURRENCY = Number(process.env.LOAD_CONCURRENCY ?? 20);
const DURATION_SECONDS = Number(process.env.LOAD_DURATION_SECONDS ?? 10);
const RACE_ATTEMPTS = Number(process.env.LOAD_RACE_ATTEMPTS ?? 12);

const CUSTOMER = {
  email: process.env.LOAD_CUSTOMER_EMAIL ?? 'customer@eventsync.dev',
  password: process.env.LOAD_CUSTOMER_PASSWORD ?? 'Customer@1234',
};
const ORGANIZER = {
  email: process.env.LOAD_ORGANIZER_EMAIL ?? 'organizer@eventsync.dev',
  password: process.env.LOAD_ORGANIZER_PASSWORD ?? 'Organizer@1234',
};

async function api(path, { method = 'GET', token, body } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';

  const started = performance.now();
  let response;
  try {
    response = await fetch(`${API}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(10_000),
    });
  } catch (error) {
    return { status: 0, durationMs: performance.now() - started, error: error.message };
  }

  const text = await response.text();
  let payload;
  try {
    payload = text ? JSON.parse(text) : null;
  } catch {
    payload = null;
  }

  return {
    status: response.status,
    durationMs: performance.now() - started,
    payload,
    error: response.ok ? null : (payload?.error?.message ?? `HTTP ${response.status}`),
  };
}

async function login(credentials) {
  const response = await api('/auth/login', { method: 'POST', body: credentials });
  const token = response.payload?.data?.accessToken;
  if (!token) throw new Error(`Login failed for ${credentials.email}: ${response.error}`);
  return token;
}

function percentile(sorted, value) {
  if (sorted.length === 0) return null;
  const index = Math.min(sorted.length - 1, Math.ceil((value / 100) * sorted.length) - 1);
  return Number(sorted[Math.max(0, index)].toFixed(1));
}

async function pickEvent() {
  const list = await api('/events?limit=24');
  if (list.status !== 200) throw new Error(`Discovery failed: ${list.error}`);

  const events = list.payload?.data?.events ?? [];
  const now = Date.now();

  for (const event of events) {
    if (new Date(event.startsAt).getTime() < now) continue;
    const map = await api(`/events/${event.id}/seats`);
    if (map.status !== 200) continue;
    const seatMap = map.payload?.data?.seatMap;
    const available = seatMap?.sections
      ?.flatMap((section) => section.rows.flatMap((row) => row.seats))
      .filter((seat) => seat.status === 'AVAILABLE');
    if (available?.length) return { event, seatMap, seat: available[0] };
  }

  throw new Error('No upcoming event with an available seat was found');
}

async function runReadLoad(eventId) {
  const latencies = [];
  const statuses = new Map();
  let errors = 0;
  let requests = 0;
  const deadline = performance.now() + DURATION_SECONDS * 1000;

  async function worker(workerId) {
    while (performance.now() < deadline) {
      const useSeatMap = (requests + workerId) % 3 !== 0;
      const response = await api(useSeatMap ? `/events/${eventId}/seats` : '/events?limit=20');
      requests += 1;
      latencies.push(response.durationMs);
      statuses.set(response.status, (statuses.get(response.status) ?? 0) + 1);
      if (response.status !== 200) errors += 1;
    }
  }

  await Promise.all(Array.from({ length: CONCURRENCY }, (_, index) => worker(index)));

  const sorted = latencies.sort((a, b) => a - b);
  const elapsedSeconds = DURATION_SECONDS;

  return {
    concurrency: CONCURRENCY,
    durationSeconds: DURATION_SECONDS,
    requests,
    throughputPerSecond: Number((requests / elapsedSeconds).toFixed(1)),
    errors,
    errorRatePercent: Number(((errors / Math.max(1, requests)) * 100).toFixed(2)),
    statuses: Object.fromEntries([...statuses.entries()].sort((a, b) => a[0] - b[0])),
    latencyMs: {
      p50: percentile(sorted, 50),
      p95: percentile(sorted, 95),
      p99: percentile(sorted, 99),
      max: sorted.length ? Number(sorted.at(-1).toFixed(1)) : null,
    },
  };
}

async function runSeatRace(eventId, seatId, tokens) {
  const perToken = Math.ceil(RACE_ATTEMPTS / tokens.length);
  const attempts = tokens.flatMap((token) =>
    Array.from({ length: perToken }, () =>
      api(`/events/${eventId}/holds`, {
        method: 'POST',
        token,
        body: { seatIds: [seatId] },
      }),
    ),
  );

  const responses = await Promise.all(attempts);
  const winners = responses.filter((response) => response.status === 201);
  const conflicts = responses.filter((response) => response.status === 409);
  const other = responses.filter((response) => ![201, 409].includes(response.status));

  let released = false;
  const holdId = winners[0]?.payload?.data?.hold?.id;
  if (holdId) {
    // The winner may belong to either account. Only the owner can release it;
    // a wrong owner receives 404, so try each token until one succeeds.
    for (const token of tokens) {
      const release = await api(`/holds/${holdId}`, { method: 'DELETE', token });
      if (release.status === 200) {
        released = true;
        break;
      }
    }
  }

  return {
    attempts: responses.length,
    winners: winners.length,
    conflicts: conflicts.length,
    other: other.length,
    released,
    otherStatuses: other.map((response) => response.status),
  };
}

async function main() {
  console.log(`EventSync load check against ${API}`);
  console.log(
    `read concurrency=${CONCURRENCY} duration=${DURATION_SECONDS}s raceAttempts=${RACE_ATTEMPTS}\n`,
  );

  const customerToken = await login(CUSTOMER);
  const organizerToken = await login(ORGANIZER);
  const { event, seat } = await pickEvent();
  console.log(`Target event: ${event.title} (${event.id})`);

  // Warm the route/JIT caches so startup noise does not dominate p95.
  await Promise.all(Array.from({ length: 5 }, () => api(`/events/${event.id}/seats`)));

  const read = await runReadLoad(event.id);
  console.log(
    `Reads: ${read.requests} requests, ${read.throughputPerSecond}/s, ` +
      `p50=${read.latencyMs.p50}ms p95=${read.latencyMs.p95}ms p99=${read.latencyMs.p99}ms, ` +
      `errors=${read.errors}`,
  );

  const race = await runSeatRace(event.id, seat.id, [customerToken, organizerToken]);
  console.log(
    `Seat race: ${race.attempts} attempts, ${race.winners} winner, ` +
      `${race.conflicts} conflicts, other=${race.other}, released=${race.released}`,
  );

  const pass =
    read.errors === 0 &&
    read.latencyMs.p95 !== null &&
    read.latencyMs.p95 < 1500 &&
    race.winners === 1 &&
    race.conflicts === race.attempts - 1 &&
    race.released;

  const summary = { targetEvent: event.id, pass, read, race };
  console.log(`\n${JSON.stringify(summary, null, 2)}`);

  if (!pass) {
    console.error('\nLoad check failed its pass criteria.');
    process.exit(1);
  }
}

main().catch((error) => {
  console.error(`\nLoad check aborted: ${error.message}`);
  process.exit(1);
});
