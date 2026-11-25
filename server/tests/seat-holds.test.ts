import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app';
import { env } from '../src/config/env';
import { prisma } from '../src/lib/prisma';
import { redis } from '../src/lib/redis';
import { sweepExpiredHolds } from '../src/modules/seats/seat-hold.service';
import { HOLD_EXPIRY_ZSET, holdKey, seatKey } from '../src/modules/seats/seat.constants';
import { resetDatabase } from './helpers/db';
import { createPublishedEvent, createTestUser, futureDate } from './helpers/events';

async function seatsFor(eventId: string) {
  return prisma.seat.findMany({
    where: { eventId },
    orderBy: [{ rowLabel: 'asc' }, { seatNumber: 'asc' }],
  });
}

describe('seat holds', () => {
  const app = createApp();

  beforeEach(async () => {
    await resetDatabase();
  });

  it('requires authentication and validates the selected inventory', async () => {
    const organizer = await createTestUser('ORGANIZER');
    const customer = await createTestUser('CUSTOMER');
    const event = await createPublishedEvent(organizer.user.id, {
      rowCount: 2,
      seatsPerRow: 4,
      maxSeatsPerOrder: 6,
    });
    const seats = await seatsFor(event.id);

    await request(app)
      .post(`/api/v1/events/${event.id}/holds`)
      .send({ seatIds: [seats[0].id] })
      .expect(401);

    const tooMany = await request(app)
      .post(`/api/v1/events/${event.id}/holds`)
      .set('Authorization', customer.auth)
      .send({ seatIds: seats.slice(0, 7).map((seat) => seat.id) })
      .expect(422);
    expect(tooMany.body.error.details.fieldErrors.seatIds).toEqual(
      expect.arrayContaining(['You can hold at most 6 seats']),
    );

    await request(app)
      .post(`/api/v1/events/${event.id}/holds`)
      .set('Authorization', customer.auth)
      .send({ seatIds: [seats[0].id, seats[0].id] })
      .expect(422);

    const otherEvent = await createPublishedEvent(organizer.user.id);
    const foreignSeat = await prisma.seat.findFirstOrThrow({ where: { eventId: otherEvent.id } });

    const foreign = await request(app)
      .post(`/api/v1/events/${event.id}/holds`)
      .set('Authorization', customer.auth)
      .send({ seatIds: [foreignSeat.id] })
      .expect(422);
    expect(foreign.body.error.details.unknownSeatIds).toEqual([foreignSeat.id]);

    const smallEvent = await createPublishedEvent(organizer.user.id, {
      rowCount: 2,
      seatsPerRow: 3,
      maxSeatsPerOrder: 4,
    });
    const smallSeats = await seatsFor(smallEvent.id);

    const overOrderLimit = await request(app)
      .post(`/api/v1/events/${smallEvent.id}/holds`)
      .set('Authorization', customer.auth)
      .send({ seatIds: smallSeats.slice(0, 5).map((seat) => seat.id) })
      .expect(422);
    expect(overOrderLimit.body.error.details.maxSeatsPerHold).toBe(4);
  });

  it('acquires an atomic hold with a five-minute TTL and owner-only visibility', async () => {
    const organizer = await createTestUser('ORGANIZER');
    const owner = await createTestUser('CUSTOMER');
    const other = await createTestUser('CUSTOMER');
    const event = await createPublishedEvent(organizer.user.id);
    const seats = await seatsFor(event.id);
    const selected = [seats[0].id, seats[1].id];

    const created = await request(app)
      .post(`/api/v1/events/${event.id}/holds`)
      .set('Authorization', owner.auth)
      .send({ seatIds: selected })
      .expect(201);

    const hold = created.body.data.hold;
    expect(hold).toMatchObject({
      eventId: event.id,
      seatIds: selected,
      seatCount: 2,
    });
    expect(hold.id).toEqual(expect.any(String));
    expect(hold.expiresAt).toEqual(expect.any(String));
    expect(new Date(hold.expiresAt).getTime()).toBeGreaterThan(new Date(hold.createdAt).getTime());
    expect(new Date(hold.expiresAt).getTime() - new Date(hold.serverTime).getTime()).toBeGreaterThan(
      294_000,
    );

    const ttl = await redis.pttl(seatKey(event.id, selected[0]));
    expect(ttl).toBeGreaterThan(294_000);
    expect(ttl).toBeLessThanOrEqual(300_000);

    const ownMap = await request(app)
      .get(`/api/v1/events/${event.id}/seats`)
      .set('Authorization', owner.auth)
      .expect(200);
    const ownSeats = ownMap.body.data.seatMap.sections[0].rows.flatMap(
      (row: { seats: Array<{ id: string; status: string; heldByMe: boolean }> }) => row.seats,
    );
    expect(ownSeats.filter((seat: { id: string }) => selected.includes(seat.id))).toEqual(
      expect.arrayContaining(
        selected.map((id) => expect.objectContaining({ id, status: 'HELD', heldByMe: true })),
      ),
    );
    expect(ownMap.body.data.seatMap.version).toBeGreaterThan(0);

    const otherMap = await request(app)
      .get(`/api/v1/events/${event.id}/seats`)
      .set('Authorization', other.auth)
      .expect(200);
    const otherSeats = otherMap.body.data.seatMap.sections[0].rows.flatMap(
      (row: { seats: Array<{ id: string; status: string; heldByMe: boolean }> }) => row.seats,
    );
    expect(otherSeats.filter((seat: { id: string }) => selected.includes(seat.id))).toEqual(
      expect.arrayContaining(
        selected.map((id) => expect.objectContaining({ id, status: 'HELD', heldByMe: false })),
      ),
    );

    await request(app)
      .get(`/api/v1/holds/${hold.id}`)
      .set('Authorization', owner.auth)
      .expect(200)
      .expect((response) => {
        expect(response.body.data.hold.seatIds).toEqual(selected);
      });

    await request(app)
      .get(`/api/v1/holds/${hold.id}`)
      .set('Authorization', other.auth)
      .expect(404);
  });

  it('never leaves a partial hold when one seat is already taken', async () => {
    const organizer = await createTestUser('ORGANIZER');
    const owner = await createTestUser('CUSTOMER');
    const other = await createTestUser('CUSTOMER');
    const event = await createPublishedEvent(organizer.user.id);
    const seats = await seatsFor(event.id);

    await request(app)
      .post(`/api/v1/events/${event.id}/holds`)
      .set('Authorization', owner.auth)
      .send({ seatIds: [seats[0].id] })
      .expect(201);

    const conflictResponse = await request(app)
      .post(`/api/v1/events/${event.id}/holds`)
      .set('Authorization', other.auth)
      .send({ seatIds: [seats[1].id, seats[0].id] })
      .expect(409);

    expect(conflictResponse.body.error.code).toBe('SEATS_UNAVAILABLE');
    expect(conflictResponse.body.error.details.seatIds).toEqual([seats[0].id]);

    const freeSeatKey = await redis.get(seatKey(event.id, seats[1].id));
    expect(freeSeatKey).toBeNull();
  });

  it('releases only for the owner and is idempotent', async () => {
    const organizer = await createTestUser('ORGANIZER');
    const owner = await createTestUser('CUSTOMER');
    const other = await createTestUser('CUSTOMER');
    const event = await createPublishedEvent(organizer.user.id);
    const seat = (await seatsFor(event.id))[0];

    const created = await request(app)
      .post(`/api/v1/events/${event.id}/holds`)
      .set('Authorization', owner.auth)
      .send({ seatIds: [seat.id] })
      .expect(201);
    const holdId = created.body.data.hold.id as string;

    await request(app)
      .delete(`/api/v1/holds/${holdId}`)
      .set('Authorization', other.auth)
      .expect(403);

    expect(await redis.get(seatKey(event.id, seat.id))).toBe(holdId);

    const released = await request(app)
      .delete(`/api/v1/holds/${holdId}`)
      .set('Authorization', owner.auth)
      .expect(200);

    expect(released.body.data.release).toMatchObject({
      eventId: event.id,
      seatIds: [seat.id],
      version: expect.any(Number),
    });
    expect(await redis.get(seatKey(event.id, seat.id))).toBeNull();

    await request(app)
      .delete(`/api/v1/holds/${holdId}`)
      .set('Authorization', owner.auth)
      .expect(204);

    const map = await request(app).get(`/api/v1/events/${event.id}/seats`).expect(200);
    const releasedSeat = map.body.data.seatMap.sections[0].rows
      .flatMap((row: { seats: Array<{ id: string; status: string }> }) => row.seats)
      .find((item: { id: string }) => item.id === seat.id);
    expect(releasedSeat.status).toBe('AVAILABLE');
  });

  it('rejects holds on durably allocated seats', async () => {
    const organizer = await createTestUser('ORGANIZER');
    const customer = await createTestUser('CUSTOMER');
    const event = await createPublishedEvent(organizer.user.id);
    const seat = (await seatsFor(event.id))[0];

    const booking = await prisma.booking.create({
      data: {
        reference: `TEST-${randomUUID()}`,
        userId: customer.user.id,
        eventId: event.id,
        holdId: randomUUID(),
        amountMinor: seat.priceMinor,
        currency: 'INR',
        expiresAt: futureDate(1),
      },
    });
    await prisma.seatAllocation.create({
      data: { seatId: seat.id, bookingId: booking.id, priceMinor: seat.priceMinor },
    });

    const response = await request(app)
      .post(`/api/v1/events/${event.id}/holds`)
      .set('Authorization', customer.auth)
      .send({ seatIds: [seat.id] })
      .expect(409);
    expect(response.body.error.details.seatIds).toEqual([seat.id]);
  });

  it('expires holds and makes the seats available after the sweep', async () => {
    const organizer = await createTestUser('ORGANIZER');
    const customer = await createTestUser('CUSTOMER');
    const event = await createPublishedEvent(organizer.user.id);
    const seat = (await seatsFor(event.id))[0];

    const created = await request(app)
      .post(`/api/v1/events/${event.id}/holds`)
      .set('Authorization', customer.auth)
      .send({ seatIds: [seat.id] })
      .expect(201);
    const holdId = created.body.data.hold.id as string;

    expect(await sweepExpiredHolds()).toBe(0);

    await redis.del(holdKey(holdId));
    await redis.del(seatKey(event.id, seat.id));
    await redis.zadd(HOLD_EXPIRY_ZSET, Date.now() - 60_000, holdId);

    expect(await sweepExpiredHolds()).toBe(1);

    await request(app)
      .get(`/api/v1/holds/${holdId}`)
      .set('Authorization', customer.auth)
      .expect(404);

    const map = await request(app).get(`/api/v1/events/${event.id}/seats`).expect(200);
    const expiredSeat = map.body.data.seatMap.sections[0].rows
      .flatMap((row: { seats: Array<{ id: string; status: string }> }) => row.seats)
      .find((item: { id: string }) => item.id === seat.id);
    expect(expiredSeat.status).toBe('AVAILABLE');
  });

  it('rate limits hold creation per user', async () => {
    const organizer = await createTestUser('ORGANIZER');
    const customer = await createTestUser('CUSTOMER');
    const event = await createPublishedEvent(organizer.user.id);
    const seat = (await seatsFor(event.id))[0];

    for (let attempt = 0; attempt < env.HOLD_RATE_LIMIT_MAX; attempt += 1) {
      const response = await request(app)
        .post(`/api/v1/events/${event.id}/holds`)
        .set('Authorization', customer.auth)
        .send({ seatIds: [seat.id] });

      expect(response.status).not.toBe(429);
    }

    const limited = await request(app)
      .post(`/api/v1/events/${event.id}/holds`)
      .set('Authorization', customer.auth)
      .send({ seatIds: [seat.id] })
      .expect(429);

    expect(limited.body.error.code).toBe('RATE_LIMITED');
    expect(limited.headers['x-ratelimit-limit']).toBe(String(env.HOLD_RATE_LIMIT_MAX));
  });

  it('fails closed when the hold rate limiter is unavailable', async () => {
    const organizer = await createTestUser('ORGANIZER');
    const customer = await createTestUser('CUSTOMER');
    const event = await createPublishedEvent(organizer.user.id);
    const seat = (await seatsFor(event.id))[0];

    vi.spyOn(redis, 'incr').mockRejectedValueOnce(new Error('redis unavailable'));

    const response = await request(app)
      .post(`/api/v1/events/${event.id}/holds`)
      .set('Authorization', customer.auth)
      .send({ seatIds: [seat.id] })
      .expect(503);
    expect(response.body.error.code).toBe('SERVICE_UNAVAILABLE');
  });

  it('fails closed when Redis cannot acquire the hold', async () => {
    const organizer = await createTestUser('ORGANIZER');
    const customer = await createTestUser('CUSTOMER');
    const event = await createPublishedEvent(organizer.user.id);
    const seat = (await seatsFor(event.id))[0];

    vi.spyOn(redis, 'eval').mockRejectedValueOnce(new Error('redis unavailable'));

    const response = await request(app)
      .post(`/api/v1/events/${event.id}/holds`)
      .set('Authorization', customer.auth)
      .send({ seatIds: [seat.id] })
      .expect(503);
    expect(response.body.error.code).toBe('SERVICE_UNAVAILABLE');
  });
});
