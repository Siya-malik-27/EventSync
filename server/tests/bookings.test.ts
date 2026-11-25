import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { env } from '../src/config/env';
import { prisma } from '../src/lib/prisma';
import { redis } from '../src/lib/redis';
import { holdKey, seatKey } from '../src/modules/seats/seat.constants';
import { resetDatabase } from './helpers/db';
import { createBooking, holdSeats } from './helpers/bookings';
import { createPublishedEvent, createTestUser } from './helpers/events';

async function seatsFor(eventId: string) {
  return prisma.seat.findMany({
    where: { eventId },
    orderBy: [{ rowLabel: 'asc' }, { seatNumber: 'asc' }],
  });
}

describe('booking checkout creation', () => {
  const app = createApp();

  beforeEach(async () => {
    await resetDatabase();
  });

  it('creates one pending booking from an owner hold with server-side totals and a ten-minute extension', async () => {
    const organizer = await createTestUser('ORGANIZER');
    const customer = await createTestUser('CUSTOMER');
    const event = await createPublishedEvent(organizer.user.id, {
      priceMinor: 125_000,
      rowCount: 2,
      seatsPerRow: 2,
    });
    const seats = await seatsFor(event.id);
    const selected = [seats[0].id, seats[1].id];
    const hold = await holdSeats(app, event.id, customer.auth, selected);

    const first = await request(app)
      .post('/api/v1/bookings')
      .set('Authorization', customer.auth)
      .send({
        holdId: hold.id,
        idempotencyKey: 'checkout-idempotency-1',
        amountMinor: 1,
        currency: 'USD',
      })
      .expect(201);

    const checkout = first.body.data;
    expect(checkout.booking).toMatchObject({
      status: 'PENDING_PAYMENT',
      amountMinor: 250_000,
      currency: 'INR',
      seatCount: 2,
      paymentStatus: 'CREATED',
      ticketCount: 0,
    });
    expect(checkout.booking.reference).toMatch(/^ES-\d{6}-[A-F0-9]{8}$/);
    expect(checkout.checkout).toMatchObject({
      mode: 'mock',
      testMode: true,
      amountMinor: 250_000,
      currency: 'INR',
    });
    expect(checkout.checkout.orderId).toMatch(/^order_mock_/);

    const payment = await prisma.payment.findUniqueOrThrow({
      where: { providerOrderId: checkout.checkout.orderId },
    });
    expect(payment.amountMinor).toBe(250_000);

    const bookingSeats = await prisma.bookingSeat.findMany({
      where: { bookingId: checkout.booking.id },
      orderBy: { priceMinor: 'asc' },
    });
    expect(bookingSeats).toHaveLength(2);
    expect(bookingSeats.every((seat) => seat.priceMinor === 125_000)).toBe(true);

    const ttl = await redis.pttl(seatKey(event.id, selected[0]));
    expect(ttl).toBeGreaterThan((env.CHECKOUT_HOLD_TTL_SECONDS - 5) * 1_000);
    expect(ttl).toBeLessThanOrEqual(env.CHECKOUT_HOLD_TTL_SECONDS * 1_000);

    const duplicate = await request(app)
      .post('/api/v1/bookings')
      .set('Authorization', customer.auth)
      .send({ holdId: hold.id, idempotencyKey: 'checkout-idempotency-1' })
      .expect(200);

    expect(duplicate.body.data.booking.id).toBe(checkout.booking.id);
    expect(duplicate.body.data.checkout.orderId).toBe(checkout.checkout.orderId);
    expect(await prisma.payment.count()).toBe(1);
    expect(await prisma.booking.count()).toBe(1);

    const sameHoldNewKey = await request(app)
      .post('/api/v1/bookings')
      .set('Authorization', customer.auth)
      .send({ holdId: hold.id, idempotencyKey: 'different-idempotency-key' })
      .expect(200);
    expect(sameHoldNewKey.body.data.booking.id).toBe(checkout.booking.id);
  });

  it('rejects another customer, a reused idempotency key, and a lost hold', async () => {
    const organizer = await createTestUser('ORGANIZER');
    const customer = await createTestUser('CUSTOMER');
    const other = await createTestUser('CUSTOMER');
    const event = await createPublishedEvent(organizer.user.id);
    const seats = await seatsFor(event.id);
    const hold = await holdSeats(app, event.id, customer.auth, [seats[0].id]);
    const checkout = await createBooking(app, customer.auth, hold.id, 'stable-checkout-key');

    await request(app)
      .post('/api/v1/bookings')
      .set('Authorization', other.auth)
      .send({ holdId: hold.id, idempotencyKey: 'stable-checkout-key' })
      .expect(404);

    const secondHold = await holdSeats(app, event.id, customer.auth, [seats[1].id]);

    const reused = await request(app)
      .post('/api/v1/bookings')
      .set('Authorization', customer.auth)
      .send({ holdId: secondHold.id, idempotencyKey: 'stable-checkout-key' })
      .expect(409);
    expect(reused.body.error.code).toBe('IDEMPOTENCY_KEY_REUSED');

    const thirdHold = await holdSeats(app, event.id, customer.auth, [seats[2].id]);
    await redis.del(holdKey(thirdHold.id));
    await redis.del(seatKey(event.id, seats[2].id));

    await request(app)
      .post('/api/v1/bookings')
      .set('Authorization', customer.auth)
      .send({ holdId: thirdHold.id, idempotencyKey: 'lost-hold-key' })
      .expect(404);

    await request(app)
      .post('/api/v1/bookings')
      .send({ holdId: hold.id, idempotencyKey: 'unauthenticated-key' })
      .expect(401);

    expect(await prisma.booking.count()).toBe(1);
    expect(checkout.booking.id).toEqual(expect.any(String));
  });

  it('lists only the signed-in customer’s bookings and hides another customer’s detail', async () => {
    const organizer = await createTestUser('ORGANIZER');
    const customer = await createTestUser('CUSTOMER');
    const other = await createTestUser('CUSTOMER');
    const event = await createPublishedEvent(organizer.user.id);
    const seats = await seatsFor(event.id);
    const hold = await holdSeats(app, event.id, customer.auth, [seats[0].id]);
    const checkout = await createBooking(app, customer.auth, hold.id);

    const mine = await request(app)
      .get('/api/v1/bookings/me')
      .set('Authorization', customer.auth)
      .expect(200);
    expect(mine.body.data.bookings).toHaveLength(1);
    expect(mine.body.data.bookings[0].id).toBe(checkout.booking.id);

    const otherList = await request(app)
      .get('/api/v1/bookings/me')
      .set('Authorization', other.auth)
      .expect(200);
    expect(otherList.body.data.bookings).toEqual([]);

    await request(app)
      .get(`/api/v1/bookings/${checkout.booking.id}`)
      .set('Authorization', customer.auth)
      .expect(200)
      .expect((response) => {
        expect(response.body.data.booking.id).toBe(checkout.booking.id);
      });

    await request(app)
      .get(`/api/v1/bookings/${checkout.booking.id}`)
      .set('Authorization', other.auth)
      .expect(404);
  });
});
